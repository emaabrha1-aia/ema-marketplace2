import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const AI_MODEL = 'gemini-4-hydrogen';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024; // ~6 MB binary

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseAppletConfig;
    }
  } catch (err) {
    console.error('[EMA Server] Failed to read firebase-applet-config.json:', err);
  }
  return {};
}

const firebaseConfig = loadFirebaseConfig();

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

// Lightweight per-user rate limiter (45 AI calls per 60s window)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const current = rateBuckets.get(uid);
  if (!current || now > current.resetAt) {
    rateBuckets.set(uid, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (current.count >= 45) {
    return false;
  }
  current.count += 1;
  return true;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Authentication required. Please sign in to use EMA AI services.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({
      error: 'Invalid authentication token.',
      code: 'AUTH_INVALID',
    });
    return;
  }

  const webApiKey = firebaseConfig.apiKey;
  if (!webApiKey) {
    res.status(503).json({
      error: 'Firebase configuration missing on server.',
      code: 'FIREBASE_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!lookupRes.ok) {
      res.status(401).json({
        error: 'Your session expired or is invalid. Please sign in again.',
        code: 'AUTH_EXPIRED',
      });
      return;
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };

    const account = payload.users?.[0];
    if (!account?.localId || account.disabled) {
      res.status(403).json({
        error: 'This account is not active.',
        code: 'AUTH_DISABLED',
      });
      return;
    }

    if (!checkRateLimit(account.localId)) {
      res.status(429).json({
        error: 'Too many AI requests. Please wait a minute and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    req.authUser = {
      uid: account.localId,
      email: account.email || '',
      emailVerified: Boolean(account.emailVerified),
    };
    next();
  } catch (err) {
    console.error('[EMA Server] Firebase token verification failed:', err);
    res.status(500).json({
      error: 'Unable to verify authentication session right now.',
      code: 'AUTH_VERIFY_ERROR',
    });
  }
}

function validateImagePayload(
  imageBase64: unknown,
  mimeType: unknown,
): { ok: true; base64: string; mimeType: string } | { ok: false; error: string } {
  if (typeof mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a JPG, PNG, or WEBP photo.',
    };
  }
  if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 64) {
    return {
      ok: false,
      error: 'Image data is missing or invalid.',
    };
  }
  const stripped = imageBase64.includes(',')
    ? imageBase64.slice(imageBase64.indexOf(',') + 1).trim()
    : imageBase64.trim();

  if (stripped.length > MAX_IMAGE_BASE64_LENGTH) {
    return {
      ok: false,
      error: 'Image is too large. Please upload an image under 5MB.',
    };
  }
  if (!/^[A-Za-z0-9+/=]+$/.test(stripped)) {
    return {
      ok: false,
      error: 'Image encoding is invalid.',
    };
  }
  return { ok: true, base64: stripped, mimeType };
}

function sanitizeJsonText(raw: string | undefined): string {
  if (!raw) return '';
  return raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  // Basic security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health check endpoint (public, no secrets leaked)
  app.get('/api/health', (_req, res) => {
    const aiReady = Boolean(getAiClient());
    res.json({
      ok: true,
      service: 'ema-marketplace-api',
      aiConfigured: aiReady,
      model: AI_MODEL,
      timestamp: new Date().toISOString(),
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/ai/generate-product-details
  // Analyzes an uploaded product photo and drafts honest marketplace details.
  // Never invents specs/brands/prices that are not clearly visible.
  // -------------------------------------------------------------------------
  app.post('/api/ai/generate-product-details', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI API key is not configured on the server. Set GEMINI_API_KEY to enable AI product description generation.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const { imageBase64, mimeType, lang, categories } = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      lang?: unknown;
      categories?: Array<{ id: string; nameEn: string; nameAm: string }>;
    };

    const validated = validateImagePayload(imageBase64, mimeType);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error, code: 'INVALID_IMAGE' });
      return;
    }

    const outputLang = lang === 'am' ? 'Amharic' : 'English';
    const safeCategories = Array.isArray(categories)
      ? categories
          .filter(
            (c) =>
              c &&
              typeof c.id === 'string' &&
              typeof c.nameEn === 'string' &&
              c.id.length <= 64,
          )
          .slice(0, 30)
      : [];

    const categoryListText =
      safeCategories.length > 0
        ? safeCategories.map((c) => `- id: "${c.id}" (${c.nameEn} / ${c.nameAm || ''})`).join('\n')
        : 'No category list provided; return empty string for suggestedCategoryId.';

    const prompt = [
      `Analyze this product photo for an Ethiopian online marketplace listing (EMA / ኢማ).`,
      `Write all user-facing text in ${outputLang}.`,
      `STRICT HONESTY RULES:`,
      `1. Describe ONLY what is clearly and directly visible in the photograph.`,
      `2. NEVER invent, guess, or fabricate specifications, storage capacity, RAM, engine size, mileage, year, model numbers, prices, warranty, or brand names that are NOT visibly readable in the photo.`,
      `3. For any important buyer detail that cannot be confirmed from the photo (for example: exact brand/model if unlabeled, size/dimensions, storage/specs, working condition, price in ETB, location), list it as a short question for the seller in "uncertainFieldsToAskSeller".`,
      `4. Keep "title" concise (under 85 characters) and accurate to what is visible.`,
      `5. Keep "description" clear, natural, and buyer-friendly (2 to 4 short sentences, no hype or invented specs).`,
      `6. Choose the closest "suggestedCategoryId" from this list only (or "" if unsure):`,
      categoryListText,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: validated.mimeType,
                  data: validated.base64,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              likelyProduct: {
                type: Type.STRING,
                description: 'Short name of the likely product visible in the image.',
              },
              title: {
                type: Type.STRING,
                description: 'Suggested marketplace listing title based only on visible facts (max 85 chars).',
              },
              description: {
                type: Type.STRING,
                description: 'Clean marketplace description based strictly on visible details.',
              },
              suggestedCategoryId: {
                type: Type.STRING,
                description: 'Matching category id from the provided list, or empty string if uncertain.',
              },
              visibleCharacteristics: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'List of concrete visual traits directly observed (color, material, shape, visible items).',
              },
              uncertainFieldsToAskSeller: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Short questions for the seller about details not visible in the photo.',
              },
            },
            required: [
              'likelyProduct',
              'title',
              'description',
              'suggestedCategoryId',
              'visibleCharacteristics',
              'uncertainFieldsToAskSeller',
            ],
          },
        },
      });

      const parsed = JSON.parse(sanitizeJsonText(response.text)) as {
        likelyProduct?: string;
        title?: string;
        description?: string;
        suggestedCategoryId?: string;
        visibleCharacteristics?: string[];
        uncertainFieldsToAskSeller?: string[];
      };

      const validCategoryIds = new Set(safeCategories.map((c) => c.id));
      const suggestedCategoryId =
        typeof parsed.suggestedCategoryId === 'string' &&
        validCategoryIds.has(parsed.suggestedCategoryId)
          ? parsed.suggestedCategoryId
          : '';

      res.json({
        likelyProduct: String(parsed.likelyProduct || '').slice(0, 120),
        title: String(parsed.title || '').slice(0, 110),
        description: String(parsed.description || '').slice(0, 1800),
        suggestedCategoryId,
        visibleCharacteristics: Array.isArray(parsed.visibleCharacteristics)
          ? parsed.visibleCharacteristics.map((v) => String(v).slice(0, 120)).slice(0, 8)
          : [],
        uncertainFieldsToAskSeller: Array.isArray(parsed.uncertainFieldsToAskSeller)
          ? parsed.uncertainFieldsToAskSeller.map((v) => String(v).slice(0, 160)).slice(0, 8)
          : [],
        model: AI_MODEL,
      });
    } catch (err) {
      console.error('[EMA Server] generate-product-details failed:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? `AI product analysis failed: ${err.message}`
            : 'AI product analysis service failed. Please write details manually or try again.',
        code: 'AI_UPSTREAM_ERROR',
      });
    }
  });

  // -------------------------------------------------------------------------
  // POST /api/ai/moderate-image
  // Real AI visual moderation for seller product photos.
  // Outcomes: APPROVED | REJECTED | FLAGGED
  // Protects fashion, swimwear product listings, portraits, medical, ordinary ads.
  // -------------------------------------------------------------------------
  app.post('/api/ai/moderate-image', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI API key is not configured on the server. Set GEMINI_API_KEY to enable real AI image moderation.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const { imageBase64, mimeType, filename } = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      filename?: unknown;
    };

    const validated = validateImagePayload(imageBase64, mimeType);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error, code: 'INVALID_IMAGE' });
      return;
    }

    const prompt = [
      `You are the automated trust & safety image moderator for EMA (ኢማ), an Ethiopian online buy-and-sell marketplace.`,
      `Inspect the uploaded product photograph carefully and classify it into ONE of three outcomes:`,
      `- "APPROVED": Safe marketplace photo.`,
      `- "REJECTED": High-confidence explicit violation ONLY.`,
      `- "FLAGGED": Borderline, ambiguous, or lower-confidence sensitive content that MUST be reviewed by a human Super Admin.`,
      ``,
      `WHAT MUST BE REJECTED (only when confidence >= 0.85):`,
      `- Explicit nudity or exposed intimate body areas`,
      `- Pornography or sexually explicit photographs`,
      `- Illegal firearms/explosives, hard drugs, or clearly fraudulent identity documents`,
      ``,
      `FALSE-POSITIVE PROTECTION (MUST BE APPROVED, NEVER REJECTED):`,
      `- Ordinary clothing, dresses, shoes, jewelry, and fashion photography`,
      `- Swimwear, athletic wear, or lingerie shown as normal commercial product listings / mannequins without explicit nudity`,
      `- Normal human portraits, hands holding products, or sellers posing with items`,
      `- Medical devices, educational items, cosmetics, skincare, or baby products`,
      `- Ordinary product advertisements, electronics, cars, houses, furniture, food, and agriculture`,
      ``,
      `DECISION RULE:`,
      `- If the photo is a normal product, clothing/fashion, swimwear product photo, portrait, or commercial ad -> return outcome "APPROVED".`,
      `- If you see explicit nudity, exposed intimate areas, or sexually explicit content with high certainty (>= 0.85) -> return outcome "REJECTED".`,
      `- If you are unsure or the image is suggestive/borderline without clear explicit nudity -> return outcome "FLAGGED" so a human Super Admin can review it.`,
      typeof filename === 'string' && filename.trim()
        ? `Uploaded filename hint: ${filename.slice(0, 80)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: validated.mimeType,
                  data: validated.base64,
                },
              },
              { text: prompt },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outcome: {
                type: Type.STRING,
                enum: ['APPROVED', 'REJECTED', 'FLAGGED'],
                description: 'Moderation decision for this product image.',
              },
              confidence: {
                type: Type.NUMBER,
                description: 'Confidence score between 0.0 and 1.0.',
              },
              detectedCategory: {
                type: Type.STRING,
                enum: [
                  'safe_product',
                  'fashion_apparel',
                  'explicit_nudity',
                  'pornography',
                  'exposed_intimate',
                  'borderline_sensitive',
                  'prohibited_item',
                  'uncertain',
                ],
                description: 'Detected visual safety category.',
              },
              reason: {
                type: Type.STRING,
                description: 'Brief, polite, factual explanation for the seller and admin log.',
              },
            },
            required: ['outcome', 'confidence', 'detectedCategory', 'reason'],
          },
        },
      });

      const parsed = JSON.parse(sanitizeJsonText(response.text)) as {
        outcome?: string;
        confidence?: number;
        detectedCategory?: string;
        reason?: string;
      };

      const rawConfidence = Number(parsed.confidence);
      const confidence = Number.isFinite(rawConfidence)
        ? Math.max(0, Math.min(1, Number(rawConfidence.toFixed(3))))
        : 0.5;
      const detectedCategory = String(parsed.detectedCategory || 'uncertain').slice(0, 40);
      let outcome: 'APPROVED' | 'REJECTED' | 'FLAGGED' =
        parsed.outcome === 'REJECTED' || parsed.outcome === 'FLAGGED' || parsed.outcome === 'APPROVED'
          ? parsed.outcome
          : 'FLAGGED';

      // Enforce false-positive protection thresholds deterministically:
      // 1. Safe product & fashion categories are never rejected.
      if (detectedCategory === 'safe_product' || detectedCategory === 'fashion_apparel') {
        outcome = 'APPROVED';
      }
      // 2. Only auto-REJECT at >= 0.85 confidence; lower confidence becomes FLAGGED for Admin review.
      if (outcome === 'REJECTED' && confidence < 0.85) {
        outcome = 'FLAGGED';
      }

      const reason =
        String(parsed.reason || '').trim().slice(0, 300) ||
        (outcome === 'APPROVED'
          ? 'Image passed automated safety screening.'
          : outcome === 'REJECTED'
          ? 'Explicit or prohibited visual content detected.'
          : 'Image requires manual Super Admin moderation review.');

      res.json({
        outcome,
        confidence,
        detectedCategory,
        reason,
        model: AI_MODEL,
        processingStatus: 'completed',
      });
    } catch (err) {
      console.error('[EMA Server] moderate-image failed:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? `AI image moderation failed: ${err.message}`
            : 'AI image moderation service is temporarily unavailable.',
        code: 'AI_UPSTREAM_ERROR',
      });
    }
  });

  // -------------------------------------------------------------------------
  // POST /api/ai/moderate-text
  // Real AI text screening for product title & description.
  // -------------------------------------------------------------------------
  app.post('/api/ai/moderate-text', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI API key is not configured on the server.',
        code: 'AI_NOT_CONFIGURED',
      });
      return;
    }

    const { title, description } = req.body as {
      title?: unknown;
      description?: unknown;
    };

    const safeTitle = typeof title === 'string' ? title.trim().slice(0, 150) : '';
    const safeDesc = typeof description === 'string' ? description.trim().slice(0, 2200) : '';
    if (!safeTitle || !safeDesc) {
      res.status(400).json({ error: 'Title and description are required.', code: 'INVALID_TEXT' });
      return;
    }

    const prompt = [
      `Moderate this Ethiopian online marketplace listing text (may be in English, Amharic, or mixed).`,
      `Title: ${safeTitle}`,
      `Description: ${safeDesc}`,
      `Rules:`,
      `- REJECTED (only if confidence >= 0.85): Explicit sexual services/pornography, illegal weapons/explosives, hard drugs, counterfeit IDs/banknotes, or blatant phishing/scam instructions.`,
      `- FLAGGED: Suspicious claims, borderline prohibited products, or unclear safety that should be checked by a Super Admin.`,
      `- APPROVED: Legitimate everyday consumer products, services, clothing, vehicles, electronics, property, jobs, and agriculture.`,
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              outcome: {
                type: Type.STRING,
                enum: ['APPROVED', 'REJECTED', 'FLAGGED'],
              },
              confidence: {
                type: Type.NUMBER,
              },
              reason: {
                type: Type.STRING,
              },
            },
            required: ['outcome', 'confidence', 'reason'],
          },
        },
      });

      const parsed = JSON.parse(sanitizeJsonText(response.text)) as {
        outcome?: string;
        confidence?: number;
        reason?: string;
      };

      const rawConfidence = Number(parsed.confidence);
      const confidence = Number.isFinite(rawConfidence)
        ? Math.max(0, Math.min(1, Number(rawConfidence.toFixed(3))))
        : 0.5;
      let outcome: 'APPROVED' | 'REJECTED' | 'FLAGGED' =
        parsed.outcome === 'REJECTED' || parsed.outcome === 'FLAGGED' || parsed.outcome === 'APPROVED'
          ? parsed.outcome
          : 'FLAGGED';
      if (outcome === 'REJECTED' && confidence < 0.85) {
        outcome = 'FLAGGED';
      }

      res.json({
        outcome,
        confidence,
        reason: String(parsed.reason || 'Text checked by AI moderator.').slice(0, 300),
        model: AI_MODEL,
      });
    } catch (err) {
      console.error('[EMA Server] moderate-text failed:', err);
      res.status(502).json({
        error:
          err instanceof Error
            ? `AI text moderation failed: ${err.message}`
            : 'AI text moderation service failed.',
        code: 'AI_UPSTREAM_ERROR',
      });
    }
  });

  // Unknown /api/* routes return JSON 404 (never HTML fallback)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[EMA Server] Running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[EMA Server] Fatal startup error:', err);
  process.exit(1);
});

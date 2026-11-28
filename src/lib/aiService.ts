import { auth } from './firebase';
import { Category, Language, ModerationOutcome } from '../types/marketplace';

export interface AiGeneratedProductDetails {
  likelyProduct: string;
  title: string;
  description: string;
  suggestedCategoryId: string;
  visibleCharacteristics: string[];
  uncertainFieldsToAskSeller: string[];
  model: string;
}

export interface AiImageModerationResponse {
  outcome: ModerationOutcome;
  confidence: number;
  detectedCategory: string;
  reason: string;
  model: string;
  processingStatus: 'completed';
}

export interface AiTextModerationResponse {
  outcome: ModerationOutcome;
  confidence: number;
  reason: string;
  model: string;
}

export interface ApiHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  model: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to use EMA AI features.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Converts a File or data URL into a clean JPEG base64 payload (max 1024px)
 * suitable for fast AI multimodal inspection.
 */
export async function prepareImageForAi(
  source: File | string,
  maxDimension = 1024,
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  if (typeof source === 'string' && source.startsWith('data:image/')) {
    const match = source.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (match) {
      return {
        mimeType: match[1] as 'image/jpeg' | 'image/png' | 'image/webp',
        imageBase64: match[2],
      };
    }
  }

  const dataUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image file.'));
          reader.readAsDataURL(source);
        });

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round(img.width * ratio));
      const height = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Browser canvas unavailable for image preparation.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.82);
      const base64 = jpegUrl.slice(jpegUrl.indexOf(',') + 1);
      resolve({ imageBase64: base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => reject(new Error('Could not decode image for AI analysis.'));
    img.src = dataUrl;
  });
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Unexpected server response (HTTP ${res.status}).`);
  }
  if (!res.ok) {
    const message =
      typeof parsed.error === 'string' && parsed.error.trim()
        ? parsed.error
        : `Request failed with HTTP ${res.status}`;
    throw new Error(message);
  }
  return parsed as unknown as T;
}

export async function checkApiHealth(): Promise<ApiHealthStatus> {
  const res = await fetch('/api/health');
  return parseJsonResponse<ApiHealthStatus>(res);
}

export async function moderateImageWithAi(params: {
  source: File | string;
  filename?: string;
}): Promise<AiImageModerationResponse> {
  const headers = await getAuthHeaders();
  const prepared = await prepareImageForAi(params.source, 900);
  const res = await fetch('/api/ai/moderate-image', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      filename: params.filename || '',
    }),
  });
  return parseJsonResponse<AiImageModerationResponse>(res);
}

export async function generateProductDetailsWithAi(params: {
  source: File | string;
  lang: Language;
  categories: Category[];
}): Promise<AiGeneratedProductDetails> {
  const headers = await getAuthHeaders();
  const prepared = await prepareImageForAi(params.source, 1024);
  const res = await fetch('/api/ai/generate-product-details', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      imageBase64: prepared.imageBase64,
      mimeType: prepared.mimeType,
      lang: params.lang,
      categories: params.categories
        .filter((c) => c.isActive)
        .map((c) => ({ id: c.id, nameEn: c.nameEn, nameAm: c.nameAm })),
    }),
  });
  return parseJsonResponse<AiGeneratedProductDetails>(res);
}

export async function moderateTextWithAi(params: {
  title: string;
  description: string;
}): Promise<AiTextModerationResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/moderate-text', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      title: params.title,
      description: params.description,
    }),
  });
  return parseJsonResponse<AiTextModerationResponse>(res);
}

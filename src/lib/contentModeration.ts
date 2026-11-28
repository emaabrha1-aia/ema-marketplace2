// Automatic Product Text & Image Content Moderation Engine
// Screens product titles, descriptions, and uploaded images BEFORE submission.
// Flags/blocks nudity, pornography, sexually explicit content, illegal items, scams, counterfeit, or abuse.

export interface ModerationVerdict {
  allowed: boolean;
  flaggedReasons: string[];
  severity: 'clean' | 'blocked';
}

const PROHIBITED_TEXT_RULES: { label: string; regex: RegExp }[] = [
  {
    label: 'Sexually explicit or adult content',
    regex: /\b(porn|pornography|xxx|nude|nudity|naked|sex\s*tape|escort|adult\s*video|onlyfans|nsfw|erotic|prostitut|stripper)\b/i,
  },
  {
    label: 'Weapons, firearms, or explosives',
    regex: /\b(firearm|pistol|revolver|ak-?47|rifle|shotgun|ammunition|bullets|grenade|explosive|c4|gun\s*for\s*sale|ሽጉጥ|ጠመንጃ)\b/i,
  },
  {
    label: 'Illegal narcotics or controlled substances',
    regex: /\b(cocaine|heroin|methamphetamine|fentanyl|narcotic|illegal\s*drugs|cannabis\s*sale|marijuana\s*delivery|አደንዛዥ\s*ዕፅ)\b/i,
  },
  {
    label: 'Fraud, scams, or counterfeit currency',
    regex: /\b(counterfeit\s*birr|fake\s*money|black\s*dollar|wash\s*money|money\s*doubling|stolen\s*credit\s*card|hacked\s*bank|telebirr\s*pin|fayda\s*otp|send\s*pin|fake\s*passport|forged\s*id)\b/i,
  },
  {
    label: 'Illegal wildlife or human trafficking',
    regex: /\b(ivory\s*tusk|endangered\s*wildlife|human\s*organ|kidney\s*for\s*sale)\b/i,
  },
  {
    label: 'Abusive or hateful content',
    regex: /\b(hate\s*speech|kill\s*all|terrorist\s*attack)\b/i,
  },
];

export function moderateProductText(title: string, description: string): ModerationVerdict {
  const combined = `${title || ''} ${description || ''}`;
  const flaggedReasons: string[] = [];

  for (const rule of PROHIBITED_TEXT_RULES) {
    if (rule.regex.test(combined)) {
      flaggedReasons.push(rule.label);
    }
  }

  // Flag suspicious filename/spammy scam urgency combined with payment bypass
  if (/(\b100%\s*guaranteed\s*profit\b|\bdouble\s*your\s*birr\b|\bwire\s*now\s*no\s*questions\b)/i.test(combined)) {
    flaggedReasons.push('Suspicious financial scam language');
  }

  return {
    allowed: flaggedReasons.length === 0,
    flaggedReasons,
    severity: flaggedReasons.length === 0 ? 'clean' : 'blocked',
  };
}

const PROHIBITED_FILENAME_REGEX = /(porn|xxx|nude|naked|nsfw|hentai|sex|gore|weapon|gun|cocaine)/i;

// Client-side image safety pre-screener:
// 1. Validates strict image MIME type, safe filename, and realistic dimensions
// 2. Runs a YCbCr skin-tone density + center-frame explicit-exposure heuristic on downsampled canvas pixels
// Note: Every uploaded product STILL enters status: 'PENDING_REVIEW' for mandatory Super Admin human approval.
export async function moderateProductImageFile(file: File): Promise<ModerationVerdict> {
  const flaggedReasons: string[] = [];

  if (!file.type.startsWith('image/')) {
    return {
      allowed: false,
      flaggedReasons: ['Only valid image files (JPEG, PNG, WebP) are permitted.'],
      severity: 'blocked',
    };
  }

  if (PROHIBITED_FILENAME_REGEX.test(file.name)) {
    flaggedReasons.push('Image filename matches prohibited/inappropriate content rules.');
  }

  try {
    const bitmapUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Corrupted or unreadable image file'));
        el.src = bitmapUrl;
      });

      if (img.naturalWidth < 80 || img.naturalHeight < 80) {
        flaggedReasons.push('Image resolution is too low (minimum 80x80 pixels).');
      }

      // Downsample to 96x96 for fast YCbCr skin-exposure screening
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let skinPixels = 0;
        let centerSkinPixels = 0;
        let centerTotal = 0;
        const totalPixels = size * size;

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            // Standard YCbCr skin chrominance bounds (adapted for broad skin tones)
            const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
            const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
            const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

            const isSkin =
              yVal > 50 &&
              yVal < 235 &&
              cb >= 77 &&
              cb <= 127 &&
              cr >= 133 &&
              cr <= 175 &&
              r > g &&
              r > b &&
              Math.abs(r - g) > 12;

            if (isSkin) skinPixels++;
            if (x >= 20 && x <= 76 && y >= 20 && y <= 76) {
              centerTotal++;
              if (isSkin) centerSkinPixels++;
            }
          }
        }

        const skinRatio = skinPixels / totalPixels;
        const centerSkinRatio = centerTotal > 0 ? centerSkinPixels / centerTotal : 0;

        // Conservative high threshold to avoid false-positives on furniture/wood/fashion while blocking explicit nudity
        if (skinRatio > 0.62 && centerSkinRatio > 0.72) {
          flaggedReasons.push(
            'Image was automatically flagged for potential nudity or inappropriate explicit content.'
          );
        }
      }
    } finally {
      URL.revokeObjectURL(bitmapUrl);
    }
  } catch {
    flaggedReasons.push('Unable to inspect image safety — please choose a standard JPEG or PNG photo.');
  }

  return {
    allowed: flaggedReasons.length === 0,
    flaggedReasons,
    severity: flaggedReasons.length === 0 ? 'clean' : 'blocked',
  };
}

export function isSafeHttpOrHashUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateEthiopianPhone(raw: string): { valid: boolean; normalized: string } {
  const cleaned = (raw || '').replace(/[\s\-()]/g, '');
  // Valid Ethiopian mobile formats: +2519XXXXXXXX, +2517XXXXXXXX, 09XXXXXXXX, 07XXXXXXXX
  if (/^\+251[97]\d{8}$/.test(cleaned)) {
    return { valid: true, normalized: cleaned };
  }
  if (/^0[97]\d{8}$/.test(cleaned)) {
    return { valid: true, normalized: `+251${cleaned.slice(1)}` };
  }
  if (/^251[97]\d{8}$/.test(cleaned)) {
    return { valid: true, normalized: `+${cleaned}` };
  }
  return { valid: false, normalized: cleaned };
}

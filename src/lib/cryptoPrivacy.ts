// Web Crypto Privacy Utilities for EMA Marketplace
// Generates tamper-evident SHA-256 digests for Fayda document bundles, signed Seller Agreements,
// and privacy-preserving phone hash keys (preventing duplicate registrations without exposing raw phone numbers).

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic non-crypto fingerprint if subtle crypto unavailable
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fb_${(h >>> 0).toString(16).padStart(8, '0')}_${input.length}`;
}

export async function hashPhoneForRegistry(normalizedPhone: string): Promise<string> {
  const digest = await sha256Hex(`ema_eth_phone_v1::${normalizedPhone.trim().toLowerCase()}`);
  return `ph_${digest.slice(0, 48)}`;
}

export function computeRetentionExpiryIso(days = 90): string {
  const clamped = Math.max(7, Math.min(365, Math.round(days)));
  const expiry = new Date(Date.now() + clamped * 24 * 60 * 60 * 1000);
  return expiry.toISOString();
}

// Verbatim EMA SELLER AGREEMENT text required by platform policy
export const EMA_SELLER_AGREEMENT_VERSION = 'EMA-SELLER-v1.0-2026';

export const EMA_SELLER_AGREEMENT_PARAGRAPHS: readonly string[] = [
  'EMA SELLER AGREEMENT',
  'I confirm that the personal and business information I provide is accurate.',
  'I agree to sell genuine products and provide accurate product descriptions, prices and images.',
  'I agree to treat buyers respectfully and fulfill my responsibilities as a seller.',
  'I agree not to upload prohibited, fraudulent, misleading or inappropriate content.',
  'I agree to protect customer information and respect the privacy of other users.',
  'I understand that EMA may reject or remove listings that violate marketplace policies.',
  'I understand that my seller account may be restricted if I violate these terms.',
  'I confirm that I have read and voluntarily accepted this agreement.',
] as const;

export const EMA_SELLER_AGREEMENT_FULL_TEXT = EMA_SELLER_AGREEMENT_PARAGRAPHS.join('\n\n');

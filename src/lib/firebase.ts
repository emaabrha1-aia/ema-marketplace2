import { initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, GoogleAuthProvider, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import { getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback gracefully if browser storage is restricted in private/iframe mode
});
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_ADMIN_EMAIL = 'emaabrha1@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate Firestore connectivity on app startup
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

/**
 * Compresses an uploaded image file to a crisp, mobile-optimized JPEG/WebP blob
 * and returns both Blob (for Firebase Storage) and compact Data URL fallback.
 */
async function compressImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.78
): Promise<{ blob: Blob; dataUrl: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode selected image.'));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Image compression failed.'))),
        'image/jpeg',
        quality
      );
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Uploads a product photo to Firebase Storage with progress tracking.
 * If Firebase Storage is not yet activated in the Firebase Console, gracefully falls
 * back to a tightly compressed (<200KB) image data URL so sellers can still publish smoothly.
 */
export async function uploadProductImage(
  file: File,
  userId: string,
  onProgress?: (pct: number) => void
): Promise<{ url: string; mode: 'storage' | 'optimized-fallback' }> {
  onProgress?.(15);
  const { blob, dataUrl } = await compressImageFile(file, 960, 0.78);
  onProgress?.(40);

  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  const storageRef = ref(storage, `listings/${userId}/${safeName}`);

  try {
    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, blob, { contentType: 'image/jpeg' });
      const timeout = window.setTimeout(() => {
        task.cancel();
        reject(new Error('Storage upload timed out'));
      }, 12000);

      task.on(
        'state_changed',
        (snap) => {
          const pct = Math.round(40 + (snap.bytesTransferred / Math.max(1, snap.totalBytes)) * 55);
          onProgress?.(pct);
        },
        (err) => {
          window.clearTimeout(timeout);
          reject(err);
        },
        async () => {
          window.clearTimeout(timeout);
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            resolve(downloadUrl);
          } catch (err) {
            reject(err);
          }
        }
      );
    });

    onProgress?.(100);
    return { url, mode: 'storage' };
  } catch {
    // Fallback to tighter compression if Storage bucket is not yet enabled in Firebase Console
    let fallbackUrl = dataUrl;
    if (fallbackUrl.length > 220_000) {
      const smaller = await compressImageFile(file, 680, 0.65);
      fallbackUrl = smaller.dataUrl;
    }
    if (fallbackUrl.length > 290_000) {
      const tiny = await compressImageFile(file, 520, 0.55);
      fallbackUrl = tiny.dataUrl;
    }
    onProgress?.(100);
    return { url: fallbackUrl, mode: 'optimized-fallback' };
  }
}

export async function uploadPrivateVerificationAsset(
  dataUrlOrBlob: string | Blob,
  userId: string,
  kind: 'selfie' | 'fayda_front' | 'fayda_back' | 'signature'
): Promise<string> {
  const maxBytes = kind === 'signature' ? 230_000 : 420_000;
  let blob: Blob;
  let fallbackDataUrl = '';

  if (typeof dataUrlOrBlob === 'string') {
    fallbackDataUrl = dataUrlOrBlob;
    const res = await fetch(dataUrlOrBlob);
    blob = await res.blob();
  } else {
    blob = dataUrlOrBlob;
    fallbackDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.readAsDataURL(blob);
    });
  }

  const ext = kind === 'signature' ? 'png' : 'jpg';
  const safeName = `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const storageRef = ref(storage, `verifications/${userId}/${safeName}`);

  try {
    const url = await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, blob, {
        contentType: kind === 'signature' ? 'image/png' : 'image/jpeg',
      });
      const timeout = window.setTimeout(() => {
        task.cancel();
        reject(new Error('Storage upload timed out'));
      }, 10000);

      task.on(
        'state_changed',
        undefined,
        (err) => {
          window.clearTimeout(timeout);
          reject(err);
        },
        async () => {
          window.clearTimeout(timeout);
          try {
            const downloadUrl = await getDownloadURL(task.snapshot.ref);
            resolve(downloadUrl);
          } catch (err) {
            reject(err);
          }
        }
      );
    });
    return url;
  } catch {
    if (fallbackDataUrl.length <= maxBytes) {
      return fallbackDataUrl;
    }
    // Re-compress fallback if slightly oversized
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to compress verification image'));
      el.src = fallbackDataUrl;
    });
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 640 / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return fallbackDataUrl.slice(0, maxBytes);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL(kind === 'signature' ? 'image/png' : 'image/jpeg', 0.62);
  }
}

export async function uploadAdminAsset(
  file: File,
  folder: 'ads' | 'branding'
): Promise<string> {
  const { blob, dataUrl } = await compressImageFile(file, folder === 'ads' ? 1280 : 400, 0.8);
  const safeName = `${folder}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.jpg`;
  const storageRef = ref(storage, `admin/${folder}/${safeName}`);

  try {
    return await new Promise<string>((resolve, reject) => {
      const task = uploadBytesResumable(storageRef, blob, { contentType: 'image/jpeg' });
      const timeout = window.setTimeout(() => {
        task.cancel();
        reject(new Error('Storage timeout'));
      }, 10000);
      task.on(
        'state_changed',
        undefined,
        (err) => {
          window.clearTimeout(timeout);
          reject(err);
        },
        async () => {
          window.clearTimeout(timeout);
          try {
            resolve(await getDownloadURL(task.snapshot.ref));
          } catch (err) {
            reject(err);
          }
        }
      );
    });
  } catch {
    if (dataUrl.length <= 280_000) return dataUrl;
    const smaller = await compressImageFile(file, 720, 0.62);
    return smaller.dataUrl;
  }
}

export { firebaseConfig };


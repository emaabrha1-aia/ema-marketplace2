import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  AdminAuditLog,
  AdvertisementSlide,
  AppNotification,
  AppSettings,
  BlockedUser,
  BuyerRecord,
  Category,
  ChatMessage,
  ChatThread,
  Favorite,
  FaydaStatus,
  FaydaVerificationSubmission,
  Listing,
  ListingCondition,
  ListingReport,
  ListingStatus,
  ModerationFinalOutcome,
  ModerationOutcome,
  ModerationResult,
  NotificationCategory,
  Order,
  OrderStatus,
  PaymentProvider,
  PaymentRecord,
  PaymentStatus,
  ReportReason,
  SCHEMA_LIMITS,
  SellerAgreementRecord,
  SellerRecord,
  StoredUserRole,
  UserPrivateInfo,
  UserProfile,
} from '../types/marketplace';
import {
  DEFAULT_ADVERTISEMENTS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_CATEGORIES,
  getApproximatePublicCoords,
  SEED_LISTINGS,
} from '../data/ethiopia';
import {
  computeRetentionExpiryIso,
  EMA_SELLER_AGREEMENT_FULL_TEXT,
  EMA_SELLER_AGREEMENT_VERSION,
  hashPhoneForRegistry,
  sha256Hex,
} from './cryptoPrivacy';

function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX);
}

function clampString(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

function toMillis(ts?: Timestamp | null): number {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return 0;
}

function normalizeUserProfile(raw: Partial<UserProfile>, uid: string): UserProfile {
  const coords = getApproximatePublicCoords(raw.city || 'Addis Ababa');
  return {
    uid: raw.uid || uid,
    displayName: raw.displayName || 'EMA Member',
    firstName: raw.firstName || '',
    fatherName: raw.fatherName || '',
    photoURL: raw.photoURL || '',
    region: raw.region || coords.region,
    city: raw.city || 'Addis Ababa',
    approxLat: typeof raw.approxLat === 'number' ? raw.approxLat : coords.lat,
    approxLng: typeof raw.approxLng === 'number' ? raw.approxLng : coords.lng,
    locationConsent: Boolean(raw.locationConsent),
    shareBuyerLocation: Boolean(raw.shareBuyerLocation),
    bio: raw.bio || '',
    showPhone: Boolean(raw.showPhone),
    telebirrPhone: raw.telebirrPhone || '',
    phoneVerified: Boolean(raw.phoneVerified),
    role: (raw.role as StoredUserRole) || 'BUYER',
    isSuspended: Boolean(raw.isSuspended),
    faydaStatus: (raw.faydaStatus as FaydaStatus) || 'not_verified',
    faydaTransactionRef: raw.faydaTransactionRef || '',
    faydaVerifiedAt: raw.faydaVerifiedAt || '',
    faydaFailureReason: raw.faydaFailureReason || '',
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
  };
}

function normalizeListing(raw: Partial<Listing>): Listing {
  const coords = getApproximatePublicCoords(raw.city || 'Addis Ababa', raw.subCity);
  return {
    ...(raw as Listing),
    region: raw.region || coords.region,
    approxLat: typeof raw.approxLat === 'number' ? raw.approxLat : coords.lat,
    approxLng: typeof raw.approxLng === 'number' ? raw.approxLng : coords.lng,
    sellerVerified: Boolean(raw.sellerVerified),
    sellerTelebirrPhone: raw.sellerTelebirrPhone || '',
    viewsCount: typeof raw.viewsCount === 'number' ? raw.viewsCount : 0,
  };
}

// ============================================================================
// ADMIN AUDIT LOGS & NOTIFICATIONS
// ============================================================================

export async function logAdminAction(
  admin: UserProfile,
  action: string,
  targetCollection: string,
  targetId: string,
  details: string
): Promise<void> {
  const id = generateSafeId('log');
  try {
    await setDoc(doc(db, 'adminLogs', id), {
      id,
      adminId: admin.uid,
      adminName: clampString(admin.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Super Admin',
      action: clampString(action, 80),
      targetCollection: clampString(targetCollection, 60),
      targetId: clampString(targetId, 128),
      details: clampString(details, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Admin audit log skipped:', err);
  }
}

export function subscribeAdminLogs(onUpdate: (logs: AdminAuditLog[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'adminLogs'),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as AdminAuditLog)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      console.warn('Admin logs listener:', error.message);
      onUpdate([]);
    }
  );
}

export async function createNotification(input: {
  recipientId: string;
  senderId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  relatedId?: string;
}): Promise<void> {
  const id = generateSafeId('ntf');
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      recipientId: clampString(input.recipientId, 128),
      senderId: clampString(input.senderId, 128),
      category: input.category,
      title: clampString(input.title, 120),
      message: clampString(input.message, 500),
      relatedId: clampString(input.relatedId || '', 128),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Notification create warning:', err);
  }
}

export function subscribeUserNotifications(
  uid: string,
  isSuperAdmin: boolean,
  onUpdate: (items: AppNotification[]) => void
): Unsubscribe {
  let userItems: AppNotification[] = [];
  let adminItems: AppNotification[] = [];

  const emit = () => {
    const map = new Map<string, AppNotification>();
    for (const item of [...userItems, ...adminItems]) {
      map.set(item.id, item);
    }
    onUpdate(Array.from(map.values()).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
  };

  const unsubUser = onSnapshot(
    query(collection(db, 'notifications'), where('recipientId', '==', uid)),
    (snap) => {
      userItems = snap.docs.map((d) => d.data() as AppNotification);
      emit();
    },
    () => {}
  );

  let unsubAdmin: Unsubscribe = () => {};
  if (isSuperAdmin) {
    unsubAdmin = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', 'SUPER_ADMIN')),
      (snap) => {
        adminItems = snap.docs.map((d) => d.data() as AppNotification);
        emit();
      },
      () => {}
    );
  }

  return () => {
    unsubUser();
    unsubAdmin();
  };
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch {
    // Non-blocking
  }
}

// ============================================================================
// APP SETTINGS (DYNAMIC SUPER ADMIN NO-CODE CONFIG)
// ============================================================================

export function subscribeAppSettings(onUpdate: (settings: AppSettings) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'appSettings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...DEFAULT_APP_SETTINGS, updatedAt: null });
        return;
      }
      const raw = snap.data() as Partial<AppSettings>;
      onUpdate({
        ...DEFAULT_APP_SETTINGS,
        ...raw,
        id: 'global',
        customLocations: Array.isArray(raw.customLocations) ? raw.customLocations : [],
      });
    },
    () => {
      onUpdate({ ...DEFAULT_APP_SETTINGS, updatedAt: null });
    }
  );
}

export async function saveAppSettingsAdmin(
  admin: UserProfile,
  settings: Omit<AppSettings, 'id' | 'updatedAt'>
): Promise<void> {
  const refDoc = doc(db, 'appSettings', 'global');
  const payload = {
    id: 'global',
    appName: clampString(settings.appName, 60) || 'EMA',
    appNameAm: clampString(settings.appNameAm, 60),
    logoUrl: clampString(settings.logoUrl, 300000),
    primaryColor: clampString(settings.primaryColor, 20) || '#059669',
    themePreset: settings.themePreset,
    showAdSlider: Boolean(settings.showAdSlider),
    showFeaturedSection: Boolean(settings.showFeaturedSection),
    showCategoriesBar: Boolean(settings.showCategoriesBar),
    autoModerationEnabled: Boolean(settings.autoModerationEnabled),
    documentRetentionDays: Math.max(7, Math.min(365, Math.round(Number(settings.documentRetentionDays) || 90))),
    marketplacePolicies: clampString(settings.marketplacePolicies, 2000),
    customLocations: (settings.customLocations || [])
      .map((s) => clampString(s, 60))
      .filter(Boolean)
      .slice(0, 30),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) {
      await updateDoc(refDoc, {
        appName: payload.appName,
        appNameAm: payload.appNameAm,
        logoUrl: payload.logoUrl,
        primaryColor: payload.primaryColor,
        themePreset: payload.themePreset,
        showAdSlider: payload.showAdSlider,
        showFeaturedSection: payload.showFeaturedSection,
        showCategoriesBar: payload.showCategoriesBar,
        autoModerationEnabled: payload.autoModerationEnabled,
        documentRetentionDays: payload.documentRetentionDays,
        marketplacePolicies: payload.marketplacePolicies,
        customLocations: payload.customLocations,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(refDoc, payload);
    }
    await logAdminAction(
      admin,
      'UPDATE_APP_SETTINGS',
      'appSettings',
      'global',
      `Updated branding/settings: ${payload.appName}, theme=${payload.themePreset}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/global');
  }
}

// ============================================================================
// FIVE-SLIDE HOMEPAGE ADVERTISEMENT SYSTEM
// ============================================================================

export function subscribeAdvertisements(
  onUpdate: (slides: AdvertisementSlide[]) => void,
  includeDisabled = false
): Unsubscribe {
  const colRef = collection(db, 'advertisements');
  const q = includeDisabled ? query(colRef) : query(colRef, where('isEnabled', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        const defaults = DEFAULT_ADVERTISEMENTS.map((d) => ({ ...d, createdAt: null, updatedAt: null }));
        onUpdate(includeDisabled ? defaults : defaults.filter((s) => s.isEnabled));
        return;
      }
      const list = snap.docs
        .map((d) => d.data() as AdvertisementSlide)
        .sort((a, b) => (a.slot ?? 9) - (b.slot ?? 9));
      onUpdate(list);
    },
    () => {
      const defaults = DEFAULT_ADVERTISEMENTS.map((d) => ({ ...d, createdAt: null, updatedAt: null }));
      onUpdate(includeDisabled ? defaults : defaults.filter((s) => s.isEnabled));
    }
  );
}

export async function saveAdvertisementSlideAdmin(
  admin: UserProfile,
  slide: Omit<AdvertisementSlide, 'createdAt' | 'updatedAt'>
): Promise<void> {
  const safeId = slide.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `ad_slide_${slide.slot}`;
  const adRef = doc(db, 'advertisements', safeId);
  const cleanSlot = Math.max(1, Math.min(5, Math.round(Number(slide.slot) || 1)));

  try {
    const existing = await getDoc(adRef);
    const fields = {
      slot: cleanSlot,
      titleEn: clampString(slide.titleEn, 100) || `Slide ${cleanSlot}`,
      titleAm: clampString(slide.titleAm, 100),
      subtitleEn: clampString(slide.subtitleEn, 180),
      subtitleAm: clampString(slide.subtitleAm, 180),
      imageUrl: clampString(slide.imageUrl, 350000),
      linkUrl: clampString(slide.linkUrl, 300),
      ctaLabelEn: clampString(slide.ctaLabelEn, 40) || 'Explore',
      ctaLabelAm: clampString(slide.ctaLabelAm, 40) || 'ይመልከቱ',
      isEnabled: Boolean(slide.isEnabled),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(adRef, fields);
    } else {
      await setDoc(adRef, {
        id: safeId,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
    await logAdminAction(
      admin,
      'SAVE_ADVERTISEMENT',
      'advertisements',
      safeId,
      `Saved slide #${cleanSlot}: ${fields.titleEn} (enabled=${fields.isEnabled})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `advertisements/${safeId}`);
  }
}

export async function deleteAdvertisementSlideAdmin(admin: UserProfile, adId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'advertisements', adId));
    await logAdminAction(admin, 'DELETE_ADVERTISEMENT', 'advertisements', adId, `Deleted advertisement slide ${adId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `advertisements/${adId}`);
  }
}

export async function seedDefaultAdvertisementsAdmin(admin: UserProfile): Promise<number> {
  let count = 0;
  for (const ad of DEFAULT_ADVERTISEMENTS) {
    const refDoc = doc(db, 'advertisements', ad.id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        ...ad,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    }
  }
  if (count > 0) {
    await logAdminAction(admin, 'SEED_ADVERTISEMENTS', 'advertisements', 'all', `Initialized ${count} default homepage slides`);
  }
  return count;
}

// ============================================================================
// USER PROFILE, BUYER REGISTRATION, DUPLICATE PHONE CHECK, & SELLER METADATA
// ============================================================================

export async function checkAndClaimPhoneNumber(normalizedPhone: string, uid: string): Promise<void> {
  const phoneHash = await hashPhoneForRegistry(normalizedPhone);
  const regRef = doc(db, 'phoneRegistry', phoneHash);
  const snap = await getDoc(regRef);
  if (snap.exists() && snap.data()?.uid !== uid) {
    throw new Error('This phone number is already registered to another EMA account.');
  }
  if (!snap.exists()) {
    await setDoc(regRef, {
      phoneHash,
      uid,
      createdAt: serverTimestamp(),
    });
  }
}

export async function createRegisteredBuyerProfile(
  firebaseUser: User,
  details: {
    firstName: string;
    fatherName: string;
    phone: string;
    email: string;
    phoneVerified?: boolean;
  }
): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> {
  const uid = firebaseUser.uid;
  const firstName = clampString(details.firstName, SCHEMA_LIMITS.NAME_PART_MAX);
  const fatherName = clampString(details.fatherName, SCHEMA_LIMITS.NAME_PART_MAX);
  const displayName = clampString(`${firstName} ${fatherName}`, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Buyer';
  const defaultCoords = getApproximatePublicCoords('Addis Ababa');

  // Claim unique phone hash before finalizing profile
  await checkAndClaimPhoneNumber(details.phone, uid);

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const buyerRef = doc(db, 'buyers', uid);

  try {
    await setDoc(userRef, {
      uid,
      displayName,
      firstName,
      fatherName,
      photoURL: clampString(firebaseUser.photoURL || '', 500),
      region: defaultCoords.region,
      city: 'Addis Ababa',
      approxLat: defaultCoords.lat,
      approxLng: defaultCoords.lng,
      locationConsent: false,
      shareBuyerLocation: false,
      bio: '',
      showPhone: false,
      telebirrPhone: '',
      phoneVerified: Boolean(details.phoneVerified),
      role: 'BUYER',
      isSuspended: false,
      faydaStatus: 'not_verified',
      faydaTransactionRef: '',
      faydaVerifiedAt: '',
      faydaFailureReason: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(privateRef, {
      uid,
      email: clampString(details.email || firebaseUser.email || '', SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(details.phone, SCHEMA_LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });

    await setDoc(buyerRef, {
      uid,
      firstName,
      fatherName,
      displayName,
      city: 'Addis Ababa',
      region: defaultCoords.region,
      approxLat: defaultCoords.lat,
      approxLng: defaultCoords.lng,
      shareLocation: false,
      phoneVerified: Boolean(details.phoneVerified),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const [uSnap, pSnap] = await Promise.all([getDoc(userRef), getDoc(privateRef)]);
    return {
      profile: normalizeUserProfile(uSnap.data() as Partial<UserProfile>, uid),
      privateInfo: pSnap.data() as UserPrivateInfo,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}`);
  }
}

export async function ensureUserProfile(
  firebaseUser: User
): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo }> {
  const userPath = `users/${firebaseUser.uid}`;
  const privatePath = `users/${firebaseUser.uid}/private/info`;
  const userRef = doc(db, 'users', firebaseUser.uid);
  const privateRef = doc(db, 'users', firebaseUser.uid, 'private', 'info');

  const isBootAdmin =
    firebaseUser.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() &&
    firebaseUser.emailVerified;

  try {
    const [userSnap, privateSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(privateRef).catch(() => null),
    ]);

    let profile: UserProfile;
    if (!userSnap.exists()) {
      const defaultCoords = getApproximatePublicCoords('Addis Ababa');
      const fullName = clampString(
        firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'EMA Member',
        SCHEMA_LIMITS.DISPLAY_NAME_MAX
      );
      const parts = fullName.split(/\s+/);
      const firstName = clampString(parts[0] || fullName, SCHEMA_LIMITS.NAME_PART_MAX);
      const fatherName = clampString(parts.slice(1).join(' ') || 'Member', SCHEMA_LIMITS.NAME_PART_MAX);

      const payload = {
        uid: firebaseUser.uid,
        displayName: fullName,
        firstName,
        fatherName,
        photoURL: clampString(firebaseUser.photoURL || '', 500),
        region: defaultCoords.region,
        city: 'Addis Ababa',
        approxLat: defaultCoords.lat,
        approxLng: defaultCoords.lng,
        locationConsent: false,
        shareBuyerLocation: false,
        bio: '',
        showPhone: false,
        telebirrPhone: '',
        phoneVerified: Boolean(firebaseUser.phoneNumber),
        role: isBootAdmin ? ('SUPER_ADMIN' as const) : ('BUYER' as const),
        isSuspended: false,
        faydaStatus: isBootAdmin ? ('verified' as const) : ('not_verified' as const),
        faydaTransactionRef: isBootAdmin ? 'FYD-ADMIN-BOOTSTRAP' : '',
        faydaVerifiedAt: isBootAdmin ? new Date().toISOString() : '',
        faydaFailureReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      const created = await getDoc(userRef);
      profile = normalizeUserProfile(created.data() as Partial<UserProfile>, firebaseUser.uid);

      // Also create corresponding buyer record if non-admin
      if (!isBootAdmin) {
        await setDoc(doc(db, 'buyers', firebaseUser.uid), {
          uid: firebaseUser.uid,
          firstName,
          fatherName,
          displayName: fullName,
          city: 'Addis Ababa',
          region: defaultCoords.region,
          approxLat: defaultCoords.lat,
          approxLng: defaultCoords.lng,
          shareLocation: false,
          phoneVerified: Boolean(firebaseUser.phoneNumber),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
    } else {
      const existingData = userSnap.data() as Partial<UserProfile>;
      if (!('faydaStatus' in existingData)) {
        const defaultCoords = getApproximatePublicCoords(existingData.city || 'Addis Ababa');
        await updateDoc(userRef, {
          region: defaultCoords.region,
          approxLat: defaultCoords.lat,
          approxLng: defaultCoords.lng,
          locationConsent: false,
          faydaStatus: isBootAdmin ? 'verified' : 'not_verified',
          faydaTransactionRef: isBootAdmin ? 'FYD-ADMIN-BOOTSTRAP' : '',
          faydaVerifiedAt: isBootAdmin ? new Date().toISOString() : '',
          faydaFailureReason: '',
          updatedAt: serverTimestamp(),
        });
        const refreshed = await getDoc(userRef);
        profile = normalizeUserProfile(refreshed.data() as Partial<UserProfile>, firebaseUser.uid);
      } else {
        profile = normalizeUserProfile(existingData, firebaseUser.uid);
      }
    }

    let privateInfo: UserPrivateInfo;
    if (!privateSnap || !privateSnap.exists()) {
      const privPayload = {
        uid: firebaseUser.uid,
        email: clampString(firebaseUser.email || '', SCHEMA_LIMITS.EMAIL_MAX),
        phone: clampString(firebaseUser.phoneNumber || '', SCHEMA_LIMITS.PHONE_MAX),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privPayload);
      const createdPriv = await getDoc(privateRef);
      privateInfo = createdPriv.data() as UserPrivateInfo;
    } else {
      privateInfo = privateSnap.data() as UserPrivateInfo;
    }

    return { profile, privateInfo };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${privatePath}`);
  }
}

export async function updateUserProfileData(
  uid: string,
  profileUpdates: {
    displayName: string;
    firstName?: string;
    fatherName?: string;
    region: string;
    city: string;
    approxLat: number;
    approxLng: number;
    locationConsent: boolean;
    shareBuyerLocation?: boolean;
    bio: string;
    showPhone: boolean;
    telebirrPhone?: string;
    photoURL?: string;
  },
  privateUpdates: {
    email: string;
    phone: string;
  }
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  const sellerRef = doc(db, 'sellers', uid);
  const buyerRef = doc(db, 'buyers', uid);

  const cleanName = clampString(profileUpdates.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Member';
  const cleanTelebirr = clampString(profileUpdates.telebirrPhone || '', SCHEMA_LIMITS.PHONE_MAX);

  try {
    await updateDoc(userRef, {
      displayName: cleanName,
      ...(profileUpdates.firstName !== undefined
        ? { firstName: clampString(profileUpdates.firstName, SCHEMA_LIMITS.NAME_PART_MAX) }
        : {}),
      ...(profileUpdates.fatherName !== undefined
        ? { fatherName: clampString(profileUpdates.fatherName, SCHEMA_LIMITS.NAME_PART_MAX) }
        : {}),
      region: clampString(profileUpdates.region, SCHEMA_LIMITS.REGION_MAX),
      city: clampString(profileUpdates.city, SCHEMA_LIMITS.CITY_MAX),
      approxLat: Number(profileUpdates.approxLat) || 9.0192,
      approxLng: Number(profileUpdates.approxLng) || 38.7525,
      locationConsent: Boolean(profileUpdates.locationConsent),
      ...(profileUpdates.shareBuyerLocation !== undefined
        ? { shareBuyerLocation: Boolean(profileUpdates.shareBuyerLocation) }
        : {}),
      bio: clampString(profileUpdates.bio, SCHEMA_LIMITS.BIO_MAX),
      showPhone: Boolean(profileUpdates.showPhone),
      ...(profileUpdates.telebirrPhone !== undefined ? { telebirrPhone: cleanTelebirr } : {}),
      ...(profileUpdates.photoURL !== undefined
        ? { photoURL: clampString(profileUpdates.photoURL, 500) }
        : {}),
      updatedAt: serverTimestamp(),
    });

    await updateDoc(privateRef, {
      email: clampString(privateUpdates.email, SCHEMA_LIMITS.EMAIL_MAX),
      phone: clampString(privateUpdates.phone, SCHEMA_LIMITS.PHONE_MAX),
      updatedAt: serverTimestamp(),
    });

    // Keep sellers/{uid} synchronized when Telebirr or city changes
    const sellerSnap = await getDoc(sellerRef).catch(() => null);
    if (sellerSnap && sellerSnap.exists()) {
      await updateDoc(sellerRef, {
        displayName: cleanName,
        telebirrPhone: cleanTelebirr,
        region: clampString(profileUpdates.region, SCHEMA_LIMITS.REGION_MAX),
        city: clampString(profileUpdates.city, SCHEMA_LIMITS.CITY_MAX),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    // Keep buyers/{uid} synchronized
    const buyerSnap = await getDoc(buyerRef).catch(() => null);
    if (buyerSnap && buyerSnap.exists()) {
      await updateDoc(buyerRef, {
        displayName: cleanName,
        city: clampString(profileUpdates.city, SCHEMA_LIMITS.CITY_MAX),
        region: clampString(profileUpdates.region, SCHEMA_LIMITS.REGION_MAX),
        approxLat: Number(profileUpdates.approxLat) || 9.0192,
        approxLng: Number(profileUpdates.approxLng) || 38.7525,
        shareLocation: Boolean(profileUpdates.shareBuyerLocation),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateSellerTelebirrPhone(
  profile: UserProfile,
  telebirrPhone: string
): Promise<void> {
  const cleanPhone = clampString(telebirrPhone, SCHEMA_LIMITS.PHONE_MAX);
  const userRef = doc(db, 'users', profile.uid);
  const sellerRef = doc(db, 'sellers', profile.uid);
  try {
    await updateDoc(userRef, {
      telebirrPhone: cleanPhone,
      updatedAt: serverTimestamp(),
    });
    const sellerSnap = await getDoc(sellerRef);
    if (sellerSnap.exists()) {
      await updateDoc(sellerRef, {
        telebirrPhone: cleanPhone,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(sellerRef, {
        uid: profile.uid,
        displayName: clampString(profile.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        telebirrPhone: cleanPhone,
        region: profile.region || 'Addis Ababa',
        city: profile.city || 'Addis Ababa',
        faydaStatus: profile.faydaStatus,
        totalSalesETB: 0,
        completedOrders: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `sellers/${profile.uid}`);
  }
}

// ============================================================================
// 7-STEP FAYDA IDENTITY DOCUMENT SUBMISSION & SIGNED SELLER AGREEMENT
// ============================================================================

export async function submitFaydaDocumentVerification(input: {
  seller: UserProfile;
  selfieImage: string;
  faydaFrontImage: string;
  faydaBackImage: string;
  signatureImage: string;
  retentionDays?: number;
}): Promise<{ verificationId: string; agreementId: string; transactionRef: string }> {
  const verificationId = generateSafeId('fyd');
  const agreementId = generateSafeId('agr');
  const transactionRef = `FYD-${Date.now().toString(36).toUpperCase()}-${Math.random()
    .toString(36)
    .slice(2, 7)
    .toUpperCase()}`;

  const acceptedIso = new Date().toISOString();
  const [agreementTextHash, documentHash] = await Promise.all([
    sha256Hex(`${EMA_SELLER_AGREEMENT_VERSION}::${EMA_SELLER_AGREEMENT_FULL_TEXT}`),
    sha256Hex(
      `${input.seller.uid}::${transactionRef}::${input.selfieImage.slice(0, 128)}::${input.faydaFrontImage.slice(0, 128)}::${input.faydaBackImage.slice(0, 128)}`
    ),
  ]);

  const retentionExpiresAt = computeRetentionExpiryIso(input.retentionDays ?? 90);

  const batch = writeBatch(db);

  // 1. Immutable signed seller agreement
  batch.set(doc(db, 'sellerAgreements', agreementId), {
    id: agreementId,
    sellerId: input.seller.uid,
    sellerName: clampString(input.seller.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    agreementVersion: EMA_SELLER_AGREEMENT_VERSION,
    agreementTextHash,
    signatureImage: clampString(input.signatureImage, SCHEMA_LIMITS.MAX_SIGNATURE_IMAGE_STRING),
    accepted: true,
    acceptedIso,
    createdAt: serverTimestamp(),
  });

  // 2. Private identity document verification submission (strictly pending until Super Admin reviews)
  batch.set(doc(db, 'faydaVerifications', verificationId), {
    id: verificationId,
    sellerId: input.seller.uid,
    sellerName: clampString(input.seller.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    transactionRef,
    selfieImage: clampString(input.selfieImage, SCHEMA_LIMITS.MAX_VERIFICATION_IMAGE_STRING),
    faydaFrontImage: clampString(input.faydaFrontImage, SCHEMA_LIMITS.MAX_VERIFICATION_IMAGE_STRING),
    faydaBackImage: clampString(input.faydaBackImage, SCHEMA_LIMITS.MAX_VERIFICATION_IMAGE_STRING),
    agreementId,
    consentAccepted: true,
    documentHash,
    retentionExpiresAt,
    status: 'pending',
    reviewNotes: '',
    reviewedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 3. Update user's faydaStatus strictly to 'pending' (NEVER 'verified' client-side)
  batch.update(doc(db, 'users', input.seller.uid), {
    faydaStatus: 'pending',
    faydaTransactionRef: transactionRef,
    faydaVerifiedAt: '',
    faydaFailureReason: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();

    // Ensure seller record exists
    const sellerRef = doc(db, 'sellers', input.seller.uid);
    const sellerSnap = await getDoc(sellerRef).catch(() => null);
    if (!sellerSnap || !sellerSnap.exists()) {
      await setDoc(sellerRef, {
        uid: input.seller.uid,
        displayName: clampString(input.seller.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
        telebirrPhone: clampString(input.seller.telebirrPhone || '', SCHEMA_LIMITS.PHONE_MAX),
        region: input.seller.region || 'Addis Ababa',
        city: input.seller.city || 'Addis Ababa',
        faydaStatus: 'pending',
        totalSalesETB: 0,
        completedOrders: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    // Notify Super Admin
    await createNotification({
      recipientId: 'SUPER_ADMIN',
      senderId: input.seller.uid,
      category: 'verification',
      title: 'New Seller Fayda Document Submission',
      message: `${input.seller.displayName} submitted selfie, front/back Fayda ID, and signed Seller Agreement (${transactionRef}).`,
      relatedId: verificationId,
    });

    return { verificationId, agreementId, transactionRef };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `faydaVerifications/${verificationId}`);
  }
}

export function subscribeMyFaydaVerifications(
  sellerId: string,
  onUpdate: (items: FaydaVerificationSubmission[]) => void
): Unsubscribe {
  const q = query(collection(db, 'faydaVerifications'), where('sellerId', '==', sellerId));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs
          .map((d) => d.data() as FaydaVerificationSubmission)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      );
    },
    () => onUpdate([])
  );
}

export function subscribeAllFaydaVerificationsAdmin(
  onUpdate: (items: FaydaVerificationSubmission[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'faydaVerifications'),
    (snap) => {
      onUpdate(
        snap.docs
          .map((d) => d.data() as FaydaVerificationSubmission)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      );
    },
    (error) => {
      console.warn('Admin faydaVerifications listener:', error.message);
      onUpdate([]);
    }
  );
}

export async function getSellerAgreementById(agreementId: string): Promise<SellerAgreementRecord | null> {
  if (!agreementId) return null;
  try {
    const snap = await getDoc(doc(db, 'sellerAgreements', agreementId));
    return snap.exists() ? (snap.data() as SellerAgreementRecord) : null;
  } catch {
    return null;
  }
}

export async function reviewFaydaSubmissionAdmin(
  admin: UserProfile,
  submission: FaydaVerificationSubmission,
  decision: 'approved' | 'rejected',
  reviewNotes: string
): Promise<void> {
  const cleanNotes = clampString(reviewNotes, SCHEMA_LIMITS.REVIEW_NOTES_MAX);
  try {
    await updateDoc(doc(db, 'faydaVerifications', submission.id), {
      status: decision,
      reviewNotes: cleanNotes,
      reviewedBy: admin.uid,
      updatedAt: serverTimestamp(),
    });

    const userStatus: FaydaStatus = decision === 'approved' ? 'verified' : 'failed';
    await updateDoc(doc(db, 'users', submission.sellerId), {
      faydaStatus: userStatus,
      role: decision === 'approved' ? 'SELLER' : 'BUYER',
      faydaVerifiedAt: decision === 'approved' ? new Date().toISOString() : '',
      faydaFailureReason: decision === 'rejected' ? cleanNotes || 'Document submission rejected.' : '',
      updatedAt: serverTimestamp(),
    });

    // Update or create sellers/{uid}
    const sellerRef = doc(db, 'sellers', submission.sellerId);
    const sellerSnap = await getDoc(sellerRef).catch(() => null);
    if (sellerSnap && sellerSnap.exists()) {
      await updateDoc(sellerRef, {
        faydaStatus: userStatus,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    await createNotification({
      recipientId: submission.sellerId,
      senderId: admin.uid,
      category: 'verification',
      title: decision === 'approved' ? 'Seller Verification Approved!' : 'Seller Verification Rejected',
      message:
        decision === 'approved'
          ? 'Your EMA seller document submission was approved. You can now publish products in your Seller Dashboard.'
          : `Your seller document submission was rejected. Reason: ${cleanNotes || 'Please resubmit clear photos.'}`,
      relatedId: submission.id,
    });

    await logAdminAction(
      admin,
      decision === 'approved' ? 'APPROVE_FAYDA_VERIFICATION' : 'REJECT_FAYDA_VERIFICATION',
      'faydaVerifications',
      submission.id,
      `${decision.toUpperCase()} seller ${submission.sellerName} (${submission.transactionRef}). Notes: ${cleanNotes}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `faydaVerifications/${submission.id}`);
  }
}

export async function purgeFaydaDocumentAdmin(
  admin: UserProfile,
  submissionId: string,
  sellerName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'faydaVerifications', submissionId));
    await logAdminAction(
      admin,
      'PURGE_FAYDA_DOCUMENTS',
      'faydaVerifications',
      submissionId,
      `Purged sensitive identity document submission for ${sellerName} per retention policy.`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `faydaVerifications/${submissionId}`);
  }
}

// Legacy direct review helper (kept for compatibility with user table quick actions)
export async function reviewFaydaVerificationAdmin(
  uid: string,
  status: FaydaStatus,
  failureReason = '',
  admin?: UserProfile
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      faydaStatus: status,
      ...(status === 'verified' ? { role: 'SELLER' } : {}),
      faydaVerifiedAt: status === 'verified' ? new Date().toISOString() : '',
      faydaFailureReason:
        status === 'failed' ? clampString(failureReason, SCHEMA_LIMITS.REJECTION_REASON_MAX) : '',
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(
        admin,
        'UPDATE_USER_FAYDA_STATUS',
        'users',
        uid,
        `Set Fayda status to ${status}. ${failureReason}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid} (fayda review)`);
  }
}

export function subscribeNearbyVerifiedSellers(
  onUpdate: (sellers: UserProfile[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users'),
    where('faydaStatus', '==', 'verified'),
    where('isSuspended', '==', false),
    where('locationConsent', '==', true)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => normalizeUserProfile(d.data() as Partial<UserProfile>, d.id))
      );
    },
    () => onUpdate([])
  );
}

export function subscribeOptedInBuyers(
  onUpdate: (buyers: BuyerRecord[]) => void
): Unsubscribe {
  const q = query(collection(db, 'buyers'), where('shareLocation', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as BuyerRecord));
    },
    () => onUpdate([])
  );
}

export async function checkUserIsAdmin(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  if (email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase() && emailVerified) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ============================================================================
// CATEGORIES
// ============================================================================

export function subscribeCategories(
  onUpdate: (categories: Category[]) => void,
  includeInactive = false
): Unsubscribe {
  const colRef = collection(db, 'categories');
  const q = includeInactive ? query(colRef) : query(colRef, where('isActive', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onUpdate(DEFAULT_CATEGORIES as Category[]);
        return;
      }
      const list = snap.docs
        .map((d) => d.data() as Category)
        .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
      onUpdate(list);
    },
    () => {
      onUpdate(DEFAULT_CATEGORIES as Category[]);
    }
  );
}

export async function saveCategoryAdmin(
  cat: {
    id: string;
    nameEn: string;
    nameAm: string;
    icon: string;
    order: number;
    isActive: boolean;
  },
  admin?: UserProfile
): Promise<void> {
  const safeId = cat.id.toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 64);
  const catRef = doc(db, 'categories', safeId);
  try {
    const existing = await getDoc(catRef);
    if (existing.exists()) {
      await updateDoc(catRef, {
        nameEn: clampString(cat.nameEn, 60),
        nameAm: clampString(cat.nameAm, 60),
        icon: clampString(cat.icon, 40) || 'Package',
        order: Math.max(0, Math.min(1000, Number(cat.order) || 1)),
        isActive: Boolean(cat.isActive),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(catRef, {
        id: safeId,
        nameEn: clampString(cat.nameEn, 60),
        nameAm: clampString(cat.nameAm, 60),
        icon: clampString(cat.icon, 40) || 'Package',
        order: Math.max(0, Math.min(1000, Number(cat.order) || 1)),
        isActive: Boolean(cat.isActive),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (admin) {
      await logAdminAction(admin, 'SAVE_CATEGORY', 'categories', safeId, `Saved category ${cat.nameEn}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${safeId}`);
  }
}

export async function deleteCategoryAdmin(categoryId: string, admin?: UserProfile): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
    if (admin) {
      await logAdminAction(admin, 'DELETE_CATEGORY', 'categories', categoryId, `Deleted category ${categoryId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${categoryId}`);
  }
}

// ============================================================================
// LISTINGS (STRICT PRODUCT OWNERSHIP + PENDING_REVIEW + NO ADMIN CONTENT REWRITE)
// ============================================================================

export function subscribeApprovedListings(
  onUpdate: (listings: Listing[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'listings'), where('status', '==', 'approved'));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => normalizeListing(d.data() as Partial<Listing>))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'listings');
    }
  );
}

export function subscribeUserListings(
  uid: string,
  onUpdate: (listings: Listing[]) => void
): Unsubscribe {
  const q = query(collection(db, 'listings'), where('sellerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => normalizeListing(d.data() as Partial<Listing>))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `listings?sellerId=${uid}`);
    }
  );
}

export function subscribeAllListingsAdmin(
  onUpdate: (listings: Listing[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'listings'),
    (snap) => {
      const items = snap.docs
        .map((d) => normalizeListing(d.data() as Partial<Listing>))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'listings (admin)');
    }
  );
}

export interface CreateListingInput {
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  negotiable: boolean;
  categoryId: string;
  region?: string;
  city: string;
  subCity: string;
  approxLat?: number;
  approxLng?: number;
  condition: ListingCondition;
  images: string[];
  showPhone: boolean;
  sellerPhone: string;
  sellerTelebirrPhone?: string;
  isFeatured?: boolean;
  flaggedByAi?: boolean;
}

export async function createListing(
  input: CreateListingInput,
  seller: UserProfile,
  isAdmin: boolean
): Promise<string> {
  if (!isAdmin && seller.faydaStatus !== 'verified') {
    throw new Error('Verify your identity with Fayda before publishing products.');
  }

  const id = generateSafeId('lst');
  const cleanPrice = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(Number(input.price) || 0)));
  const cleanOrig = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(Number(input.originalPrice) || 0)));
  const isSpecialOffer = cleanOrig > cleanPrice;
  const cleanImages = input.images
    .filter((u) => typeof u === 'string' && u.length > 0 && u.length <= SCHEMA_LIMITS.MAX_IMAGE_STRING)
    .slice(0, SCHEMA_LIMITS.MAX_IMAGES);

  const fallbackCoords = getApproximatePublicCoords(input.city, input.subCity);

  // Flagged listings go straight to flagged queue; otherwise seller listings start in PENDING_REVIEW
  const initialStatus: ListingStatus = input.flaggedByAi
    ? 'flagged'
    : isAdmin
      ? 'approved'
      : 'PENDING_REVIEW';

  const payload = {
    id,
    title: clampString(input.title, SCHEMA_LIMITS.TITLE_MAX),
    description: clampString(input.description, SCHEMA_LIMITS.DESC_MAX),
    price: cleanPrice,
    originalPrice: cleanOrig,
    negotiable: Boolean(input.negotiable),
    categoryId: clampString(input.categoryId, 64),
    region: clampString(input.region || fallbackCoords.region, SCHEMA_LIMITS.REGION_MAX),
    city: clampString(input.city, SCHEMA_LIMITS.CITY_MAX),
    subCity: clampString(input.subCity, SCHEMA_LIMITS.SUBCITY_MAX),
    approxLat: typeof input.approxLat === 'number' ? input.approxLat : fallbackCoords.lat,
    approxLng: typeof input.approxLng === 'number' ? input.approxLng : fallbackCoords.lng,
    condition: input.condition,
    images: cleanImages,
    sellerId: seller.uid,
    sellerName: clampString(seller.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Seller',
    sellerPhoto: clampString(seller.photoURL || '', 500),
    sellerVerified: seller.faydaStatus === 'verified' || isAdmin,
    showPhone: Boolean(input.showPhone),
    sellerPhone: input.showPhone ? clampString(input.sellerPhone, SCHEMA_LIMITS.PHONE_MAX) : '',
    sellerTelebirrPhone: clampString(
      input.sellerTelebirrPhone ?? seller.telebirrPhone ?? '',
      SCHEMA_LIMITS.PHONE_MAX
    ),
    status: initialStatus,
    isFeatured: isAdmin ? Boolean(input.isFeatured) : false,
    isSpecialOffer,
    viewsCount: 0,
    reportCount: 0,
    rejectionReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'listings', id), payload);
    if (!isAdmin || input.flaggedByAi) {
      await createNotification({
        recipientId: 'SUPER_ADMIN',
        senderId: seller.uid,
        category: 'moderation',
        title: input.flaggedByAi ? 'AI Flagged Listing Needs Review' : 'New Product Pending Review',
        message: input.flaggedByAi
          ? `${seller.displayName} submitted "${payload.title}" with AI-flagged media/content requiring manual moderation.`
          : `${seller.displayName} submitted "${payload.title}" for review.`,
        relatedId: id,
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `listings/${id}`);
  }
}

export async function updateListingBySeller(
  existingListing: Listing,
  input: CreateListingInput,
  currentUid: string,
  isAdmin: boolean
): Promise<void> {
  // Enforce strict product ownership security on client as well as Firestore rules
  if (existingListing.sellerId !== currentUid) {
    throw new Error('Only the product owner can edit their own listing content.');
  }

  const cleanPrice = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(Number(input.price) || 0)));
  const cleanOrig = Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(Number(input.originalPrice) || 0)));
  const isSpecialOffer = cleanOrig > cleanPrice;
  const cleanImages = input.images
    .filter((u) => typeof u === 'string' && u.length > 0 && u.length <= SCHEMA_LIMITS.MAX_IMAGE_STRING)
    .slice(0, SCHEMA_LIMITS.MAX_IMAGES);

  const fallbackCoords = getApproximatePublicCoords(input.city, input.subCity);

  // Any seller edit to a product sends it back to flagged or PENDING_REVIEW for safety review
  const nextStatus: ListingStatus = input.flaggedByAi
    ? 'flagged'
    : isAdmin
      ? existingListing.status
      : 'PENDING_REVIEW';

  try {
    await updateDoc(doc(db, 'listings', existingListing.id), {
      title: clampString(input.title, SCHEMA_LIMITS.TITLE_MAX),
      description: clampString(input.description, SCHEMA_LIMITS.DESC_MAX),
      price: cleanPrice,
      originalPrice: cleanOrig,
      negotiable: Boolean(input.negotiable),
      categoryId: clampString(input.categoryId, 64),
      region: clampString(input.region || fallbackCoords.region, SCHEMA_LIMITS.REGION_MAX),
      city: clampString(input.city, SCHEMA_LIMITS.CITY_MAX),
      subCity: clampString(input.subCity, SCHEMA_LIMITS.SUBCITY_MAX),
      approxLat: typeof input.approxLat === 'number' ? input.approxLat : fallbackCoords.lat,
      approxLng: typeof input.approxLng === 'number' ? input.approxLng : fallbackCoords.lng,
      condition: input.condition,
      images: cleanImages,
      showPhone: Boolean(input.showPhone),
      sellerPhone: input.showPhone ? clampString(input.sellerPhone, SCHEMA_LIMITS.PHONE_MAX) : '',
      sellerTelebirrPhone: clampString(
        input.sellerTelebirrPhone ?? existingListing.sellerTelebirrPhone ?? '',
        SCHEMA_LIMITS.PHONE_MAX
      ),
      isSpecialOffer,
      status: nextStatus,
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${existingListing.id}`);
  }
}

export async function incrementListingViews(listing: Listing): Promise<void> {
  try {
    await updateDoc(doc(db, 'listings', listing.id), {
      viewsCount: (listing.viewsCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking
  }
}

export async function markListingAsSold(listingId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'listings', listingId), {
      status: 'sold',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listingId}`);
  }
}

export async function deleteListingById(listingId: string, admin?: UserProfile): Promise<void> {
  try {
    await deleteDoc(doc(db, 'listings', listingId));
    if (admin) {
      await logAdminAction(admin, 'DELETE_LISTING', 'listings', listingId, `Deleted listing ${listingId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `listings/${listingId}`);
  }
}

// Super Admin moderation ONLY (status, isFeatured, rejectionReason) — NEVER alters seller title/description/images!
export async function moderateListingAdmin(
  listing: Listing,
  updates: {
    status?: ListingStatus;
    isFeatured?: boolean;
    rejectionReason?: string;
  },
  admin?: UserProfile
): Promise<void> {
  try {
    await updateDoc(doc(db, 'listings', listing.id), {
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.isFeatured !== undefined ? { isFeatured: Boolean(updates.isFeatured) } : {}),
      ...(updates.rejectionReason !== undefined
        ? { rejectionReason: clampString(updates.rejectionReason, SCHEMA_LIMITS.REJECTION_REASON_MAX) }
        : {}),
      updatedAt: serverTimestamp(),
    });

    if (admin) {
      await logAdminAction(
        admin,
        `MODERATE_LISTING_${(updates.status || 'FEATURE').toUpperCase()}`,
        'listings',
        listing.id,
        `Listing "${listing.title}" updated: status=${updates.status ?? listing.status}, featured=${updates.isFeatured ?? listing.isFeatured}. ${updates.rejectionReason || ''}`
      );

      if (updates.status && listing.sellerId !== admin.uid) {
        await createNotification({
          recipientId: listing.sellerId,
          senderId: admin.uid,
          category: 'moderation',
          title: `Product Status: ${updates.status.replace('_', ' ')}`,
          message: `Your listing "${listing.title}" is now ${updates.status}.${updates.rejectionReason ? ` Note: ${updates.rejectionReason}` : ''}`,
          relatedId: listing.id,
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `listings/${listing.id}`);
  }
}

// ============================================================================
// ORDERS (BUYER ORDERS & SELLER FULFILLMENT)
// ============================================================================

export async function createOrder(input: {
  listing: Listing;
  buyer: UserProfile;
  buyerPhone: string;
  quantity: number;
  deliveryCity: string;
  buyerNote: string;
}): Promise<Order> {
  const id = generateSafeId('ord');
  const qty = Math.max(1, Math.min(1000, Math.round(Number(input.quantity) || 1)));
  const totalETB = Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.listing.price * qty));

  const payload = {
    id,
    listingId: input.listing.id,
    listingTitle: clampString(input.listing.title, SCHEMA_LIMITS.TITLE_MAX),
    listingImage: clampString(input.listing.images[0] || '', SCHEMA_LIMITS.MAX_IMAGE_STRING),
    buyerId: input.buyer.uid,
    buyerName: clampString(input.buyer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    buyerPhone: clampString(input.buyerPhone, SCHEMA_LIMITS.PHONE_MAX),
    sellerId: input.listing.sellerId,
    sellerName: clampString(input.listing.sellerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    sellerTelebirrPhone: clampString(input.listing.sellerTelebirrPhone || '', SCHEMA_LIMITS.PHONE_MAX),
    quantity: qty,
    totalETB,
    deliveryCity: clampString(input.deliveryCity || input.buyer.city || 'Addis Ababa', 80),
    buyerNote: clampString(input.buyerNote, 400),
    status: 'pending' as const,
    paymentId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', id), payload);
    await createNotification({
      recipientId: input.listing.sellerId,
      senderId: input.buyer.uid,
      category: 'order',
      title: 'New Customer Order Received',
      message: `${input.buyer.displayName} ordered "${payload.listingTitle}" (Qty ${qty}, ETB ${totalETB.toLocaleString()}).`,
      relatedId: id,
    });
    const created = await getDoc(doc(db, 'orders', id));
    return created.data() as Order;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${id}`);
  }
}

export function subscribeUserOrders(
  uid: string,
  onUpdate: (orders: Order[]) => void
): Unsubscribe {
  let asBuyer: Order[] = [];
  let asSeller: Order[] = [];

  const emit = () => {
    const map = new Map<string, Order>();
    for (const o of [...asBuyer, ...asSeller]) {
      map.set(o.id, o);
    }
    onUpdate(Array.from(map.values()).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
  };

  const unsubBuyer = onSnapshot(
    query(collection(db, 'orders'), where('buyerId', '==', uid)),
    (snap) => {
      asBuyer = snap.docs.map((d) => d.data() as Order);
      emit();
    },
    () => {}
  );

  const unsubSeller = onSnapshot(
    query(collection(db, 'orders'), where('sellerId', '==', uid)),
    (snap) => {
      asSeller = snap.docs.map((d) => d.data() as Order);
      emit();
    },
    () => {}
  );

  return () => {
    unsubBuyer();
    unsubSeller();
  };
}

export function subscribeAllOrdersAdmin(onUpdate: (orders: Order[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'orders'),
    (snap) => {
      onUpdate(
        snap.docs
          .map((d) => d.data() as Order)
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      );
    },
    () => onUpdate([])
  );
}

export async function updateOrderStatus(
  order: Order,
  status: OrderStatus,
  actor: UserProfile,
  isAdmin = false
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', order.id), {
      status,
      updatedAt: serverTimestamp(),
    });

    const recipientId = actor.uid === order.buyerId ? order.sellerId : order.buyerId;
    await createNotification({
      recipientId,
      senderId: actor.uid,
      category: 'order',
      title: `Order Updated: ${status.toUpperCase()}`,
      message: `Order for "${order.listingTitle}" is now ${status}.`,
      relatedId: order.id,
    });

    if (isAdmin) {
      await logAdminAction(
        actor,
        'UPDATE_ORDER_STATUS',
        'orders',
        order.id,
        `Changed order ${order.id} status to ${status}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

// ============================================================================
// FAVORITES
// ============================================================================

export function subscribeUserFavorites(
  uid: string,
  onUpdate: (listingIds: string[]) => void
): Unsubscribe {
  const q = query(collection(db, 'favorites'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => (d.data() as Favorite).listingId));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `favorites?userId=${uid}`);
    }
  );
}

export async function toggleFavoriteListing(
  uid: string,
  listingId: string,
  isCurrentlySaved: boolean
): Promise<void> {
  const favId = `${uid}_${listingId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX);
  const favRef = doc(db, 'favorites', favId);
  try {
    if (isCurrentlySaved) {
      await deleteDoc(favRef);
    } else {
      await setDoc(favRef, {
        userId: uid,
        listingId,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `favorites/${favId}`);
  }
}

// ============================================================================
// REAL-TIME CHAT SYSTEM
// ============================================================================

export function subscribeUserChats(
  uid: string,
  onUpdate: (chats: ChatThread[]) => void
): Unsubscribe {
  let buyerChats: ChatThread[] = [];
  let sellerChats: ChatThread[] = [];

  const emitMerged = () => {
    const map = new Map<string, ChatThread>();
    for (const c of [...buyerChats, ...sellerChats]) {
      map.set(c.id, { ...c, sellerPhone: c.sellerPhone || '' });
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)
    );
    onUpdate(merged);
  };

  const unsubBuyer = onSnapshot(
    query(collection(db, 'chats'), where('buyerId', '==', uid)),
    (snap) => {
      buyerChats = snap.docs.map((d) => d.data() as ChatThread);
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `chats?buyerId=${uid}`)
  );

  const unsubSeller = onSnapshot(
    query(collection(db, 'chats'), where('sellerId', '==', uid)),
    (snap) => {
      sellerChats = snap.docs.map((d) => d.data() as ChatThread);
      emitMerged();
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `chats?sellerId=${uid}`)
  );

  return () => {
    unsubBuyer();
    unsubSeller();
  };
}

export async function getOrCreateChatThread(
  listing: Listing,
  buyer: UserProfile
): Promise<ChatThread> {
  const rawId = `${listing.id}_${buyer.uid}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX);
  const chatRef = doc(db, 'chats', rawId);

  try {
    const existing = await getDoc(chatRef);
    if (existing.exists()) {
      const data = existing.data() as ChatThread;
      return { ...data, sellerPhone: data.sellerPhone || '' };
    }

    const payload = {
      id: rawId,
      listingId: listing.id,
      listingTitle: clampString(listing.title, SCHEMA_LIMITS.TITLE_MAX),
      listingImage: clampString(listing.images[0] || '', SCHEMA_LIMITS.MAX_IMAGE_STRING),
      listingPrice: listing.price,
      buyerId: buyer.uid,
      buyerName: clampString(buyer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Buyer',
      sellerId: listing.sellerId,
      sellerName: clampString(listing.sellerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Seller',
      sellerPhone: listing.showPhone ? clampString(listing.sellerPhone || '', SCHEMA_LIMITS.PHONE_MAX) : '',
      lastMessage: '',
      lastSenderId: '',
      unreadByBuyer: 0,
      unreadBySeller: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(chatRef, payload);
    const created = await getDoc(chatRef);
    return created.data() as ChatThread;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${rawId}`);
  }
}

export function subscribeChatMessages(
  chat: ChatThread,
  currentUid: string,
  onUpdate: (messages: ChatMessage[]) => void
): Unsubscribe {
  const field = chat.buyerId === currentUid ? 'buyerId' : 'sellerId';
  const q = query(collection(db, 'chats', chat.id, 'messages'), where(field, '==', currentUid));

  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs
        .map((d) => {
          const data = d.data() as ChatMessage;
          return { ...data, imageUrl: data.imageUrl || '' };
        })
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      onUpdate(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `chats/${chat.id}/messages`);
    }
  );
}

export async function sendChatMessage(
  chat: ChatThread,
  sender: UserProfile,
  text: string,
  imageUrl = ''
): Promise<void> {
  const cleanText = clampString(text, SCHEMA_LIMITS.MESSAGE_MAX);
  const cleanImg = clampString(imageUrl, SCHEMA_LIMITS.MAX_IMAGE_STRING);
  if (!cleanText && !cleanImg) return;

  const msgId = generateSafeId('msg');
  const msgRef = doc(db, 'chats', chat.id, 'messages', msgId);
  const chatRef = doc(db, 'chats', chat.id);

  const isBuyerSender = sender.uid === chat.buyerId;
  const preview = cleanText || '[Photo]';

  const batch = writeBatch(db);
  batch.set(msgRef, {
    id: msgId,
    senderId: sender.uid,
    senderName: clampString(sender.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA User',
    buyerId: chat.buyerId,
    sellerId: chat.sellerId,
    text: cleanText,
    imageUrl: cleanImg,
    createdAt: serverTimestamp(),
  });

  batch.update(chatRef, {
    lastMessage: preview.slice(0, 500),
    lastSenderId: sender.uid,
    unreadByBuyer: isBuyerSender ? 0 : Math.min(10000, (chat.unreadByBuyer || 0) + 1),
    unreadBySeller: isBuyerSender ? Math.min(10000, (chat.unreadBySeller || 0) + 1) : 0,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chat.id}/messages/${msgId}`);
  }
}

export async function markChatAsRead(chat: ChatThread, uid: string): Promise<void> {
  const isBuyer = chat.buyerId === uid;
  const unreadCount = isBuyer ? chat.unreadByBuyer : chat.unreadBySeller;
  if (!unreadCount) return;

  try {
    await updateDoc(doc(db, 'chats', chat.id), {
      ...(isBuyer ? { unreadByBuyer: 0 } : { unreadBySeller: 0 }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

export function subscribeBlockedUsers(
  uid: string,
  onUpdate: (blocked: BlockedUser[]) => void
): Unsubscribe {
  const q = query(collection(db, 'blockedUsers'), where('blockerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => d.data() as BlockedUser));
    },
    () => onUpdate([])
  );
}

export async function blockUser(
  blockerId: string,
  blockedUserId: string,
  blockedUserName: string
): Promise<void> {
  const blockId = `${blockerId}_${blockedUserId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX);
  try {
    await setDoc(doc(db, 'blockedUsers', blockId), {
      id: blockId,
      blockerId,
      blockedUserId,
      blockedUserName: clampString(blockedUserName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `blockedUsers/${blockId}`);
  }
}

export async function unblockUser(blockerId: string, blockedUserId: string): Promise<void> {
  const blockId = `${blockerId}_${blockedUserId}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, SCHEMA_LIMITS.ID_MAX);
  try {
    await deleteDoc(doc(db, 'blockedUsers', blockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blockedUsers/${blockId}`);
  }
}

// ============================================================================
// TELEBIRR PHONE-NUMBER PAYMENT FLOW (NO MERCHANT ACCOUNT REQUIRED)
// ============================================================================

export async function submitTelebirrPhonePayment(input: {
  listing: Listing;
  buyer: UserProfile;
  sellerTelebirrPhone: string;
  buyerReference: string;
  provider?: PaymentProvider;
  orderId?: string;
  amountETB?: number;
}): Promise<PaymentRecord> {
  const id = generateSafeId('pay');
  const provider: PaymentProvider = input.provider || 'telebirr';
  const cleanRef = clampString(input.buyerReference, 128);
  const autoRef = `${provider === 'telebirr' ? 'TBR' : 'CBE'}-${Date.now().toString(36).toUpperCase()}`;
  const hasBuyerRef = cleanRef.length >= 4;

  const payload = {
    id,
    orderId: clampString(input.orderId || '', 128),
    listingId: input.listing.id,
    listingTitle: clampString(input.listing.title, SCHEMA_LIMITS.TITLE_MAX),
    buyerId: input.buyer.uid,
    buyerName: clampString(input.buyer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Buyer',
    sellerId: input.listing.sellerId,
    sellerName: clampString(input.listing.sellerName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Seller',
    sellerTelebirrPhone: clampString(input.sellerTelebirrPhone, SCHEMA_LIMITS.PHONE_MAX),
    amountETB: Math.max(1, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(input.amountETB ?? input.listing.price))),
    provider,
    // Strictly awaiting_confirmation or pending — NEVER auto-confirmed!
    status: hasBuyerRef ? ('awaiting_confirmation' as const) : ('pending' as const),
    referenceCode: hasBuyerRef ? cleanRef : autoRef,
    buyerReference: cleanRef,
    providerNotice: hasBuyerRef
      ? `Buyer submitted transfer reference (${cleanRef}). Awaiting explicit confirmation from Seller or Super Admin.`
      : 'Payment initiated. Complete transfer externally via Telebirr and submit your reference number.',
    confirmedBy: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'payments', id), payload);

    // Link payment to order if provided
    if (input.orderId) {
      await updateDoc(doc(db, 'orders', input.orderId), {
        paymentId: id,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    await createNotification({
      recipientId: input.listing.sellerId,
      senderId: input.buyer.uid,
      category: 'payment',
      title: 'Telebirr Payment Reference Submitted',
      message: `${input.buyer.displayName} submitted Telebirr ref "${payload.referenceCode}" for "${payload.listingTitle}" (ETB ${payload.amountETB.toLocaleString()}). Verify receipt in your Telebirr app before confirming.`,
      relatedId: id,
    });

    const created = await getDoc(doc(db, 'payments', id));
    return created.data() as PaymentRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payments/${id}`);
  }
}

export async function confirmOrRejectPayment(
  payment: PaymentRecord,
  decision: 'confirmed' | 'rejected',
  actor: UserProfile,
  isAdmin: boolean,
  note = ''
): Promise<void> {
  const notice =
    decision === 'confirmed'
      ? `Confirmed by ${isAdmin ? 'Super Admin' : 'Seller'} (${actor.displayName}). ${note}`.trim()
      : `Rejected by ${isAdmin ? 'Super Admin' : 'Seller'} (${actor.displayName}). ${note || 'Transfer reference not matched.'}`.trim();

  try {
    await updateDoc(doc(db, 'payments', payment.id), {
      status: decision,
      providerNotice: clampString(notice, SCHEMA_LIMITS.PROVIDER_NOTICE_MAX),
      confirmedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      recipientId: payment.buyerId,
      senderId: actor.uid,
      category: 'payment',
      title: decision === 'confirmed' ? 'Payment Confirmed' : 'Payment Rejected',
      message:
        decision === 'confirmed'
          ? `Your payment (${payment.referenceCode}) for "${payment.listingTitle}" has been confirmed.`
          : `Your payment (${payment.referenceCode}) for "${payment.listingTitle}" was rejected. ${note}`,
      relatedId: payment.id,
    });

    if (isAdmin) {
      await logAdminAction(
        actor,
        decision === 'confirmed' ? 'CONFIRM_PAYMENT' : 'REJECT_PAYMENT',
        'payments',
        payment.id,
        `${decision.toUpperCase()} payment ${payment.referenceCode} (${payment.amountETB} ETB). ${note}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${payment.id}`);
  }
}

export async function cancelPaymentIntent(paymentId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${paymentId}`);
  }
}

export function subscribeUserPayments(
  uid: string,
  onUpdate: (payments: PaymentRecord[]) => void
): Unsubscribe {
  let asBuyer: PaymentRecord[] = [];
  let asSeller: PaymentRecord[] = [];

  const emitMerged = () => {
    const map = new Map<string, PaymentRecord>();
    for (const p of [...asBuyer, ...asSeller]) {
      map.set(p.id, p);
    }
    onUpdate(Array.from(map.values()).sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)));
  };

  const unsubBuyer = onSnapshot(
    query(collection(db, 'payments'), where('buyerId', '==', uid)),
    (snap) => {
      asBuyer = snap.docs.map((d) => d.data() as PaymentRecord);
      emitMerged();
    },
    () => {}
  );

  const unsubSeller = onSnapshot(
    query(collection(db, 'payments'), where('sellerId', '==', uid)),
    (snap) => {
      asSeller = snap.docs.map((d) => d.data() as PaymentRecord);
      emitMerged();
    },
    () => {}
  );

  return () => {
    unsubBuyer();
    unsubSeller();
  };
}

export function subscribeAllPaymentsAdmin(
  onUpdate: (payments: PaymentRecord[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'payments'),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PaymentRecord)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'payments (admin)')
  );
}

export async function updatePaymentStatusAdmin(
  paymentId: string,
  status: PaymentStatus,
  providerNotice: string,
  admin?: UserProfile
): Promise<void> {
  try {
    await updateDoc(doc(db, 'payments', paymentId), {
      status,
      providerNotice: clampString(providerNotice, SCHEMA_LIMITS.PROVIDER_NOTICE_MAX),
      ...(admin ? { confirmedBy: admin.uid } : {}),
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(admin, 'UPDATE_PAYMENT_STATUS', 'payments', paymentId, `Status=${status}. ${providerNotice}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${paymentId}`);
  }
}

export async function getSellerTelebirrPhoneByUid(sellerUid: string): Promise<string> {
  try {
    const sellerSnap = await getDoc(doc(db, 'sellers', sellerUid));
    if (sellerSnap.exists() && sellerSnap.data()?.telebirrPhone) {
      return String(sellerSnap.data().telebirrPhone);
    }
    const userSnap = await getDoc(doc(db, 'users', sellerUid));
    if (userSnap.exists() && userSnap.data()?.telebirrPhone) {
      return String(userSnap.data().telebirrPhone);
    }
    return '';
  } catch {
    return '';
  }
}

// ============================================================================
// SAFETY REPORTS & ADMIN USER OPERATIONS
// ============================================================================

export async function submitListingReport(
  listing: Listing,
  reporter: UserProfile,
  reason: ReportReason,
  details: string
): Promise<void> {
  const id = generateSafeId('rep');
  const cleanDetails = clampString(details, SCHEMA_LIMITS.REPORT_DETAILS_MAX);
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      targetType: 'listing',
      listingId: listing.id,
      listingTitle: clampString(listing.title, SCHEMA_LIMITS.TITLE_MAX),
      reportedUserId: listing.sellerId,
      reporterId: reporter.uid,
      reporterName: clampString(reporter.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Member',
      reason,
      details: cleanDetails.length >= SCHEMA_LIMITS.REPORT_DETAILS_MIN ? cleanDetails : `${reason} report`,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export async function submitAccountReport(
  reportedUserId: string,
  reportedUserName: string,
  reporter: UserProfile,
  reason: ReportReason,
  details: string
): Promise<void> {
  const id = generateSafeId('rep');
  const cleanDetails = clampString(details, SCHEMA_LIMITS.REPORT_DETAILS_MAX);
  try {
    await setDoc(doc(db, 'reports', id), {
      id,
      targetType: 'account',
      listingId: '',
      listingTitle: clampString(`Account: ${reportedUserName}`, SCHEMA_LIMITS.TITLE_MAX),
      reportedUserId,
      reporterId: reporter.uid,
      reporterName: clampString(reporter.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Member',
      reason,
      details: cleanDetails.length >= SCHEMA_LIMITS.REPORT_DETAILS_MIN ? cleanDetails : `${reason} account report`,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${id}`);
  }
}

export function subscribeAllReportsAdmin(
  onUpdate: (reports: ListingReport[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'reports'),
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data() as ListingReport;
          return {
            ...data,
            targetType: data.targetType || ('listing' as const),
            reportedUserId: data.reportedUserId || '',
          };
        })
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'reports (admin)')
  );
}

export function subscribeAllUsersAdmin(
  onUpdate: (users: UserProfile[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const items = snap.docs
        .map((d) => normalizeUserProfile(d.data() as Partial<UserProfile>, d.id))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'users (admin)')
  );
}

export async function resolveReportAndRemoveListing(
  reportId: string,
  listingId: string,
  admin?: UserProfile
): Promise<void> {
  try {
    if (listingId) {
      const listingRef = doc(db, 'listings', listingId);
      const listingSnap = await getDoc(listingRef);
      if (listingSnap.exists()) {
        await updateDoc(listingRef, {
          status: 'removed',
          rejectionReason: 'Removed after verified safety report.',
          updatedAt: serverTimestamp(),
        });
      }
    }
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(admin, 'RESOLVE_REPORT_REMOVE_LISTING', 'reports', reportId, `Removed listing ${listingId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function resolveReportAndSuspendUser(
  reportId: string,
  reportedUserId: string,
  admin?: UserProfile
): Promise<void> {
  try {
    if (reportedUserId) {
      await updateDoc(doc(db, 'users', reportedUserId), {
        isSuspended: true,
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(admin, 'RESOLVE_REPORT_SUSPEND_USER', 'reports', reportId, `Suspended user ${reportedUserId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function dismissReportAdmin(reportId: string, admin?: UserProfile): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status: 'dismissed',
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(admin, 'DISMISS_REPORT', 'reports', reportId, `Dismissed report ${reportId}`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function toggleUserSuspensionAdmin(
  uid: string,
  suspend: boolean,
  admin?: UserProfile
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      isSuspended: suspend,
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(
        admin,
        suspend ? 'SUSPEND_USER' : 'REACTIVATE_USER',
        'users',
        uid,
        `${suspend ? 'Suspended' : 'Reactivated'} account ${uid}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function toggleUserAdminRole(
  targetUid: string,
  makeAdmin: boolean,
  grantedByUid: string,
  admin?: UserProfile
): Promise<void> {
  try {
    const adminRef = doc(db, 'admins', targetUid);
    if (makeAdmin) {
      await setDoc(adminRef, {
        uid: targetUid,
        grantedBy: grantedByUid,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(adminRef);
    }
    await updateDoc(doc(db, 'users', targetUid), {
      role: makeAdmin ? 'SUPER_ADMIN' : 'BUYER',
      updatedAt: serverTimestamp(),
    });
    if (admin) {
      await logAdminAction(
        admin,
        makeAdmin ? 'GRANT_SUPER_ADMIN' : 'REVOKE_SUPER_ADMIN',
        'users',
        targetUid,
        `${makeAdmin ? 'Granted' : 'Revoked'} Super Admin role for ${targetUid}`
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
  }
}

// ============================================================================
// ADMIN CATALOG & ADVERTISEMENT SEEDER
// ============================================================================

export async function seedInitialCatalogAdmin(adminProfile: UserProfile): Promise<{
  categoriesSeeded: number;
  listingsSeeded: number;
  adsSeeded: number;
}> {
  let categoriesSeeded = 0;
  let listingsSeeded = 0;

  try {
    const existingCatsSnap = await getDocs(collection(db, 'categories'));
    const existingIds = new Set(existingCatsSnap.docs.map((d) => d.id));

    for (const cat of DEFAULT_CATEGORIES) {
      if (!existingIds.has(cat.id)) {
        await setDoc(doc(db, 'categories', cat.id), {
          ...cat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        categoriesSeeded++;
      } else {
        await updateDoc(doc(db, 'categories', cat.id), {
          nameEn: cat.nameEn,
          nameAm: cat.nameAm,
          icon: cat.icon,
          order: cat.order,
          isActive: true,
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (existingIds.has('jobs-services')) {
      await updateDoc(doc(db, 'categories', 'jobs-services'), {
        isActive: false,
        updatedAt: serverTimestamp(),
      });
    }

    for (const tpl of SEED_LISTINGS) {
      const refDoc = doc(db, 'listings', tpl.id);
      const snap = await getDoc(refDoc);
      if (!snap.exists()) {
        await setDoc(refDoc, {
          id: tpl.id,
          title: tpl.title,
          description: tpl.description,
          price: tpl.price,
          originalPrice: tpl.originalPrice,
          negotiable: tpl.negotiable,
          categoryId: tpl.categoryId,
          region: tpl.region,
          city: tpl.city,
          subCity: tpl.subCity,
          approxLat: tpl.approxLat,
          approxLng: tpl.approxLng,
          condition: tpl.condition,
          images: tpl.images,
          sellerId: adminProfile.uid,
          sellerName: adminProfile.displayName || 'EMA Official',
          sellerPhoto: adminProfile.photoURL || '',
          sellerVerified: true,
          showPhone: tpl.showPhone,
          sellerPhone: tpl.showPhone ? tpl.sellerPhone : '',
          sellerTelebirrPhone: tpl.sellerPhone || '',
          status: 'approved',
          isFeatured: tpl.isFeatured,
          isSpecialOffer: tpl.isSpecialOffer,
          viewsCount: 0,
          reportCount: 0,
          rejectionReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        listingsSeeded++;
      }
    }

    const adsSeeded = await seedDefaultAdvertisementsAdmin(adminProfile);
    return { categoriesSeeded, listingsSeeded, adsSeeded };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedInitialCatalogAdmin');
  }
}

// ============================================================================
// AI IMAGE MODERATION RESULTS & SUPER ADMIN OVERRIDE QUEUE
// ============================================================================

export async function createModerationResult(input: {
  listingId?: string;
  listingTitle?: string;
  seller: UserProfile;
  imageUrl: string;
  outcome: ModerationOutcome;
  confidence: number;
  detectedCategory: string;
  reason: string;
  modelUsed: string;
  processingStatus?: 'completed' | 'failed';
}): Promise<string> {
  const id = generateSafeId('mod');
  const clampedConfidence = Math.max(0, Math.min(1, Number(input.confidence) || 0));
  const payload = {
    id,
    listingId: clampString(input.listingId || '', 128),
    listingTitle: clampString(input.listingTitle || 'Pending Upload', SCHEMA_LIMITS.TITLE_MAX),
    sellerId: input.seller.uid,
    sellerName: clampString(input.seller.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'EMA Seller',
    imageUrl: clampString(input.imageUrl, SCHEMA_LIMITS.MAX_IMAGE_STRING),
    outcome: input.outcome,
    finalOutcome: input.outcome as ModerationFinalOutcome,
    confidence: Number(clampedConfidence.toFixed(3)),
    detectedCategory: clampString(input.detectedCategory || 'uncertain', 60),
    reason: clampString(input.reason, SCHEMA_LIMITS.REJECTION_REASON_MAX),
    modelUsed: clampString(input.modelUsed || 'gemini-4-hydrogen', 80),
    processingStatus: input.processingStatus || 'completed',
    reviewedBy: '',
    overrideReason: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'moderationResults', id), payload);
    if (input.outcome === 'FLAGGED') {
      await createNotification({
        recipientId: 'SUPER_ADMIN',
        senderId: input.seller.uid,
        category: 'moderation',
        title: 'AI Flagged Product Image for Review',
        message: `${input.seller.displayName} uploaded an image flagged by AI (${Math.round(clampedConfidence * 100)}% confidence): ${payload.reason}`,
        relatedId: id,
      });
    }
    return id;
  } catch (error) {
    console.warn('Moderation result save warning:', error);
    return id;
  }
}

export function subscribeAllModerationResultsAdmin(
  onUpdate: (items: ModerationResult[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'moderationResults'),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ModerationResult)
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onUpdate(items);
    },
    (error) => {
      console.warn('Admin moderationResults listener:', error.message);
      onUpdate([]);
    }
  );
}

export async function overrideModerationResultAdmin(
  admin: UserProfile,
  item: ModerationResult,
  nextFinalOutcome: 'APPROVED' | 'REJECTED' | 'RESTORED',
  overrideReason: string
): Promise<void> {
  const cleanReason = clampString(overrideReason, SCHEMA_LIMITS.REVIEW_NOTES_MAX);
  try {
    await updateDoc(doc(db, 'moderationResults', item.id), {
      finalOutcome: nextFinalOutcome,
      reviewedBy: admin.uid,
      overrideReason: cleanReason,
      updatedAt: serverTimestamp(),
    });

    // If tied to an existing flagged listing, update listing status cleanly
    if (item.listingId) {
      const listingRef = doc(db, 'listings', item.listingId);
      const snap = await getDoc(listingRef).catch(() => null);
      if (snap && snap.exists()) {
        if (nextFinalOutcome === 'REJECTED') {
          await updateDoc(listingRef, {
            status: 'rejected',
            rejectionReason: cleanReason || item.reason || 'Image rejected by moderation review.',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        } else if (
          (nextFinalOutcome === 'APPROVED' || nextFinalOutcome === 'RESTORED') &&
          (snap.data()?.status === 'flagged' || snap.data()?.status === 'FLAGGED')
        ) {
          await updateDoc(listingRef, {
            status: 'PENDING_REVIEW',
            rejectionReason: '',
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }
    }

    await createNotification({
      recipientId: item.sellerId,
      senderId: admin.uid,
      category: 'moderation',
      title:
        nextFinalOutcome === 'REJECTED'
          ? 'Product Image Rejected by Moderator'
          : nextFinalOutcome === 'RESTORED'
            ? 'Rejected Image Restored by Admin'
            : 'Flagged Product Image Approved',
      message:
        nextFinalOutcome === 'REJECTED'
          ? `An administrator confirmed image rejection for "${item.listingTitle}". Reason: ${cleanReason || item.reason}`
          : nextFinalOutcome === 'RESTORED'
            ? `An administrator overrode the AI rejection and restored your image for "${item.listingTitle}".`
            : `Your flagged image for "${item.listingTitle}" was approved by an administrator.`,
      relatedId: item.listingId || item.id,
    });

    await logAdminAction(
      admin,
      `MODERATION_${nextFinalOutcome}`,
      'moderationResults',
      item.id,
      `AI outcome ${item.outcome} -> Admin set ${nextFinalOutcome} for ${item.sellerName} (${item.listingTitle}). Reason: ${cleanReason || 'Reviewed by Super Admin'}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `moderationResults/${item.id}`);
  }
}


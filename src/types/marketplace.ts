import { Timestamp } from 'firebase/firestore';

// Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  DISPLAY_NAME_MAX: 80,
  NAME_PART_MAX: 60,
  REGION_MAX: 60,
  CITY_MAX: 60,
  SUBCITY_MAX: 80,
  BIO_MAX: 300,
  PHONE_MAX: 25,
  EMAIL_MAX: 120,
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESC_MIN: 10,
  DESC_MAX: 2000,
  PRICE_MAX: 500_000_000,
  MAX_IMAGES: 5,
  MAX_IMAGE_STRING: 300_000,
  MAX_VERIFICATION_IMAGE_STRING: 450_000,
  MAX_SIGNATURE_IMAGE_STRING: 250_000,
  MESSAGE_MAX: 1000,
  REPORT_DETAILS_MIN: 5,
  REPORT_DETAILS_MAX: 1000,
  REJECTION_REASON_MAX: 300,
  REVIEW_NOTES_MAX: 400,
  FAYDA_REF_MAX: 128,
  PROVIDER_NOTICE_MAX: 300,
} as const;

export type Language = 'en' | 'am';

export type UserRole = 'SUPER_ADMIN' | 'SELLER' | 'BUYER';
export type StoredUserRole = UserRole | 'user' | 'admin';

export type FaydaStatus = 'not_verified' | 'pending' | 'verified' | 'failed';
export type ListingCondition = 'new' | 'used' | 'refurbished' | 'service';
export type ListingStatus =
  | 'PENDING_REVIEW'
  | 'pending'
  | 'flagged'
  | 'FLAGGED'
  | 'approved'
  | 'rejected'
  | 'hidden'
  | 'corrections_requested'
  | 'sold'
  | 'removed';

export type ModerationOutcome = 'APPROVED' | 'REJECTED' | 'FLAGGED';
export type ModerationFinalOutcome = 'APPROVED' | 'REJECTED' | 'FLAGGED' | 'RESTORED';

export interface ModerationResult {
  id: string;
  listingId: string;
  listingTitle: string;
  sellerId: string;
  sellerName: string;
  imageUrl: string;
  outcome: ModerationOutcome;
  finalOutcome: ModerationFinalOutcome;
  confidence: number;
  detectedCategory: string;
  reason: string;
  modelUsed: string;
  processingStatus: 'completed' | 'failed';
  reviewedBy: string;
  overrideReason: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AdminSection =
  | 'overview'
  | 'users'
  | 'sellers'
  | 'buyers'
  | 'products'
  | 'ai-moderation'
  | 'categories'
  | 'ads'
  | 'fayda'
  | 'payments'
  | 'orders'
  | 'reports'
  | 'notifications'
  | 'homepage'
  | 'settings'
  | 'branding'
  | 'theme'
  | 'locations'
  | 'moderation'
  | 'security';

export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'delivered' | 'cancelled';
export type ReportTargetType = 'listing' | 'account';
export type ReportReason = 'scam' | 'prohibited' | 'counterfeit' | 'misleading' | 'harassment' | 'other';
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type PaymentProvider = 'telebirr' | 'cbe_birr';
export type PaymentStatus =
  | 'pending'
  | 'awaiting_confirmation'
  | 'confirmed'
  | 'rejected'
  | 'awaiting_provider'
  | 'failed'
  | 'cancelled';

export type ThemePreset = 'emerald' | 'forest' | 'teal' | 'slate' | 'gold';
export type NotificationCategory = 'verification' | 'order' | 'payment' | 'moderation' | 'system';

export function normalizeRole(role?: string | null, faydaStatus?: FaydaStatus, isAdminFlag?: boolean): UserRole {
  if (isAdminFlag || role === 'SUPER_ADMIN' || role === 'admin') return 'SUPER_ADMIN';
  if (role === 'SELLER' || faydaStatus === 'verified') return 'SELLER';
  return 'BUYER';
}

export function isListingPendingStatus(status: ListingStatus): boolean {
  return status === 'PENDING_REVIEW' || status === 'pending' || status === 'flagged' || status === 'FLAGGED';
}

export interface UserProfile {
  uid: string;
  displayName: string;
  firstName?: string;
  fatherName?: string;
  photoURL: string;
  region: string;
  city: string;
  approxLat: number;
  approxLng: number;
  locationConsent: boolean;
  shareBuyerLocation?: boolean;
  bio: string;
  showPhone: boolean;
  telebirrPhone?: string;
  phoneVerified?: boolean;
  role: StoredUserRole;
  isSuspended: boolean;
  faydaStatus: FaydaStatus;
  faydaTransactionRef: string;
  faydaVerifiedAt: string;
  faydaFailureReason: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  phone: string;
  updatedAt?: Timestamp | null;
}

export interface SellerRecord {
  uid: string;
  displayName: string;
  telebirrPhone: string;
  region: string;
  city: string;
  faydaStatus: FaydaStatus;
  totalSalesETB: number;
  completedOrders: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BuyerRecord {
  uid: string;
  firstName: string;
  fatherName: string;
  displayName: string;
  city: string;
  region: string;
  approxLat: number;
  approxLng: number;
  shareLocation: boolean;
  phoneVerified: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Category {
  id: string;
  nameEn: string;
  nameAm: string;
  icon: string;
  order: number;
  isActive: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  negotiable: boolean;
  categoryId: string;
  region: string;
  city: string;
  subCity: string;
  approxLat: number;
  approxLng: number;
  condition: ListingCondition;
  images: string[];
  sellerId: string;
  sellerName: string;
  sellerPhoto: string;
  sellerVerified: boolean;
  showPhone: boolean;
  sellerPhone: string;
  sellerTelebirrPhone?: string;
  status: ListingStatus;
  isFeatured: boolean;
  isSpecialOffer: boolean;
  viewsCount: number;
  reportCount: number;
  rejectionReason: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Order {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  buyerId: string;
  buyerName: string;
  buyerPhone: string;
  sellerId: string;
  sellerName: string;
  sellerTelebirrPhone: string;
  quantity: number;
  totalETB: number;
  deliveryCity: string;
  buyerNote: string;
  status: OrderStatus;
  paymentId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdvertisementSlide {
  id: string;
  slot: number;
  titleEn: string;
  titleAm: string;
  subtitleEn: string;
  subtitleAm: string;
  imageUrl: string;
  linkUrl: string;
  ctaLabelEn: string;
  ctaLabelAm: string;
  isEnabled: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FaydaVerificationSubmission {
  id: string;
  sellerId: string;
  sellerName: string;
  transactionRef: string;
  selfieImage: string;
  faydaFrontImage: string;
  faydaBackImage: string;
  agreementId: string;
  consentAccepted: boolean;
  documentHash: string;
  retentionExpiresAt: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNotes: string;
  reviewedBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SellerAgreementRecord {
  id: string;
  sellerId: string;
  sellerName: string;
  agreementVersion: string;
  agreementTextHash: string;
  signatureImage: string;
  accepted: boolean;
  acceptedIso: string;
  createdAt?: Timestamp | null;
}

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  relatedId: string;
  isRead: boolean;
  createdAt?: Timestamp | null;
}

export interface AdminAuditLog {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt?: Timestamp | null;
}

export interface AppSettings {
  id: string;
  appName: string;
  appNameAm: string;
  logoUrl: string;
  primaryColor: string;
  themePreset: ThemePreset;
  showAdSlider: boolean;
  showFeaturedSection: boolean;
  showCategoriesBar: boolean;
  autoModerationEnabled: boolean;
  documentRetentionDays: number;
  marketplacePolicies: string;
  customLocations: string[];
  updatedAt?: Timestamp | null;
}

export interface Favorite {
  id: string;
  userId: string;
  listingId: string;
  createdAt?: Timestamp | null;
}

export interface ChatThread {
  id: string;
  listingId: string;
  listingTitle: string;
  listingImage: string;
  listingPrice: number;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  sellerPhone: string;
  lastMessage: string;
  lastSenderId: string;
  unreadByBuyer: number;
  unreadBySeller: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  buyerId: string;
  sellerId: string;
  text: string;
  imageUrl: string;
  createdAt?: Timestamp | null;
}

export interface BlockedUser {
  id: string;
  blockerId: string;
  blockedUserId: string;
  blockedUserName: string;
  createdAt?: Timestamp | null;
}

export interface PaymentRecord {
  id: string;
  orderId?: string;
  listingId: string;
  listingTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  sellerTelebirrPhone?: string;
  amountETB: number;
  provider: PaymentProvider;
  status: PaymentStatus;
  referenceCode: string;
  buyerReference?: string;
  providerNotice: string;
  confirmedBy?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ListingReport {
  id: string;
  targetType: ReportTargetType;
  listingId: string;
  listingTitle: string;
  reportedUserId: string;
  reporterId: string;
  reporterName: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ActiveTab =
  | 'home'
  | 'categories'
  | 'map'
  | 'favorites'
  | 'orders'
  | 'messages'
  | 'seller-dashboard'
  | 'account'
  | 'seller-verify'
  | 'admin';

export type SortOption = 'newest' | 'price_asc' | 'price_desc';

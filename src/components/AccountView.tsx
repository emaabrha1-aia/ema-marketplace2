import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  CheckCheck,
  Globe,
  HelpCircle,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Store,
  User as UserIcon,
} from 'lucide-react';
import {
  AppNotification,
  Language,
  Listing,
  Order,
  PaymentRecord,
  SCHEMA_LIMITS,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types/marketplace';
import {
  ETHIOPIAN_CITIES,
  getApproximatePublicCoords,
} from '../data/ethiopia';
import {
  markNotificationRead,
  subscribeUserListings,
  updateUserProfileData,
} from '../lib/firestoreService';
import { BOOTSTRAP_ADMIN_EMAIL } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { useT } from '../i18n/translations';
import { PWAInstallButton } from './PWAInstallButton';
import { SellerDashboardView } from './SellerDashboardView';
import { BuyerAuthPanel } from './BuyerAuthPanel';

interface AccountViewProps {
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  role: UserRole;
  isAdmin: boolean;
  isVerifiedSeller: boolean;
  orders: Order[];
  payments: PaymentRecord[];
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  lang: Language;
  onToggleLang: () => void;
  unreadCount: number;
  favoritesCount: number;
  onLogout: () => Promise<void>;
  onRefreshProfile: () => Promise<void>;
  onRedirectHome: () => void;
  onOpenSell: () => void;
  onOpenFaydaVerify: () => void;
  onOpenSellerDashboard: () => void;
  onOpenOrders: () => void;
  onEditListing: (listing: Listing) => void;
  onSelectListing: (listing: Listing) => void;
  onOpenMessages: () => void;
  onOpenFavorites: () => void;
  onOpenAdmin: () => void;
  onOpenFirebaseGuide: () => void;
  onNotify: (msg: string) => void;
  initialSection?: 'dashboard' | 'notifications' | 'profile';
}

export const AccountView: React.FC<AccountViewProps> = ({
  profile,
  privateInfo,
  role,
  isAdmin,
  isVerifiedSeller,
  orders,
  payments,
  notifications,
  unreadNotificationsCount,
  lang,
  onToggleLang,
  unreadCount,
  favoritesCount,
  onLogout,
  onRefreshProfile,
  onRedirectHome,
  onOpenSell,
  onOpenFaydaVerify,
  onOpenSellerDashboard,
  onOpenOrders,
  onEditListing,
  onSelectListing,
  onOpenMessages,
  onOpenFavorites,
  onOpenAdmin,
  onOpenFirebaseGuide,
  onNotify,
  initialSection = 'dashboard',
}) => {
  const t = useT(lang);
  const { user, sendVerificationEmail } = useAuth();
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [activeSection, setActiveSection] = useState<'dashboard' | 'notifications' | 'profile'>(
    initialSection
  );
  const [sendingVerifyEmail, setSendingVerifyEmail] = useState(false);

  useEffect(() => {
    setActiveSection(initialSection);
  }, [initialSection]);

  // Profile & location privacy form state
  const [firstName, setFirstName] = useState(profile?.firstName || '');
  const [fatherName, setFatherName] = useState(profile?.fatherName || '');
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [city, setCity] = useState(profile?.city || 'Addis Ababa');
  const [bio, setBio] = useState(profile?.bio || '');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [telebirrPhone, setTelebirrPhone] = useState(profile?.telebirrPhone || '');
  const [showPhone, setShowPhone] = useState(profile?.showPhone ?? false);
  const [locationConsent, setLocationConsent] = useState(profile?.locationConsent ?? false);
  const [shareBuyerLocation, setShareBuyerLocation] = useState(
    profile?.shareBuyerLocation ?? false
  );
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFirstName(profile.firstName || '');
    setFatherName(profile.fatherName || '');
    setDisplayName(profile.displayName || '');
    setCity(profile.city || 'Addis Ababa');
    setBio(profile.bio || '');
    setTelebirrPhone(profile.telebirrPhone || '');
    setShowPhone(profile.showPhone ?? false);
    setLocationConsent(profile.locationConsent ?? false);
    setShareBuyerLocation(profile.shareBuyerLocation ?? false);
  }, [profile]);

  useEffect(() => {
    if (privateInfo) setPhone(privateInfo.phone || '');
  }, [privateInfo]);

  useEffect(() => {
    if (!profile) {
      setMyListings([]);
      return;
    }
    const unsub = subscribeUserListings(profile.uid, setMyListings);
    return () => unsub();
  }, [profile?.uid]);

  // Logged-out view: Complete 6-field Buyer Registration, Login, Phone OTP, Forgot Password & Google Sign-In
  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-8 pb-28 space-y-5">
        <BuyerAuthPanel
          lang={lang}
          initialMode="register"
          onSuccessRedirectHome={onRedirectHome}
          onNotify={onNotify}
        />

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <PWAInstallButton lang={lang} variant="card" />
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 cursor-pointer"
            >
              <Globe className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'en' ? 'አማርኛ (Amharic)' : 'English'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFirebaseGuide}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{t('firebaseGuide')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const publicCoords = getApproximatePublicCoords(city);
      const computedDisplay =
        displayName.trim() || `${firstName.trim()} ${fatherName.trim()}`.trim() || 'EMA Member';
      await updateUserProfileData(
        profile.uid,
        {
          displayName: computedDisplay,
          firstName: firstName.trim(),
          fatherName: fatherName.trim(),
          region: publicCoords.region,
          city,
          approxLat: publicCoords.lat,
          approxLng: publicCoords.lng,
          locationConsent,
          shareBuyerLocation,
          bio,
          showPhone,
          telebirrPhone: telebirrPhone.trim(),
        },
        {
          email: privateInfo?.email || '',
          phone,
        }
      );
      await onRefreshProfile();
      onNotify(t('profileSaved'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    await markNotificationRead(id);
  };

  const roleBadgeLabel =
    role === 'SUPER_ADMIN'
      ? 'SUPER ADMIN'
      : role === 'SELLER'
        ? lang === 'am'
          ? 'የተረጋገጠ ሻጭ (SELLER)'
          : 'VERIFIED SELLER'
        : lang === 'am'
          ? 'ገዢ (BUYER)'
          : 'BUYER';

  const needsAdminEmailVerification = Boolean(
    user &&
      !user.emailVerified &&
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      {needsAdminEmailVerification && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
          <div>
            <p className="font-bold">Verify your email to unlock Super Admin access</p>
            <p className="mt-0.5 text-amber-900">
              For security, Email/Password sign-in requires a verified email before Super Admin permissions activate (or sign in via Google).
            </p>
          </div>
          <button
            type="button"
            disabled={sendingVerifyEmail}
            onClick={async () => {
              setSendingVerifyEmail(true);
              try {
                await sendVerificationEmail();
                onNotify('Verification email sent! Open the link in your inbox, then reload.');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'Unable to send verification email.');
              } finally {
                setSendingVerifyEmail(false);
              }
            }}
            className="shrink-0 px-4 py-2 rounded-xl bg-amber-900 hover:bg-amber-950 text-white font-bold cursor-pointer disabled:opacity-60"
          >
            {sendingVerifyEmail ? 'Sending...' : 'Send Verification Email'}
          </button>
        </div>
      )}

      {/* Top Account Identity Header */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {profile.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <UserIcon className="w-7 h-7" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 truncate">
                {profile.displayName}
              </h1>
              {isVerifiedSeller && (
                <BadgeCheck className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  role === 'SUPER_ADMIN'
                    ? 'bg-slate-950 text-emerald-400'
                    : role === 'SELLER'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                }`}
              >
                {roleBadgeLabel}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {privateInfo?.email || ''} {profile.city ? `· ${profile.city}` : ''}
              {profile.telebirrPhone ? ` · Telebirr: ${profile.telebirrPhone}` : ''}
            </p>
            {profile.isSuspended && (
              <p className="mt-1 text-xs font-semibold text-rose-700">{t('suspendedWarning')}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[42px] px-4 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>{lang === 'am' ? 'ሱፐር አድሚን ዳሽቦርድ' : 'Super Admin Dashboard'}</span>
            </button>
          )}

          {isVerifiedSeller ? (
            <button
              type="button"
              onClick={onOpenSellerDashboard}
              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center gap-2 cursor-pointer"
            >
              <Store className="w-4 h-4" />
              <span>{lang === 'am' ? 'የሻጭ ዳሽቦርድ' : 'Seller Dashboard'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenFaydaVerify}
              className="min-h-[42px] px-4 rounded-xl border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800 hover:bg-emerald-100 inline-flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>{t('faydaVerifyBtn')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenOrders}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'am' ? 'ትዕዛዞች' : 'Orders'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenMessages}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>{t('navMessages')}</span>
            {unreadCount > 0 && (
              <span className="font-bold text-emerald-700 tabular-nums">({unreadCount})</span>
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('signOut')}</span>
          </button>
        </div>
      </div>

      {/* Section Switcher + Utility Actions */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-slate-100 gap-1">
          <button
            type="button"
            onClick={() => setActiveSection('dashboard')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeSection === 'dashboard'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {isVerifiedSeller
              ? `${t('sellerDashboardTitle')} (${myListings.length})`
              : lang === 'am'
                ? 'የገዢ ዳሽቦርድ'
                : 'Buyer Overview'}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('notifications')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              activeSection === 'notifications'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{lang === 'am' ? 'ማሳወቂያዎች' : 'Notifications'}</span>
            {unreadNotificationsCount > 0 && (
              <span className="rounded-full bg-emerald-600 text-white text-[10px] font-bold px-1.5 py-0.5 tabular-nums">
                {unreadNotificationsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('profile')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeSection === 'profile'
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('editProfile')}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PWAInstallButton lang={lang} variant="toolbar" />
          <button
            type="button"
            onClick={onOpenFirebaseGuide}
            className="min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>{t('firebaseGuide')}</span>
          </button>
        </div>
      </div>

      {/* SECTION: DASHBOARD */}
      {activeSection === 'dashboard' && (
        <div className="mt-6">
          <SellerDashboardView
            profile={profile}
            isAdmin={isAdmin}
            isVerifiedSeller={isVerifiedSeller}
            myListings={myListings}
            orders={orders}
            payments={payments}
            unreadCount={unreadCount}
            favoritesCount={favoritesCount}
            lang={lang}
            onOpenSell={onOpenSell}
            onOpenFaydaVerify={onOpenFaydaVerify}
            onEditListing={onEditListing}
            onSelectListing={onSelectListing}
            onOpenMessages={onOpenMessages}
            onOpenFavorites={onOpenFavorites}
            onOpenAccountSettings={() => setActiveSection('profile')}
            onRefreshProfile={onRefreshProfile}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* SECTION: NOTIFICATIONS INBOX */}
      {activeSection === 'notifications' && (
        <div className="mt-6 max-w-3xl space-y-3">
          <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-700" />
            <span>
              {lang === 'am' ? 'ማሳወቂያዎች' : 'Marketplace Notifications'} ({notifications.length})
            </span>
          </h2>

          {notifications.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-500">
              {lang === 'am' ? 'እስካሁን ምንም ማሳወቂያ የለም።' : 'No notifications yet.'}
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-2xl border p-4 flex items-start justify-between gap-3 ${
                  n.isRead
                    ? 'border-slate-200 bg-white'
                    : 'border-emerald-200 bg-emerald-50/50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      {n.category}
                    </span>
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-950 mt-0.5">{n.title}</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                </div>

                {!n.isRead && n.recipientId === profile.uid && (
                  <button
                    type="button"
                    onClick={() => handleMarkNotifRead(n.id)}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{lang === 'am' ? 'አንብቤያለሁ' : 'Mark Read'}</span>
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SECTION: PROFILE & PRIVACY SETTINGS */}
      {activeSection === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="mt-6 max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                {lang === 'am' ? 'የመጀመሪያ ስም' : 'First Name'}
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.NAME_PART_MAX}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                {lang === 'am' ? 'የአባት ስም' : "Father's Name"}
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.NAME_PART_MAX}
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                {t('displayNameLabel')}
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                {t('cityLabel')}
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                {ETHIOPIAN_CITIES.map((c) => (
                  <option key={c.nameEn} value={c.nameEn}>
                    {lang === 'am' ? c.nameAm : c.nameEn} ({c.regionEn})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              {t('bioLabel')}
            </label>
            <textarea
              rows={3}
              maxLength={SCHEMA_LIMITS.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{t('privacyControlTitle')}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{t('privacyControlDesc')}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t('phoneNumberLabel')}
                </label>
                <input
                  type="tel"
                  maxLength={SCHEMA_LIMITS.PHONE_MAX}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+251 911 000 000"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-emerald-800 mb-1 inline-flex items-center gap-1">
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{lang === 'am' ? 'የቴሌብር ስልክ ቁጥር' : 'Telebirr Phone Number'}</span>
                </label>
                <input
                  type="tel"
                  maxLength={SCHEMA_LIMITS.PHONE_MAX}
                  value={telebirrPhone}
                  onChange={(e) => setTelebirrPhone(e.target.value)}
                  placeholder="+251 911 234 567"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-emerald-300 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={showPhone}
                onChange={(e) => setShowPhone(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-emerald-600"
              />
              <span>{t('showPhoneLabel')}</span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer pt-2 border-t border-slate-200">
              <input
                type="checkbox"
                checked={locationConsent}
                onChange={(e) => setLocationConsent(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-emerald-600"
              />
              <span className="inline-flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{t('locationConsentToggle')}</span>
              </span>
            </label>

            <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer pt-2 border-t border-slate-200">
              <input
                type="checkbox"
                checked={shareBuyerLocation}
                onChange={(e) => setShareBuyerLocation(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded accent-violet-600"
              />
              <span className="inline-flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <span>
                  {lang === 'am'
                    ? 'እንደ ገዢ ግምታዊ የከተማ ቦታዬን በEMA ካርታ ላይ እንዲታይ ፍቀድ (በማንኛውም ጊዜ መዝጋት ይቻላል)'
                    : 'Allow my approximate city pin to appear on the EMA map as an opted-in Buyer (revocable anytime)'}
                </span>
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[46px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('saveProfile')}</span>
          </button>
        </form>
      )}
    </div>
  );
};

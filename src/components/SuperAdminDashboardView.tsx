import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Bell,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  FileSignature,
  Flag,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Package,
  Palette,
  RefreshCw,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  Upload,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminAuditLog,
  AdvertisementSlide,
  AppSettings,
  Category,
  FaydaVerificationSubmission,
  isListingPendingStatus,
  Language,
  Listing,
  ListingReport,
  ModerationResult,
  Order,
  OrderStatus,
  PaymentRecord,
  SellerAgreementRecord,
  ThemePreset,
  UserProfile,
} from '../types/marketplace';
import {
  confirmOrRejectPayment,
  createNotification,
  deleteAdvertisementSlideAdmin,
  deleteCategoryAdmin,
  deleteListingById,
  dismissReportAdmin,
  getSellerAgreementById,
  moderateListingAdmin,
  overrideModerationResultAdmin,
  purgeFaydaDocumentAdmin,
  resolveReportAndRemoveListing,
  resolveReportAndSuspendUser,
  reviewFaydaSubmissionAdmin,
  reviewFaydaVerificationAdmin,
  saveAdvertisementSlideAdmin,
  saveAppSettingsAdmin,
  saveCategoryAdmin,
  seedDefaultAdvertisementsAdmin,
  seedInitialCatalogAdmin,
  subscribeAdminLogs,
  subscribeAdvertisements,
  subscribeAllFaydaVerificationsAdmin,
  subscribeAllListingsAdmin,
  subscribeAllModerationResultsAdmin,
  subscribeAllOrdersAdmin,
  subscribeAllPaymentsAdmin,
  subscribeAllReportsAdmin,
  subscribeAllUsersAdmin,
  subscribeCategories,
  toggleUserAdminRole,
  toggleUserSuspensionAdmin,
  updateOrderStatus,
} from '../lib/firestoreService';
import { uploadAdminAsset } from '../lib/firebase';
import { ApiHealthStatus, checkApiHealth } from '../lib/aiService';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_ADVERTISEMENTS, ETHIOPIAN_CITIES, THEME_PRESETS } from '../data/ethiopia';
import { formatETB, useT } from '../i18n/translations';
import { isSafeHttpOrHashUrl } from '../lib/contentModeration';

interface SuperAdminDashboardViewProps {
  adminProfile: UserProfile;
  isBootstrapAdmin: boolean;
  lang: Language;
  initialSection?: AdminSection;
  onNotify: (msg: string) => void;
  onSelectListing: (listing: Listing) => void;
}

type AdminSection =
  | 'overview'
  | 'users'
  | 'sellers'
  | 'buyers'
  | 'products'
  | 'ai-moderation'
  | 'categories'
  | 'advertisements'
  | 'verification'
  | 'payments'
  | 'orders'
  | 'reports'
  | 'notifications'
  | 'settings'
  | 'logs';

export const SuperAdminDashboardView: React.FC<SuperAdminDashboardViewProps> = ({
  adminProfile,
  isBootstrapAdmin,
  lang,
  initialSection = 'overview',
  onNotify,
  onSelectListing,
}) => {
  const t = useT(lang);
  const { appSettings, notifications } = useAuth();

  const [section, setSection] = useState<AdminSection>(initialSection);
  const [listings, setListings] = useState<Listing[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ads, setAds] = useState<AdvertisementSlide[]>([]);
  const [verifications, setVerifications] = useState<FaydaVerificationSubmission[]>([]);
  const [moderationResults, setModerationResults] = useState<ModerationResult[]>([]);
  const [aiModFilter, setAiModFilter] = useState<'flagged' | 'rejected' | 'all'>('flagged');
  const [overrideReasonById, setOverrideReasonById] = useState<Record<string, string>>({});
  const [aiHealth, setAiHealth] = useState<ApiHealthStatus | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Inspection modal state for Fayda submission + signed agreement
  const [inspectingSub, setInspectingSub] = useState<FaydaVerificationSubmission | null>(null);
  const [inspectingAgreement, setInspectingAgreement] = useState<SellerAgreementRecord | null>(null);
  const [reviewReason, setReviewReason] = useState('');

  // Product moderation reason state
  const [modReasonById, setModReasonById] = useState<Record<string, string>>({});
  const [failedProductImgs, setFailedProductImgs] = useState<Record<string, boolean>>({});

  // Category form state
  const [catId, setCatId] = useState('');
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameAm, setCatNameAm] = useState('');
  const [catIcon, setCatIcon] = useState('Package');
  const [catOrder, setCatOrder] = useState('12');

  // Advertisement editor state (for 5 slides)
  const [editingAd, setEditingAd] = useState<Omit<AdvertisementSlide, 'createdAt' | 'updatedAt'> | null>(null);
  const [uploadingAdImg, setUploadingAdImg] = useState(false);

  // Broadcast notification state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifRecipient, setNotifRecipient] = useState('SUPER_ADMIN');

  // Dynamic App Settings form state (Branding, Theme, Homepage Layout, Locations, Policies, Security)
  const [settingsDraft, setSettingsDraft] = useState<Omit<AppSettings, 'id' | 'updatedAt'>>({
    appName: appSettings.appName,
    appNameAm: appSettings.appNameAm,
    logoUrl: appSettings.logoUrl,
    primaryColor: appSettings.primaryColor,
    themePreset: appSettings.themePreset,
    showAdSlider: appSettings.showAdSlider,
    showFeaturedSection: appSettings.showFeaturedSection,
    showCategoriesBar: appSettings.showCategoriesBar,
    autoModerationEnabled: appSettings.autoModerationEnabled,
    documentRetentionDays: appSettings.documentRetentionDays,
    marketplacePolicies: appSettings.marketplacePolicies,
    customLocations: appSettings.customLocations || [],
  });
  const [newLocationInput, setNewLocationInput] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    setSettingsDraft({
      appName: appSettings.appName,
      appNameAm: appSettings.appNameAm,
      logoUrl: appSettings.logoUrl,
      primaryColor: appSettings.primaryColor,
      themePreset: appSettings.themePreset,
      showAdSlider: appSettings.showAdSlider,
      showFeaturedSection: appSettings.showFeaturedSection,
      showCategoriesBar: appSettings.showCategoriesBar,
      autoModerationEnabled: appSettings.autoModerationEnabled,
      documentRetentionDays: appSettings.documentRetentionDays,
      marketplacePolicies: appSettings.marketplacePolicies,
      customLocations: appSettings.customLocations || [],
    });
  }, [appSettings]);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    const unsubs = [
      subscribeAllListingsAdmin(setListings),
      subscribeAllUsersAdmin(setUsers),
      subscribeAllReportsAdmin(setReports),
      subscribeCategories(setCategories, true),
      subscribeAllPaymentsAdmin(setPayments),
      subscribeAllOrdersAdmin(setOrders),
      subscribeAdvertisements(setAds, true),
      subscribeAllFaydaVerificationsAdmin(setVerifications),
      subscribeAllModerationResultsAdmin(setModerationResults),
      subscribeAdminLogs(setAuditLogs),
    ];
    checkApiHealth()
      .then(setAiHealth)
      .catch(() => setAiHealth(null));
    return () => unsubs.forEach((u) => u());
  }, []);

  const sellersList = useMemo(
    () => users.filter((u) => u.role === 'SELLER' || u.faydaStatus === 'verified' || u.faydaStatus === 'pending'),
    [users]
  );

  const buyersList = useMemo(
    () => users.filter((u) => u.role === 'BUYER' || u.role === 'user'),
    [users]
  );

  const aiModStats = useMemo(() => {
    const total = moderationResults.length;
    const autoApproved = moderationResults.filter((m) => m.outcome === 'APPROVED').length;
    const autoRejected = moderationResults.filter((m) => m.outcome === 'REJECTED').length;
    const flaggedPending = moderationResults.filter((m) => m.finalOutcome === 'FLAGGED').length;
    const restoredCount = moderationResults.filter((m) => m.finalOutcome === 'RESTORED').length;
    const overriddenCount = moderationResults.filter(
      (m) => m.reviewedBy && m.finalOutcome !== m.outcome
    ).length;
    const accuracyPct =
      total > 0 ? Math.max(0, Math.round(((total - restoredCount) / total) * 100)) : 100;
    return {
      total,
      autoApproved,
      autoRejected,
      flaggedPending,
      restoredCount,
      overriddenCount,
      accuracyPct,
    };
  }, [moderationResults]);

  const filteredModerationResults = useMemo(() => {
    if (aiModFilter === 'flagged') {
      return moderationResults.filter((m) => m.finalOutcome === 'FLAGGED');
    }
    if (aiModFilter === 'rejected') {
      return moderationResults.filter(
        (m) => m.outcome === 'REJECTED' || m.finalOutcome === 'REJECTED'
      );
    }
    return moderationResults;
  }, [moderationResults, aiModFilter]);

  const stats = useMemo(() => {
    const pendingProducts = listings.filter((l) => isListingPendingStatus(l.status)).length;
    const pendingVerifications = verifications.filter((v) => v.status === 'pending').length;
    const awaitingPayments = payments.filter(
      (p) => p.status === 'awaiting_confirmation' || p.status === 'pending'
    ).length;
    const confirmedRevenue = payments
      .filter((p) => p.status === 'confirmed')
      .reduce((acc, p) => acc + (p.amountETB || 0), 0);
    const openReports = reports.filter((r) => r.status === 'open').length;

    return {
      totalUsers: users.length,
      totalSellers: sellersList.length,
      totalBuyers: buyersList.length,
      totalListings: listings.length,
      pendingProducts,
      pendingVerifications,
      awaitingPayments,
      confirmedRevenue,
      totalOrders: orders.length,
      openReports,
      flaggedAiImages: aiModStats.flaggedPending,
    };
  }, [listings, users, sellersList, buyersList, verifications, payments, orders, reports]);

  const openInspectSubmission = async (sub: FaydaVerificationSubmission) => {
    setInspectingSub(sub);
    setReviewReason(sub.reviewNotes || '');
    setInspectingAgreement(null);
    const agr = await getSellerAgreementById(sub.agreementId);
    setInspectingAgreement(agr);
  };

  const handleSeedAll = async () => {
    setSeeding(true);
    try {
      const res = await seedInitialCatalogAdmin(adminProfile);
      onNotify(
        `Synced catalog: +${res.categoriesSeeded} categories, +${res.listingsSeeded} listings, +${res.adsSeeded} ads.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSeeding(false);
    }
  };

  const handleReviewFayda = async (decision: 'approved' | 'rejected') => {
    if (!inspectingSub) return;
    if (decision === 'rejected' && reviewReason.trim().length < 5) {
      onNotify('Please provide a clear rejection reason for the seller.');
      return;
    }
    setBusyId(inspectingSub.id);
    try {
      await reviewFaydaSubmissionAdmin(adminProfile, inspectingSub, decision, reviewReason.trim());
      onNotify(
        decision === 'approved'
          ? `Approved seller verification for ${inspectingSub.sellerName}.`
          : `Rejected seller verification for ${inspectingSub.sellerName}.`
      );
      setInspectingSub(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save verification decision.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAd) return;
    if (editingAd.linkUrl && !isSafeHttpOrHashUrl(editingAd.linkUrl)) {
      onNotify('Advertisement link must be a valid https:// URL or internal #route.');
      return;
    }
    setBusyId(editingAd.id);
    try {
      await saveAdvertisementSlideAdmin(adminProfile, editingAd);
      onNotify(`Saved Advertisement Slide #${editingAd.slot}.`);
      setEditingAd(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save advertisement.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('settings');
    try {
      await saveAppSettingsAdmin(adminProfile, settingsDraft);
      onNotify('App settings, branding, and theme saved live across EMA!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameEn.trim()) return;
    const generatedId =
      catId.trim() ||
      catNameEn
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
    setBusyId('cat');
    try {
      await saveCategoryAdmin(
        {
          id: generatedId,
          nameEn: catNameEn.trim(),
          nameAm: catNameAm.trim() || catNameEn.trim(),
          icon: catIcon.trim() || 'Package',
          order: Number(catOrder) || categories.length + 1,
          isActive: true,
        },
        adminProfile
      );
      setCatId('');
      setCatNameEn('');
      setCatNameAm('');
      onNotify(`Saved category "${catNameEn.trim()}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setBusyId(null);
    }
  };

  const navItems: { id: AdminSection; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" />, badge: stats.totalUsers },
    { id: 'sellers', label: 'Sellers', icon: <Store className="w-4 h-4" />, badge: stats.totalSellers },
    { id: 'buyers', label: 'Buyers', icon: <UserCheck className="w-4 h-4" />, badge: stats.totalBuyers },
    { id: 'products', label: 'Products & Moderation', icon: <Package className="w-4 h-4" />, badge: stats.pendingProducts },
    { id: 'ai-moderation', label: 'AI Image Moderation', icon: <ShieldAlert className="w-4 h-4" />, badge: stats.flaggedAiImages },
    { id: 'categories', label: 'Categories', icon: <Activity className="w-4 h-4" /> },
    { id: 'advertisements', label: 'Advertisements (5)', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'verification', label: 'Fayda Verification', icon: <BadgeCheck className="w-4 h-4" />, badge: stats.pendingVerifications },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" />, badge: stats.awaitingPayments },
    { id: 'orders', label: 'Orders', icon: <ShoppingBag className="w-4 h-4" />, badge: stats.totalOrders },
    { id: 'reports', label: 'Reports & Safety', icon: <Flag className="w-4 h-4" />, badge: stats.openReports },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Theme', icon: <Settings className="w-4 h-4" /> },
    { id: 'logs', label: 'Audit Logs', icon: <ScrollText className="w-4 h-4" /> },
  ];

  const orderedFiveSlides = useMemo(() => {
    const bySlot = new Map<number, AdvertisementSlide>();
    for (const ad of ads) {
      bySlot.set(ad.slot, ad);
    }
    return [1, 2, 3, 4, 5].map((slot) => {
      const found = bySlot.get(slot);
      if (found) return found;
      const fallback = DEFAULT_ADVERTISEMENTS[slot - 1];
      return { ...fallback, createdAt: null, updatedAt: null } as AdvertisementSlide;
    });
  }, [ads]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-16">
      {/* Top Super Admin Header */}
      <div className="rounded-2xl bg-slate-950 text-white p-6 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
            Super Admin Control Center · {isBootstrapAdmin ? 'Root Authority' : 'Authorized Admin'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            {appSettings.appName} Super Admin Dashboard
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            Manage users, sellers, buyers, content moderation, 5 homepage ads, Fayda submissions, Telebirr confirmations, branding &amp; theme without editing code.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSeedAll}
          disabled={seeding}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${seeding ? 'animate-spin' : ''}`} />
          <span>{seeding ? 'Syncing...' : t('seedCatalog')}</span>
        </button>
      </div>

      {/* Main Responsive Layout: Sidebar + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar Navigation */}
        <aside className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-2.5 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-950 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      active ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Right Active Section Content */}
        <div className="lg:col-span-9 space-y-6 min-w-0">
          {/* SECTION 1: OVERVIEW & ANALYTICS */}
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Accounts', value: stats.totalUsers, sub: `${stats.totalSellers} sellers · ${stats.totalBuyers} buyers` },
                  { label: 'Pending Products', value: stats.pendingProducts, sub: `${stats.totalListings} total listings` },
                  { label: 'Fayda Pending', value: stats.pendingVerifications, sub: 'Awaiting document review' },
                  { label: 'Confirmed Volume', value: formatETB(stats.confirmedRevenue, lang), sub: `${stats.awaitingPayments} awaiting review` },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {kpi.label}
                    </p>
                    <p className="mt-1.5 text-2xl font-extrabold text-slate-950 tabular-nums">
                      {kpi.value}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{kpi.sub}</p>
                  </div>
                ))}
              </div>

              {/* Action Queues Summary */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-bold text-slate-950 mb-3">Moderation &amp; Compliance Queue</h2>
                  <div className="space-y-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setSection('products')}
                      className="w-full flex items-center justify-between p-3 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100/70 cursor-pointer"
                    >
                      <span className="font-semibold text-amber-950">Products Awaiting Review</span>
                      <span className="font-extrabold text-amber-800 tabular-nums">{stats.pendingProducts}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('verification')}
                      className="w-full flex items-center justify-between p-3 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100/70 cursor-pointer"
                    >
                      <span className="font-semibold text-emerald-950">Seller Fayda Submissions</span>
                      <span className="font-extrabold text-emerald-800 tabular-nums">{stats.pendingVerifications}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('ai-moderation')}
                      className="w-full flex items-center justify-between p-3 rounded-xl bg-orange-50 border border-orange-200 hover:bg-orange-100/70 cursor-pointer"
                    >
                      <span className="font-semibold text-orange-950">AI Flagged Images Queue</span>
                      <span className="font-extrabold text-orange-800 tabular-nums">{stats.flaggedAiImages}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('reports')}
                      className="w-full flex items-center justify-between p-3 rounded-xl bg-red-50 border border-red-200 hover:bg-red-100/70 cursor-pointer"
                    >
                      <span className="font-semibold text-red-950">Open Safety Reports</span>
                      <span className="font-extrabold text-red-800 tabular-nums">{stats.openReports}</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-bold text-slate-950 mb-3">Recent Admin Audit Trail</h2>
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-slate-500">No admin actions recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {auditLogs.slice(0, 5).map((log) => (
                        <div key={log.id} className="text-xs border-b border-slate-100 pb-2 last:border-0">
                          <span className="font-bold text-slate-900">{log.action}</span>
                          <p className="text-slate-600 line-clamp-1">{log.details}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* SECTIONS 2, 3, 4: USERS / SELLERS / BUYERS MANAGEMENT */}
          {(section === 'users' || section === 'sellers' || section === 'buyers') && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-950 capitalize">
                  {section} Directory ({(section === 'users' ? users : section === 'sellers' ? sellersList : buyersList).length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {(section === 'users' ? users : section === 'sellers' ? sellersList : buyersList).map((u) => {
                  const isTargetAdmin = u.role === 'SUPER_ADMIN' || u.role === 'admin';
                  return (
                    <div
                      key={u.uid}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-950">{u.displayName}</span>
                          <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {u.role}
                          </span>
                          {u.faydaStatus === 'verified' && (
                            <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                              <BadgeCheck className="w-3.5 h-3.5" /> Verified Seller
                            </span>
                          )}
                          {u.isSuspended && (
                            <span className="text-[11px] font-bold text-red-700">SUSPENDED</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {u.city}, {u.region}
                          {u.telebirrPhone ? ` · Telebirr: ${u.telebirrPhone}` : ''} · ID: {u.uid.slice(0, 10)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {u.faydaStatus !== 'verified' && (
                          <button
                            type="button"
                            disabled={busyId === u.uid}
                            onClick={async () => {
                              setBusyId(u.uid);
                              await reviewFaydaVerificationAdmin(u.uid, 'verified', '', adminProfile);
                              setBusyId(null);
                              onNotify(`Verified ${u.displayName} as Seller.`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 cursor-pointer"
                          >
                            Verify Seller
                          </button>
                        )}
                        {u.uid !== adminProfile.uid && (
                          <button
                            type="button"
                            disabled={busyId === u.uid}
                            onClick={async () => {
                              setBusyId(u.uid);
                              await toggleUserSuspensionAdmin(u.uid, !u.isSuspended, adminProfile);
                              setBusyId(null);
                              onNotify(u.isSuspended ? 'Account reactivated.' : 'Account suspended.');
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                              u.isSuspended
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-red-200 bg-red-50 text-red-700'
                            }`}
                          >
                            {u.isSuspended ? 'Reactivate' : 'Suspend'}
                          </button>
                        )}
                        {isBootstrapAdmin && u.uid !== adminProfile.uid && (
                          <button
                            type="button"
                            disabled={busyId === u.uid}
                            onClick={async () => {
                              setBusyId(u.uid);
                              await toggleUserAdminRole(u.uid, !isTargetAdmin, adminProfile.uid, adminProfile);
                              setBusyId(null);
                              onNotify(isTargetAdmin ? 'Removed Super Admin.' : 'Granted Super Admin.');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                          >
                            {isTargetAdmin ? 'Revoke Admin' : 'Make Admin'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 5: PRODUCT MANAGEMENT & CONTENT MODERATION (NO SILENT REWRITING!) */}
          {section === 'products' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Product Ownership Protection Active:</strong> Super Admins can Approve,
                  Reject, Hide, Request Corrections, Feature, or Remove listings. Seller titles,
                  descriptions, and photos are strictly read-only here and every moderation action is
                  logged to <code className="font-mono">adminLogs</code>.
                </span>
              </div>

              <div className="space-y-3">
                {listings.map((item) => {
                  const isPending = isListingPendingStatus(item.status);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border bg-white p-4 flex flex-col md:flex-row gap-4 ${
                        isPending ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                      }`}
                    >
                      {item.images[0] && !failedProductImgs[item.id] ? (
                        <img
                          src={item.images[0]}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedProductImgs((prev) => ({ ...prev, [item.id]: true }))
                          }
                          onClick={() => onSelectListing(item)}
                          className="w-full md:w-28 h-36 md:h-28 rounded-xl object-cover bg-slate-100 shrink-0 cursor-pointer"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectListing(item)}
                          className="w-full md:w-28 h-36 md:h-28 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0 cursor-pointer"
                          aria-label={item.title}
                        >
                          <Package className="w-7 h-7" />
                        </button>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3
                            onClick={() => onSelectListing(item)}
                            className="text-sm font-bold text-slate-950 hover:text-emerald-700 cursor-pointer line-clamp-1"
                          >
                            {item.title}
                          </h3>
                          <span
                            className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                              item.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'flagged' || item.status === 'FLAGGED'
                                  ? 'bg-orange-100 text-orange-800'
                                  : isPending
                                    ? 'bg-amber-100 text-amber-800'
                                    : item.status === 'rejected' || item.status === 'removed'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {item.status === 'flagged' || item.status === 'FLAGGED'
                              ? 'FLAGGED (AI)'
                              : item.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {formatETB(item.price, lang)} · {item.city} · Seller: {item.sellerName}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.description}</p>

                        <div className="mt-3 flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={modReasonById[item.id] ?? item.rejectionReason ?? ''}
                            onChange={(e) =>
                              setModReasonById((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Optional moderation note / correction request..."
                            className="flex-1 min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs"
                          />
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {item.status !== 'approved' && (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={async () => {
                                setBusyId(item.id);
                                await moderateListingAdmin(item, { status: 'approved', rejectionReason: '' }, adminProfile);
                                setBusyId(null);
                                onNotify(`Approved "${item.title}".`);
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              await moderateListingAdmin(
                                item,
                                {
                                  status: 'corrections_requested',
                                  rejectionReason:
                                    modReasonById[item.id] || 'Please update photos or details and resubmit.',
                                },
                                adminProfile
                              );
                              setBusyId(null);
                              onNotify('Requested seller corrections.');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
                          >
                            Request Corrections
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              await moderateListingAdmin(
                                item,
                                {
                                  status: item.status === 'hidden' ? 'approved' : 'hidden',
                                  rejectionReason: modReasonById[item.id] || 'Hidden by Super Admin.',
                                },
                                adminProfile
                              );
                              setBusyId(null);
                              onNotify(item.status === 'hidden' ? 'Listing unhidden.' : 'Listing hidden.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                          >
                            {item.status === 'hidden' ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            {item.status === 'hidden' ? 'Unhide' : 'Hide'}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              await moderateListingAdmin(
                                item,
                                {
                                  status: 'rejected',
                                  rejectionReason: modReasonById[item.id] || 'Violates EMA marketplace rules.',
                                },
                                adminProfile
                              );
                              setBusyId(null);
                              onNotify(`Rejected "${item.title}".`);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs font-bold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              await moderateListingAdmin(item, { isFeatured: !item.isFeatured }, adminProfile);
                              setBusyId(null);
                              onNotify(item.isFeatured ? 'Removed from Featured.' : 'Added to Featured.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            <Star className={`w-3.5 h-3.5 ${item.isFeatured ? 'text-amber-500 fill-amber-500' : ''}`} />
                            {item.isFeatured ? 'Unfeature' : 'Feature'}
                          </button>

                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              await deleteListingById(item.id, adminProfile);
                              setBusyId(null);
                              onNotify('Listing permanently deleted.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SECTION 6: CATEGORY MANAGEMENT */}
          {section === 'categories' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveCategory}
                className="rounded-2xl border border-slate-200 bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">English Name *</label>
                  <input
                    type="text"
                    required
                    value={catNameEn}
                    onChange={(e) => setCatNameEn(e.target.value)}
                    placeholder="e.g. Books & Study"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Amharic Name</label>
                  <input
                    type="text"
                    value={catNameAm}
                    onChange={(e) => setCatNameAm(e.target.value)}
                    placeholder="መጻሕፍት"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Icon Key</label>
                  <input
                    type="text"
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value)}
                    placeholder="Package"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Order</label>
                  <input
                    type="number"
                    value={catOrder}
                    onChange={(e) => setCatOrder(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs tabular-nums"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyId === 'cat'}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  Save Category
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                {categories.map((cat) => (
                  <div key={cat.id} className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-950">
                        #{cat.order} {cat.nameEn}{' '}
                        <span className="text-emerald-700 font-semibold">({cat.nameAm})</span>
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        id: {cat.id} · icon: {cat.icon} · {cat.isActive ? 'Active' : 'Hidden'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCatId(cat.id);
                          setCatNameEn(cat.nameEn);
                          setCatNameAm(cat.nameAm);
                          setCatIcon(cat.icon);
                          setCatOrder(String(cat.order));
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await saveCategoryAdmin({ ...cat, isActive: !cat.isActive }, adminProfile);
                          onNotify(cat.isActive ? 'Category hidden.' : 'Category enabled.');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        {cat.isActive ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCategoryAdmin(cat.id, adminProfile);
                          onNotify('Category deleted.');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-bold cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTION 6B: AI IMAGE MODERATION & OVERRIDE QUEUE */}
          {section === 'ai-moderation' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    AI Image Moderation &amp; Override Center
                  </h2>
                  <p className="text-xs text-slate-500">
                    Review uncertain AI-flagged product images, verify confidence scores, and override any false-positive rejections.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                    aiHealth?.aiConfigured
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {aiHealth?.aiConfigured
                    ? `AI Moderation Active`
                    : 'AI Moderation Standby'}
                </span>
              </div>

              {/* AI Moderation Statistics */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { label: 'Total Analyzed', value: aiModStats.total, tone: 'text-slate-950' },
                  { label: 'Auto-Approved', value: aiModStats.autoApproved, tone: 'text-emerald-700' },
                  { label: 'Auto-Rejected', value: aiModStats.autoRejected, tone: 'text-rose-700' },
                  { label: 'Flagged Queue', value: aiModStats.flaggedPending, tone: 'text-amber-700' },
                  { label: 'AI Precision', value: `${aiModStats.accuracyPct}%`, tone: 'text-slate-950' },
                ].map((metric) => (
                  <div key={metric.label} className="rounded-2xl border border-slate-200 bg-white p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {metric.label}
                    </p>
                    <p className={`mt-1 text-xl font-extrabold tabular-nums ${metric.tone}`}>
                      {metric.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Filter Tabs — Default strictly focuses on FLAGGED queue */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'flagged', label: `Flagged Queue (${aiModStats.flaggedPending})` },
                    { id: 'rejected', label: `Auto-Rejected / Restore (${aiModStats.autoRejected})` },
                    { id: 'all', label: `All Screened (${aiModStats.total})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAiModFilter(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      aiModFilter === tab.id
                        ? 'bg-slate-950 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredModerationResults.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
                  {aiModFilter === 'flagged'
                    ? 'No AI-flagged images waiting for manual review right now.'
                    : 'No image moderation records in this view yet.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredModerationResults.map((item) => {
                    const confPct = Math.round((item.confidence || 0) * 100);
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row gap-4"
                      >
                        <div className="w-full md:w-44 h-44 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                          <img
                            src={item.imageUrl}
                            alt={item.listingTitle}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-slate-950 truncate">
                              {item.listingTitle}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                item.finalOutcome === 'APPROVED' || item.finalOutcome === 'RESTORED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : item.finalOutcome === 'REJECTED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              Final: {item.finalOutcome}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                              AI: {item.outcome} ({confPct}%)
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono">
                              {item.detectedCategory}
                            </span>
                          </div>

                          <p className="text-xs text-slate-600">
                            Seller: <span className="font-semibold text-slate-900">{item.sellerName}</span> · Model:{' '}
                            <span className="font-mono text-[11px]">{item.modelUsed}</span>
                          </p>

                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-800">
                            <span className="font-bold text-slate-600">AI Reason: </span>
                            {item.reason}
                          </div>

                          {item.overrideReason && (
                            <p className="text-xs text-emerald-800 font-medium">
                              Admin Override Note: {item.overrideReason}
                            </p>
                          )}

                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={overrideReasonById[item.id] || ''}
                              onChange={(e) =>
                                setOverrideReasonById((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional moderator note or override reason..."
                              className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs"
                            />
                            <div className="flex flex-wrap gap-2">
                              {item.finalOutcome === 'FLAGGED' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={async () => {
                                      setBusyId(item.id);
                                      try {
                                        await overrideModerationResultAdmin(
                                          adminProfile,
                                          item,
                                          'APPROVED',
                                          overrideReasonById[item.id] || 'Approved after manual inspection'
                                        );
                                        onNotify('Flagged image approved and logged.');
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Approve Flagged Image
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={async () => {
                                      setBusyId(item.id);
                                      try {
                                        await overrideModerationResultAdmin(
                                          adminProfile,
                                          item,
                                          'REJECTED',
                                          overrideReasonById[item.id] || 'Confirmed policy violation'
                                        );
                                        onNotify('Flagged image rejected and seller notified.');
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                                  >
                                    Reject Flagged Image
                                  </button>
                                </>
                              )}

                              {(item.outcome === 'REJECTED' || item.finalOutcome === 'REJECTED') &&
                                item.finalOutcome !== 'RESTORED' && (
                                  <button
                                    type="button"
                                    disabled={busyId === item.id}
                                    onClick={async () => {
                                      setBusyId(item.id);
                                      try {
                                        await overrideModerationResultAdmin(
                                          adminProfile,
                                          item,
                                          'RESTORED',
                                          overrideReasonById[item.id] ||
                                            'False positive overridden — ordinary product image restored'
                                        );
                                        onNotify('Incorrectly rejected image restored by Super Admin.');
                                      } finally {
                                        setBusyId(null);
                                      }
                                    }}
                                    className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold cursor-pointer"
                                  >
                                    Restore Incorrectly Rejected Image
                                  </button>
                                )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SECTION 7: FIVE-SLIDE ADVERTISEMENT MANAGEMENT */}
          {section === 'advertisements' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Homepage Five-Slide Advertisement Manager
                  </h2>
                  <p className="text-xs text-slate-500">
                    Manage all 5 auto-rotating homepage banner slides (4-second interval). Upload images, change links, reorder slots 1–5, or enable/disable slides.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const count = await seedDefaultAdvertisementsAdmin(adminProfile);
                    onNotify(`Initialized ${count} default homepage slides in Firestore.`);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold cursor-pointer"
                >
                  Initialize 5 Default Slides
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {orderedFiveSlides.map((slide) => (
                  <div
                    key={slide.id}
                    className={`rounded-2xl border bg-white overflow-hidden ${
                      slide.isEnabled ? 'border-slate-200' : 'border-slate-200 opacity-65'
                    }`}
                  >
                    <div className="relative h-36 bg-slate-900">
                      <img
                        src={slide.imageUrl}
                        alt={slide.titleEn}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-bold">
                        Slide #{slide.slot}
                      </span>
                      <span
                        className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                          slide.isEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-slate-200'
                        }`}
                      >
                        {slide.isEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="p-4">
                      <h3 className="text-sm font-bold text-slate-950 line-clamp-1">{slide.titleEn}</h3>
                      <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{slide.subtitleEn}</p>
                      <p className="text-[11px] font-mono text-emerald-700 mt-1 truncate">
                        Link: {slide.linkUrl || '(none)'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAd({
                              id: slide.id,
                              slot: slide.slot,
                              titleEn: slide.titleEn,
                              titleAm: slide.titleAm,
                              subtitleEn: slide.subtitleEn,
                              subtitleAm: slide.subtitleAm,
                              imageUrl: slide.imageUrl,
                              linkUrl: slide.linkUrl,
                              ctaLabelEn: slide.ctaLabelEn,
                              ctaLabelAm: slide.ctaLabelAm,
                              isEnabled: slide.isEnabled,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                        >
                          Edit Slide
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await saveAdvertisementSlideAdmin(adminProfile, {
                              ...slide,
                              isEnabled: !slide.isEnabled,
                            });
                            onNotify(`Slide #${slide.slot} ${slide.isEnabled ? 'disabled' : 'enabled'}.`);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          {slide.isEnabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteAdvertisementSlideAdmin(adminProfile, slide.id);
                            onNotify(`Deleted custom Slide #${slide.slot}.`);
                          }}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Edit Slide Modal / Drawer */}
              {editingAd && (
                <form
                  onSubmit={handleSaveAd}
                  className="rounded-2xl border-2 border-emerald-600 bg-white p-5 space-y-4 shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-950">
                      Editing Advertisement Slide #{editingAd.slot}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingAd(null)}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Slide Slot (1–5)</label>
                      <select
                        value={editingAd.slot}
                        onChange={(e) => setEditingAd({ ...editingAd, slot: Number(e.target.value) })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n} value={n}>Slot {n}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Title (English)</label>
                      <input
                        type="text"
                        required
                        value={editingAd.titleEn}
                        onChange={(e) => setEditingAd({ ...editingAd, titleEn: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Title (Amharic)</label>
                      <input
                        type="text"
                        value={editingAd.titleAm}
                        onChange={(e) => setEditingAd({ ...editingAd, titleAm: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Subtitle (English)</label>
                      <input
                        type="text"
                        value={editingAd.subtitleEn}
                        onChange={(e) => setEditingAd({ ...editingAd, subtitleEn: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Link URL (#category:id, #action:sell, or https://...)</label>
                      <input
                        type="text"
                        value={editingAd.linkUrl}
                        onChange={(e) => setEditingAd({ ...editingAd, linkUrl: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Banner Image URL or Upload</label>
                      <input
                        type="text"
                        required
                        value={editingAd.imageUrl}
                        onChange={(e) => setEditingAd({ ...editingAd, imageUrl: e.target.value })}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                    <label className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-bold cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>{uploadingAdImg ? 'Uploading...' : 'Upload New Banner Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setUploadingAdImg(true);
                          try {
                            const url = await uploadAdminAsset(file, 'ads');
                            setEditingAd((prev) => (prev ? { ...prev, imageUrl: url } : null));
                          } finally {
                            setUploadingAdImg(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingAd(null)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busyId === editingAd.id || uploadingAdImg}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Save Advertisement Slide
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* SECTION 8: FAYDA SELLER VERIFICATION SUBMISSIONS */}
          {section === 'verification' && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-950">
                Fayda Seller Identity &amp; Agreement Submissions ({verifications.length})
              </h2>

              {verifications.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
                  No seller identity document submissions yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {verifications.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-950">{sub.sellerName}</span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                              sub.status === 'approved'
                                ? 'bg-emerald-100 text-emerald-800'
                                : sub.status === 'rejected'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {sub.status}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">
                          Ref: {sub.transactionRef} · Retention until {new Date(sub.retentionExpiresAt).toLocaleDateString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openInspectSubmission(sub)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
                        >
                          <FileSignature className="w-3.5 h-3.5" />
                          Inspect Documents &amp; Review
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await purgeFaydaDocumentAdmin(adminProfile, sub.id, sub.sellerName);
                            onNotify('Purged sensitive document images per retention policy.');
                          }}
                          className="px-3 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                        >
                          Purge Docs
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Full Document & Agreement Inspection Modal */}
              {inspectingSub && (
                <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                  <div className="w-full max-w-4xl rounded-2xl bg-white border border-slate-200 overflow-hidden my-auto">
                    <div className="bg-slate-950 text-white px-6 py-4 flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold">
                          Review Seller Application: {inspectingSub.sellerName}
                        </h3>
                        <p className="text-xs text-slate-300 font-mono">
                          {inspectingSub.transactionRef} · Hash: {inspectingSub.documentHash.slice(0, 18)}...
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectingSub(null)}
                        className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
                      >
                        Close
                      </button>
                    </div>

                    <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[
                          { label: 'Step 1: Live Selfie', src: inspectingSub.selfieImage },
                          { label: 'Step 2: Fayda Front Side', src: inspectingSub.faydaFrontImage },
                          { label: 'Step 3: Fayda Back Side', src: inspectingSub.faydaBackImage },
                        ].map((img) => (
                          <div key={img.label} className="rounded-xl border border-slate-200 p-2.5 bg-slate-50">
                            <p className="text-xs font-bold text-slate-800 mb-2">{img.label}</p>
                            <img
                              src={img.src}
                              alt={img.label}
                              className="w-full h-44 object-contain bg-white rounded-lg border border-slate-200"
                            />
                          </div>
                        ))}
                      </div>

                      {inspectingAgreement && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="text-xs">
                            <p className="font-bold text-emerald-950">
                              Signed EMA Seller Agreement ({inspectingAgreement.agreementVersion})
                            </p>
                            <p className="text-slate-600 mt-1">
                              Accepted on: {new Date(inspectingAgreement.acceptedIso).toLocaleString()}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                              Agreement Hash: {inspectingAgreement.agreementTextHash.slice(0, 24)}...
                            </p>
                          </div>
                          <img
                            src={inspectingAgreement.signatureImage}
                            alt="Seller digital signature"
                            className="h-20 w-48 object-contain bg-white rounded-lg border border-slate-200 p-1"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Review Notes / Rejection Reason (required if rejecting)
                        </label>
                        <textarea
                          rows={2}
                          value={reviewReason}
                          onChange={(e) => setReviewReason(e.target.value)}
                          placeholder="e.g. Verified clear selfie matching Fayda ID — or — Back side of Fayda ID is blurry, please retake."
                          className="w-full p-3 rounded-xl border border-slate-200 text-xs"
                        />
                      </div>

                      <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={busyId === inspectingSub.id}
                          onClick={() => handleReviewFayda('rejected')}
                          className="px-5 py-2.5 rounded-xl border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 text-xs font-bold cursor-pointer"
                        >
                          Reject Submission
                        </button>
                        <button
                          type="button"
                          disabled={busyId === inspectingSub.id}
                          onClick={() => handleReviewFayda('approved')}
                          className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Approve Verified Seller
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 9: PAYMENT MANAGEMENT (TELEBIRR PHONE-NUMBER CONFIRMATIONS) */}
          {section === 'payments' && (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="p-5">
                <h2 className="text-base font-bold text-slate-950">
                  Telebirr &amp; CBE Birr Payment Confirmations ({payments.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verify buyer transfer reference numbers before confirming or rejecting payments.
                </p>
              </div>
              {payments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No payments submitted yet.</div>
              ) : (
                payments.map((p) => (
                  <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-950">{p.listingTitle}</span>
                        <span className="text-xs font-extrabold text-emerald-700 tabular-nums">
                          {formatETB(p.amountETB, lang)}
                        </span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {p.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Buyer: {p.buyerName} → Seller: {p.sellerName}
                        {p.sellerTelebirrPhone ? ` (Telebirr ${p.sellerTelebirrPhone})` : ''}
                      </p>
                      <p className="text-xs font-mono text-slate-700 mt-0.5">
                        Ref: {p.buyerReference || p.referenceCode}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.status !== 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={async () => {
                            setBusyId(p.id);
                            await confirmOrRejectPayment(p, 'confirmed', adminProfile, true);
                            setBusyId(null);
                            onNotify('Payment marked Confirmed.');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm Payment
                        </button>
                      )}
                      {p.status !== 'rejected' && p.status !== 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={async () => {
                            setBusyId(p.id);
                            await confirmOrRejectPayment(p, 'rejected', adminProfile, true, 'Reference could not be verified.');
                            setBusyId(null);
                            onNotify('Payment rejected.');
                          }}
                          className="px-3 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SECTION 10: ORDER MANAGEMENT */}
          {section === 'orders' && (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="p-5">
                <h2 className="text-base font-bold text-slate-950">All Marketplace Orders ({orders.length})</h2>
              </div>
              {orders.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No orders placed yet.</div>
              ) : (
                orders.map((ord) => (
                  <div key={ord.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-950">{ord.listingTitle}</p>
                      <p className="text-xs text-slate-500">
                        {formatETB(ord.totalETB, lang)} · Qty {ord.quantity} · Buyer: {ord.buyerName} → Seller: {ord.sellerName}
                      </p>
                    </div>
                    <select
                      value={ord.status}
                      onChange={async (e) => {
                        await updateOrderStatus(ord, e.target.value as OrderStatus, adminProfile, true);
                        onNotify(`Order status updated to ${e.target.value}.`);
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-200 text-xs font-bold"
                    >
                      {(['pending', 'confirmed', 'processing', 'delivered', 'cancelled'] as OrderStatus[]).map((s) => (
                        <option key={s} value={s}>{s.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SECTION 11: SAFETY REPORTS */}
          {section === 'reports' && (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="p-5">
                <h2 className="text-base font-bold text-slate-950">Safety &amp; Fraud Reports ({reports.length})</h2>
              </div>
              {reports.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No reports submitted.</div>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-950">
                        [{rep.reason.toUpperCase()}] {rep.listingTitle}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{rep.details}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Reporter: {rep.reporterName} · Status: {rep.status}
                      </p>
                    </div>
                    {rep.status === 'open' && (
                      <div className="flex flex-wrap gap-2">
                        {rep.targetType === 'listing' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await resolveReportAndRemoveListing(rep.id, rep.listingId, adminProfile);
                              onNotify('Listing removed and report resolved.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Remove Listing
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await resolveReportAndSuspendUser(rep.id, rep.reportedUserId, adminProfile);
                              onNotify('User suspended and report resolved.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                          >
                            Suspend Account
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await dismissReportAdmin(rep.id, adminProfile);
                            onNotify('Report dismissed.');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* SECTION 12: NOTIFICATIONS */}
          {section === 'notifications' && (
            <div className="space-y-5">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!notifTitle.trim() || !notifMessage.trim()) return;
                  await createNotification({
                    recipientId: notifRecipient,
                    senderId: adminProfile.uid,
                    category: 'system',
                    title: notifTitle.trim(),
                    message: notifMessage.trim(),
                  });
                  setNotifTitle('');
                  setNotifMessage('');
                  onNotify('Notification sent.');
                }}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <h2 className="text-base font-bold text-slate-950">Send User / Admin Notification</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    value={notifRecipient}
                    onChange={(e) => setNotifRecipient(e.target.value)}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  >
                    <option value="SUPER_ADMIN">All Super Admins</option>
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.role})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="Notification title"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="Write announcement or action notice..."
                  className="w-full p-3 rounded-xl border border-slate-200 text-xs"
                />
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Send Notification
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
                <div className="p-4 font-bold text-sm text-slate-950">
                  Admin Alerts ({notifications.length})
                </div>
                {notifications.slice(0, 20).map((n) => (
                  <div key={n.id} className="p-4 text-xs">
                    <p className="font-bold text-slate-900">{n.title}</p>
                    <p className="text-slate-600 mt-0.5">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SECTIONS 13–19: APP SETTINGS, LOGO/BRANDING, THEME/COLORS, HOMEPAGE LAYOUT, LOCATIONS, POLICIES & SECURITY */}
          {section === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-5">
              {/* Branding & Logo */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-600" />
                  Logo, Branding &amp; Theme Settings (No-Code Live Control)
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">App Name (English)</label>
                    <input
                      type="text"
                      value={settingsDraft.appName}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, appName: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">App Name (Amharic)</label>
                    <input
                      type="text"
                      value={settingsDraft.appNameAm}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, appNameAm: e.target.value })}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Custom Logo URL (leave empty for default EMA SVG)
                    </label>
                    <input
                      type="text"
                      value={settingsDraft.logoUrl}
                      onChange={(e) => setSettingsDraft({ ...settingsDraft, logoUrl: e.target.value })}
                      placeholder="https://... or upload logo"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                    />
                  </div>
                  <label className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{uploadingLogo ? 'Uploading...' : 'Upload Custom Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingLogo(true);
                        try {
                          const url = await uploadAdminAsset(file, 'branding');
                          setSettingsDraft((prev) => ({ ...prev, logoUrl: url }));
                        } finally {
                          setUploadingLogo(false);
                        }
                      }}
                    />
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-2">Theme Preset &amp; Primary Accent Color</label>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(THEME_PRESETS) as ThemePreset[]).map((key) => {
                      const preset = THEME_PRESETS[key];
                      const active = settingsDraft.themePreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            setSettingsDraft({
                              ...settingsDraft,
                              themePreset: key,
                              primaryColor: preset.primary,
                            })
                          }
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                            active ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/40"
                            style={{ backgroundColor: preset.primary }}
                          />
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Homepage Layout & Security Toggles */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-emerald-600" />
                  Homepage Layout &amp; Security Settings
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {(
                    [
                      ['showAdSlider', 'Show 5-Slide Advertisement Banner on Homepage'],
                      ['showFeaturedSection', 'Show Featured & Special Offers Section'],
                      ['showCategoriesBar', 'Show Quick Categories Filter Bar'],
                      ['autoModerationEnabled', 'Enable Automatic Text & Image Content Moderation'],
                    ] as const
                  ).map(([field, label]) => (
                    <label
                      key={field}
                      className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={settingsDraft[field]}
                        onChange={(e) =>
                          setSettingsDraft({ ...settingsDraft, [field]: e.target.checked })
                        }
                        className="w-4 h-4 accent-emerald-600"
                      />
                      <span className="font-semibold text-slate-800">{label}</span>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Fayda Document Retention Policy (Days, 7–365)
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={365}
                      value={settingsDraft.documentRetentionDays}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          documentRetentionDays: Number(e.target.value) || 90,
                        })
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Marketplace Policies &amp; Compliance Terms
                  </label>
                  <textarea
                    rows={3}
                    value={settingsDraft.marketplacePolicies}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, marketplacePolicies: e.target.value })
                    }
                    className="w-full p-3 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Location Management */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                <h2 className="text-base font-bold text-slate-950 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-600" />
                  Location Management ({ETHIOPIAN_CITIES.length + settingsDraft.customLocations.length} Cities)
                </h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newLocationInput}
                    onChange={(e) => setNewLocationInput(e.target.value)}
                    placeholder="Add additional Ethiopian town/city (e.g. Shashemene)"
                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newLocationInput.trim();
                      if (!clean || settingsDraft.customLocations.includes(clean)) return;
                      setSettingsDraft({
                        ...settingsDraft,
                        customLocations: [...settingsDraft.customLocations, clean].slice(0, 30),
                      });
                      setNewLocationInput('');
                    }}
                    className="px-4 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                  >
                    Add City
                  </button>
                </div>
                {settingsDraft.customLocations.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {settingsDraft.customLocations.map((loc) => (
                      <span
                        key={loc}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900"
                      >
                        {loc}
                        <button
                          type="button"
                          onClick={() =>
                            setSettingsDraft({
                              ...settingsDraft,
                              customLocations: settingsDraft.customLocations.filter((c) => c !== loc),
                            })
                          }
                          className="text-emerald-700 hover:text-red-700 font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyId === 'settings'}
                  className="min-h-[44px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {busyId === 'settings' ? 'Saving Settings...' : 'Save All App Settings Live'}
                </button>
              </div>
            </form>
          )}

          {/* IMMUTABLE ADMIN AUDIT LOGS */}
          {section === 'logs' && (
            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              <div className="p-5">
                <h2 className="text-base font-bold text-slate-950">
                  Immutable Super Admin Audit Log ({auditLogs.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every administrative moderation, verification, payment, user, and settings action is permanently logged.
                </p>
              </div>
              {auditLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No audit entries yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-950">{log.action}</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {log.targetCollection}/{log.targetId}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5">{log.details}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">By: {log.adminName}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Trash2,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  cancelPaymentIntent,
  confirmOrRejectPayment,
  deleteListingById,
  markListingAsSold,
  updateOrderStatus,
  updateSellerTelebirrPhone,
} from '../lib/firestoreService';
import { validateEthiopianPhone } from '../lib/contentModeration';
import {
  isListingPendingStatus,
  Language,
  Listing,
  Order,
  OrderStatus,
  PaymentRecord,
  UserProfile,
} from '../types/marketplace';
import { formatETB, useT } from '../i18n/translations';

interface SellerDashboardViewProps {
  profile: UserProfile;
  isAdmin: boolean;
  isVerifiedSeller: boolean;
  myListings: Listing[];
  orders: Order[];
  payments: PaymentRecord[];
  unreadCount: number;
  favoritesCount: number;
  lang: Language;
  onOpenSell: () => void;
  onOpenFaydaVerify: () => void;
  onEditListing: (listing: Listing) => void;
  onSelectListing: (listing: Listing) => void;
  onOpenMessages: () => void;
  onOpenFavorites: () => void;
  onOpenAccountSettings?: () => void;
  onRefreshProfile: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type SellerTab = 'overview' | 'products' | 'orders' | 'payments';

export const SellerDashboardView: React.FC<SellerDashboardViewProps> = ({
  profile,
  isAdmin,
  isVerifiedSeller,
  myListings,
  orders,
  payments,
  unreadCount,
  favoritesCount,
  lang,
  onOpenSell,
  onOpenFaydaVerify,
  onEditListing,
  onSelectListing,
  onOpenMessages,
  onOpenFavorites,
  onOpenAccountSettings,
  onRefreshProfile,
  onNotify,
}) => {
  const t = useT(lang);
  const [activeTab, setActiveTab] = useState<SellerTab>('overview');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  // Telebirr phone number management
  const [telebirrInput, setTelebirrInput] = useState(profile.telebirrPhone || '');
  const [savingTelebirr, setSavingTelebirr] = useState(false);
  const [telebirrError, setTelebirrError] = useState<string | null>(null);

  const sellerOrders = useMemo(
    () => orders.filter((o) => o.sellerId === profile.uid),
    [orders, profile.uid]
  );

  const incomingPayments = useMemo(
    () => payments.filter((p) => p.sellerId === profile.uid),
    [payments, profile.uid]
  );

  const pendingPaymentsCount = useMemo(
    () =>
      incomingPayments.filter(
        (p) => p.status === 'awaiting_confirmation' || p.status === 'pending'
      ).length,
    [incomingPayments]
  );

  const stats = useMemo(() => {
    const active = myListings.filter((l) => l.status === 'approved');
    const pendingReview = myListings.filter((l) => isListingPendingStatus(l.status));
    const totalViews = myListings.reduce((sum, l) => sum + (l.viewsCount || 0), 0);
    const confirmedSalesETB = incomingPayments
      .filter((p) => p.status === 'confirmed')
      .reduce((sum, p) => sum + (p.amountETB || 0), 0);
    return {
      activeCount: active.length,
      pendingReviewCount: pendingReview.length,
      totalViews,
      ordersCount: sellerOrders.length,
      confirmedSalesETB,
    };
  }, [myListings, incomingPayments, sellerOrders]);

  const effectiveFaydaStatus = isAdmin ? 'verified' : profile.faydaStatus;

  const handleDelete = async (item: Listing) => {
    // Strict owner-only deletion check
    if (item.sellerId !== profile.uid && !isAdmin) {
      onNotify('You can only delete your own listings.');
      return;
    }
    setBusyId(item.id);
    try {
      await deleteListingById(item.id);
      setConfirmDeleteId(null);
      onNotify(lang === 'am' ? 'ማስታወቂያው ተሰርዟል።' : 'Listing deleted.');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkSold = async (id: string) => {
    setBusyId(id);
    try {
      await markListingAsSold(id);
      onNotify(lang === 'am' ? 'እንደተሸጠ ተመዝግቧል።' : 'Listing marked as sold.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTelebirr = async (e: React.FormEvent) => {
    e.preventDefault();
    setTelebirrError(null);
    const check = validateEthiopianPhone(telebirrInput);
    if (!check.valid) {
      setTelebirrError(
        lang === 'am'
          ? 'እባክዎ ትክክለኛ የኢትዮጵያ የቴሌብር ቁጥር ያስገቡ (ለምሳሌ +251 911 234 567)።'
          : 'Enter a valid Ethiopian Telebirr phone number (e.g. +251 911 234 567 or 0911234567).'
      );
      return;
    }
    setSavingTelebirr(true);
    try {
      await updateSellerTelebirrPhone(profile, check.normalized);
      setTelebirrInput(check.normalized);
      await onRefreshProfile();
      onNotify(
        lang === 'am'
          ? 'የቴሌብር ስልክ ቁጥርዎ ተቀምጧል።'
          : 'Seller Telebirr phone number saved successfully.'
      );
    } catch (err) {
      setTelebirrError(err instanceof Error ? err.message : 'Unable to save Telebirr number.');
    } finally {
      setSavingTelebirr(false);
    }
  };

  const handlePaymentDecision = async (
    payment: PaymentRecord,
    decision: 'confirmed' | 'rejected'
  ) => {
    setBusyId(payment.id);
    try {
      await confirmOrRejectPayment(payment, decision, profile, isAdmin);
      onNotify(
        decision === 'confirmed'
          ? lang === 'am'
            ? 'የቴሌብር ክፍያው ተረጋግጧል።'
            : 'Telebirr payment confirmed.'
          : lang === 'am'
            ? 'የክፍያ ማረጋገጫው ውድቅ ተደርጓል።'
            : 'Payment reference rejected.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update payment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderProgress = async (order: Order, nextStatus: OrderStatus) => {
    setBusyId(order.id);
    try {
      await updateOrderStatus(order, nextStatus, profile, isAdmin);
      onNotify(
        lang === 'am'
          ? `የትዕዛዝ ሁኔታ ወደ ${nextStatus} ተቀይሯል።`
          : `Order status updated to ${nextStatus}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelPayment = async (paymentId: string) => {
    setBusyId(paymentId);
    try {
      await cancelPaymentIntent(paymentId);
      onNotify(lang === 'am' ? 'የክፍያ ጥያቄው ተሰርዟል።' : 'Payment cancelled.');
    } finally {
      setBusyId(null);
    }
  };

  const renderListingStatusBadge = (status: Listing['status']) => {
    if (status === 'approved') {
      return <span className="font-bold text-emerald-700">{t('approved')}</span>;
    }
    if (status === 'flagged' || status === 'FLAGGED') {
      return (
        <span className="font-bold text-orange-700">
          {lang === 'am' ? 'በAI ተጠቁሟል (FLAGGED)' : 'FLAGGED (AI Review)'}
        </span>
      );
    }
    if (isListingPendingStatus(status)) {
      return (
        <span className="font-bold text-amber-700">
          {lang === 'am' ? 'በግምገማ ላይ (PENDING_REVIEW)' : 'PENDING REVIEW'}
        </span>
      );
    }
    if (status === 'corrections_requested') {
      return (
        <span className="font-bold text-orange-700">
          {lang === 'am' ? 'ማስተካከያ ተጠይቋል' : 'CORRECTIONS REQUESTED'}
        </span>
      );
    }
    if (status === 'hidden') {
      return <span className="font-bold text-slate-500">HIDDEN</span>;
    }
    if (status === 'sold') {
      return <span className="font-bold text-slate-600">{t('sold')}</span>;
    }
    return (
      <span className="font-bold text-rose-700">
        {status === 'rejected' ? t('rejected') : t('removed')}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Fayda Verified Seller Status Strip */}
      <div
        className={`rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          effectiveFaydaStatus === 'verified'
            ? 'border-emerald-200 bg-emerald-50/70'
            : effectiveFaydaStatus === 'pending'
              ? 'border-amber-200 bg-amber-50/70'
              : 'border-slate-200 bg-slate-50'
        }`}
      >
        <div className="flex items-start gap-3">
          {effectiveFaydaStatus === 'verified' ? (
            <BadgeCheck className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
          ) : effectiveFaydaStatus === 'pending' ? (
            <Clock className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
          ) : effectiveFaydaStatus === 'failed' ? (
            <XCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-6 h-6 text-slate-600 shrink-0 mt-0.5" />
          )}

          <div>
            <div className="text-sm font-bold text-slate-950">
              {effectiveFaydaStatus === 'verified'
                ? t('verifiedSellerBadge')
                : effectiveFaydaStatus === 'pending'
                  ? t('faydaStatusPending')
                  : effectiveFaydaStatus === 'failed'
                    ? t('faydaStatusFailed')
                    : t('faydaStatusNotVerified')}
            </div>
            <p className="text-xs text-slate-700 mt-0.5">
              {effectiveFaydaStatus === 'verified'
                ? t('faydaVerifiedBanner')
                : effectiveFaydaStatus === 'pending'
                  ? t('faydaPendingBanner')
                  : t('faydaSellGateError')}
            </p>
            {profile.faydaTransactionRef && (
              <div className="text-[11px] font-mono text-slate-500 mt-1">
                Ref: {profile.faydaTransactionRef}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenAccountSettings && (
            <button
              type="button"
              onClick={onOpenAccountSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              {lang === 'am' ? 'የመለያ ቅንብሮች' : 'Account Settings'}
            </button>
          )}
          {isVerifiedSeller ? (
            <button
              type="button"
              onClick={onOpenSell}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {lang === 'am' ? 'አዲስ ምርት ጨምር' : 'Add Product'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenFaydaVerify}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              {effectiveFaydaStatus === 'pending'
                ? lang === 'am'
                  ? 'ሁኔታ ይመልከቱ'
                  : 'View Status'
                : t('faydaVerifyBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Seller Sub-Navigation */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 w-fit">
        {(
          [
            ['overview', lang === 'am' ? 'አጠቃላይ እይታ' : 'Overview'],
            ['products', `${lang === 'am' ? 'ምርቶቼ' : 'My Products'} (${myListings.length})`],
            ['orders', `${lang === 'am' ? 'ትዕዛዞች' : 'Orders'} (${sellerOrders.length})`],
            [
              'payments',
              `${lang === 'am' ? 'ቴሌብር እና ሽያጭ' : 'Telebirr & Payments'}${pendingPaymentsCount > 0 ? ` (${pendingPaymentsCount})` : ''}`,
            ],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === key
                ? 'bg-white text-slate-950 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500 font-medium">{t('statActiveListings')}</div>
              <div className="text-2xl font-bold text-slate-950 tabular-nums mt-1">
                {stats.activeCount}
              </div>
              {stats.pendingReviewCount > 0 && (
                <div className="text-[11px] font-semibold text-amber-700 mt-1">
                  +{stats.pendingReviewCount} pending review
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500 font-medium">{t('statTotalViews')}</div>
              <div className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {stats.totalViews}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500 font-medium">
                {lang === 'am' ? 'የደንበኛ ትዕዛዞች' : 'Customer Orders'}
              </div>
              <div className="text-2xl font-bold text-slate-950 tabular-nums mt-1">
                {stats.ordersCount}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500 font-medium">
                {lang === 'am' ? 'የተረጋገጠ ሽያጭ' : 'Confirmed Sales'}
              </div>
              <div className="text-xl font-bold text-emerald-700 tabular-nums mt-1 truncate">
                {formatETB(stats.confirmedSalesETB, lang)}
              </div>
            </div>
          </div>

          {/* Telebirr Quick Setup Card */}
          <form
            onSubmit={handleSaveTelebirr}
            className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
              <Smartphone className="w-4 h-4 text-emerald-700" />
              <span>
                {lang === 'am'
                  ? 'የእርስዎ የቴሌብር መቀበያ ስልክ ቁጥር'
                  : 'My Telebirr Payment Phone Number'}
              </span>
            </div>
            <p className="text-xs text-emerald-900">
              {lang === 'am'
                ? 'ገዢዎች ክፍያ ሲፈጽሙ ይህ ስልክ ቁጥር ይታያቸዋል። የቴሌብር ፒን ወይም ሚስጥር ቁጥር በፍጹም አያስገቡ።'
                : 'Displayed to buyers when they choose Pay with Telebirr on your products. Never enter a PIN or password.'}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="tel"
                value={telebirrInput}
                onChange={(e) => setTelebirrInput(e.target.value)}
                placeholder="+251 911 234 567"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-emerald-300 bg-white text-sm font-mono text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
              />
              <button
                type="submit"
                disabled={savingTelebirr}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                {savingTelebirr && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{lang === 'am' ? 'ቁጥር አስቀምጥ' : 'Save Telebirr Number'}</span>
              </button>
            </div>
            {telebirrError && (
              <div className="text-xs text-rose-700 font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>{telebirrError}</span>
              </div>
            )}
          </form>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenMessages}
              className="rounded-xl border border-slate-200 bg-white hover:border-emerald-300 px-4 py-3 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                {lang === 'am' ? 'የደንበኛ መልዕክቶች' : 'Customer Messages'}
              </span>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-emerald-600 text-white text-xs font-bold px-2 py-0.5 tabular-nums">
                  {unreadCount}
                </span>
              ) : (
                <span className="text-xs text-slate-400">→</span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenFavorites}
              className="rounded-xl border border-slate-200 bg-white hover:border-emerald-300 px-4 py-3 flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-900">
                <Heart className="w-4 h-4 text-rose-500" />
                {t('navFavorites')}
              </span>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                {favoritesCount}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* TAB: MY PRODUCTS (STRICT OWN-PRODUCT MANAGEMENT) */}
      {(activeTab === 'overview' || activeTab === 'products') && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-950">
              {t('myListings')} ({myListings.length})
            </h3>
            <button
              type="button"
              onClick={onOpenSell}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {lang === 'am' ? 'አዲስ ምርት ጨምር' : 'Add Product'}
            </button>
          </div>

          {myListings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
              <Package className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">{t('noMyListingsYet')}</p>
              <button
                type="button"
                onClick={onOpenSell}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t('postFirstListing')}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {myListings.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center gap-4"
                >
                  {item.images[0] && !failedImgs[item.id] ? (
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImgs((prev) => ({ ...prev, [item.id]: true }))}
                      onClick={() => onSelectListing(item)}
                      className="w-full sm:w-24 h-36 sm:h-20 rounded-xl object-cover bg-slate-100 cursor-pointer shrink-0"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectListing(item)}
                      className="w-full sm:w-24 h-36 sm:h-20 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 cursor-pointer shrink-0"
                      aria-label={item.title}
                    >
                      <Package className="w-6 h-6" />
                    </button>
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {renderListingStatusBadge(item.status)}
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{item.city}</span>
                      <span className="text-slate-300">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-600 tabular-nums">
                        <Eye className="w-3.5 h-3.5 text-slate-400" />
                        {item.viewsCount || 0} {t('viewsLabel')}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectListing(item)}
                      className="text-left text-sm font-bold text-slate-900 hover:text-emerald-700 truncate block w-full mt-1 cursor-pointer"
                    >
                      {item.title}
                    </button>
                    <div className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">
                      {formatETB(item.price, lang)}
                    </div>
                    {item.rejectionReason && (
                      <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 mt-1.5">
                        Admin Note: {item.rejectionReason}
                      </div>
                    )}
                  </div>

                  {/* Strictly owner-only Edit & Delete controls */}
                  {item.sellerId === profile.uid && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => onEditListing(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {t('edit')}
                        </button>
                      )}
                      {item.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleMarkSold(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t('markSold')}
                        </button>
                      )}

                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={() => handleDelete(item)}
                            className="rounded-lg bg-rose-600 text-white px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            {t('delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                          >
                            {t('cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t('delete')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: CUSTOMER ORDERS */}
      {activeTab === 'orders' && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-emerald-700" />
            {lang === 'am' ? 'የደንበኛ ትዕዛዞች' : 'Incoming Customer Orders'} ({sellerOrders.length})
          </h3>
          {sellerOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              {lang === 'am'
                ? 'እስካሁን ከገዢዎች የመጣ ትዕዛዝ የለም።'
                : 'No incoming customer orders yet.'}
            </div>
          ) : (
            sellerOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono text-slate-400">#{order.id.slice(-8)}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold uppercase text-[10px]">
                      {order.status}
                    </span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {formatETB(order.totalETB, lang)}
                    </span>
                    <span className="text-slate-500">Qty: {order.quantity}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-950 mt-1">{order.listingTitle}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Buyer: {order.buyerName} {order.buyerPhone ? `(${order.buyerPhone})` : ''} ·{' '}
                    {order.deliveryCity}
                  </div>
                  {order.buyerNote && (
                    <div className="text-xs text-slate-600 mt-1">Note: {order.buyerNote}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {order.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleOrderProgress(order, 'confirmed')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() => handleOrderProgress(order, 'cancelled')}
                        className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                  {order.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleOrderProgress(order, 'processing')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      Mark Processing
                    </button>
                  )}
                  {(order.status === 'confirmed' || order.status === 'processing') && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => handleOrderProgress(order, 'delivered')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Delivered
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB: TELEBIRR PAYMENTS & CONFIRMATION */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-950 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-700" />
              {lang === 'am' ? 'የቴሌብር ክፍያ ማረጋገጫዎች' : 'Telebirr Payment Confirmations'} (
              {payments.length})
            </h3>
          </div>

          {payments.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              {t('noPaymentsYet')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {payments.map((pay) => {
                const isSellerOnPay = pay.sellerId === profile.uid;
                const canReview =
                  (isSellerOnPay || isAdmin) &&
                  (pay.status === 'awaiting_confirmation' ||
                    pay.status === 'pending' ||
                    pay.status === 'awaiting_provider');

                return (
                  <div
                    key={pay.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-slate-900 uppercase">
                          {pay.provider === 'telebirr' ? t('paymentTelebirr') : t('paymentCbeBirr')}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono font-bold text-slate-800">
                          {pay.referenceCode}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span
                          className={`font-bold uppercase text-[11px] ${
                            pay.status === 'confirmed'
                              ? 'text-emerald-700'
                              : pay.status === 'rejected' || pay.status === 'failed'
                                ? 'text-rose-700'
                                : pay.status === 'cancelled'
                                  ? 'text-slate-500'
                                  : 'text-amber-700'
                          }`}
                        >
                          {pay.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 truncate mt-1">
                        {pay.listingTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {isSellerOnPay ? `From Buyer: ${pay.buyerName}` : `To Seller: ${pay.sellerName}`}
                        {pay.sellerTelebirrPhone ? ` · Telebirr: ${pay.sellerTelebirrPhone}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-1">{pay.providerNotice}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="text-sm font-extrabold text-emerald-700 tabular-nums mr-1">
                        {formatETB(pay.amountETB, lang)}
                      </div>

                      {canReview && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === pay.id}
                            onClick={() => handlePaymentDecision(pay, 'confirmed')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {lang === 'am' ? 'ክፍያ አረጋግጥ' : 'Confirm Paid'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === pay.id}
                            onClick={() => handlePaymentDecision(pay, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {lang === 'am' ? 'ውድቅ አድርግ' : 'Reject'}
                          </button>
                        </>
                      )}

                      {!isSellerOnPay &&
                        (pay.status === 'pending' ||
                          pay.status === 'awaiting_confirmation' ||
                          pay.status === 'awaiting_provider') && (
                          <button
                            type="button"
                            disabled={busyId === pay.id}
                            onClick={() => handleCancelPayment(pay.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            {t('cancelPaymentIntent')}
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

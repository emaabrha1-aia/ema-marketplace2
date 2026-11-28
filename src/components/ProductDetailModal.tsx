import React, { useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  Category,
  Language,
  Listing,
  Order,
  UserPrivateInfo,
  UserProfile,
} from '../types/marketplace';
import { ETHIOPIAN_CITIES } from '../data/ethiopia';
import { formatETB, useT } from '../i18n/translations';
import { createOrder, incrementListingViews } from '../lib/firestoreService';
import { CategoryIcon } from './CategoryIcon';

interface ProductDetailModalProps {
  listing: Listing;
  category?: Category;
  lang: Language;
  isFavorite: boolean;
  isOwner: boolean;
  isSignedIn: boolean;
  buyerProfile: UserProfile | null;
  buyerPrivateInfo: UserPrivateInfo | null;
  onClose: () => void;
  onToggleFavorite: (listing: Listing) => void;
  onStartChat: (listing: Listing) => void;
  onOpenPayment: (listing: Listing, order?: Order) => void;
  onOpenReport: (listing: Listing) => void;
  onRequireAuth: () => void;
  onViewOnMap?: (listing: Listing) => void;
  onOpenOrders?: () => void;
  onNotify?: (msg: string) => void;
  onEditListing?: (listing: Listing) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  listing,
  category,
  lang,
  isFavorite,
  isOwner,
  isSignedIn,
  buyerProfile,
  buyerPrivateInfo,
  onClose,
  onToggleFavorite,
  onStartChat,
  onOpenPayment,
  onOpenReport,
  onRequireAuth,
  onViewOnMap,
  onOpenOrders,
  onNotify,
  onEditListing,
}) => {
  const t = useT(lang);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const [imgFailed, setImgFailed] = useState<Record<number, boolean>>({});
  const countedRef = useRef<string | null>(null);

  // Place Order inline drawer state
  const [orderOpen, setOrderOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [deliveryCity, setDeliveryCity] = useState(buyerProfile?.city || listing.city || 'Addis Ababa');
  const [buyerPhone, setBuyerPhone] = useState(buyerPrivateInfo?.phone || '');
  const [buyerNote, setBuyerNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (isSignedIn && !isOwner && listing.status === 'approved' && countedRef.current !== listing.id) {
      countedRef.current = listing.id;
      void incrementListingViews(listing);
    }
  }, [listing.id, listing.status, isSignedIn, isOwner]);

  const images = listing.images?.length ? listing.images : [];
  const hasDiscount = listing.isSpecialOffer && listing.originalPrice > listing.price;
  const categoryName = category ? (lang === 'am' ? category.nameAm : category.nameEn) : listing.categoryId;

  const conditionLabel =
    listing.condition === 'new'
      ? t('conditionNew')
      : listing.condition === 'refurbished'
        ? t('conditionRefurbished')
        : listing.condition === 'service'
          ? t('conditionService')
          : t('conditionUsed');

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?item=${encodeURIComponent(listing.id)}`;
    const shareData = {
      title: `${listing.title} — EMA (እማ)`,
      text: `${listing.title} (${formatETB(listing.price, lang)}) in ${listing.city}`,
      url: shareUrl,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } catch {
        // ignore clipboard denial
      }
    }
  };

  const handleOpenOrderForm = () => {
    if (!isSignedIn || !buyerProfile) {
      onRequireAuth();
      return;
    }
    setOrderError(null);
    setOrderOpen(true);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerProfile) {
      onRequireAuth();
      return;
    }
    setPlacingOrder(true);
    setOrderError(null);
    try {
      const created = await createOrder({
        listing,
        buyer: buyerProfile,
        buyerPhone: buyerPhone.trim() || buyerPrivateInfo?.phone || '',
        quantity,
        deliveryCity,
        buyerNote: buyerNote.trim(),
      });
      setPlacedOrder(created);
      onNotify?.(
        lang === 'am'
          ? 'ትዕዛዝዎ በተሳካ ሁኔታ ተመዝግቧል። አሁን በቴሌብር መክፈል ይችላሉ።'
          : 'Order placed successfully! You can now pay with Telebirr or track it in Orders.'
      );
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-xs md:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={listing.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[94vh] bg-white rounded-t-3xl md:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200"
      >
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 truncate">
            <span>{categoryName}</span>
            <span aria-hidden="true">·</span>
            <span>{conditionLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{listing.city}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Share2 className="w-4 h-4" />}
              <span>{copied ? t('linkCopied') : t('shareListing')}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(listing)}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition-colors cursor-pointer"
              aria-label={isFavorite ? t('savedFavorite') : t('saveFavorite')}
            >
              <Heart
                className={`w-5 h-5 ${isFavorite ? 'fill-emerald-600 text-emerald-600' : 'text-slate-700'}`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 inline-flex items-center justify-center transition-colors cursor-pointer"
              aria-label={t('close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Two-Column PDP Body */}
        <div className="flex-1 overflow-y-auto p-5 md:p-7">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Left Column: Multi-Photo Gallery */}
            <div className="lg:col-span-7 space-y-3">
              <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/80">
                {images[activeIdx] && !imgFailed[activeIdx] ? (
                  <img
                    src={images[activeIdx]}
                    alt={`${listing.title} - photo ${activeIdx + 1}`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed((prev) => ({ ...prev, [activeIdx]: true }))}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50 p-6 text-center">
                    <CategoryIcon name={category?.icon || 'Package'} className="w-10 h-10 text-emerald-700/70 mb-2" />
                    <span className="text-sm font-medium text-slate-500">{listing.title}</span>
                  </div>
                )}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActiveIdx((i) => (i - 1 + images.length) % images.length)}
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveIdx((i) => (i + 1) % images.length)}
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-slate-900 shadow-sm flex items-center justify-center hover:bg-white cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>

              {/* Thumbnail Strip */}
              {images.length > 1 && (
                <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {images.map((url, idx) => (
                    <button
                      key={`${url.slice(0, 32)}_${idx}`}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                        idx === activeIdx
                          ? 'border-emerald-600 ring-2 ring-emerald-600/20'
                          : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={url}
                        alt={`Thumbnail ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {/* Description */}
              <div className="pt-4 border-t border-slate-200/80">
                <h3 className="text-sm font-bold text-slate-900">{t('descLabel')}</h3>
                <p className="mt-2.5 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {listing.description}
                </p>
              </div>
            </div>

            {/* Right Column: Contiguous Purchase, Order & Seller Contact Module */}
            <div className="lg:col-span-5 space-y-5">
              <div className="p-5 rounded-2xl border border-slate-200 bg-white space-y-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 leading-snug">
                    {listing.title}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>
                        {listing.subCity ? `${listing.subCity}, ${listing.city}` : listing.city}
                        {listing.region && listing.region !== listing.city ? ` (${listing.region})` : ''}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{conditionLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      {listing.viewsCount || 0} {t('viewsLabel')}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-2xl sm:text-3xl font-extrabold text-slate-950 tabular-nums">
                      {formatETB(listing.price, lang)}
                    </span>
                    {hasDiscount && (
                      <span className="text-sm text-slate-400 line-through tabular-nums">
                        {formatETB(listing.originalPrice, lang)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs font-medium text-emerald-700">
                    {listing.negotiable ? t('negotiable') : t('fixedPrice')}
                  </p>
                </div>

                {/* Seller Profile & Telebirr Info */}
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {listing.sellerPhoto ? (
                        <img
                          src={listing.sellerPhoto}
                          alt={listing.sellerName}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                          <UserIcon className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-slate-900 truncate">{listing.sellerName}</p>
                          {listing.sellerVerified && (
                            <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </div>
                        <p
                          className={`text-xs ${
                            listing.sellerVerified ? 'text-emerald-700 font-semibold' : 'text-slate-500'
                          }`}
                        >
                          {listing.sellerVerified ? t('verifiedSellerBadge') : t('memberSince')}
                        </p>
                      </div>
                    </div>

                    {onViewOnMap && (
                      <button
                        type="button"
                        onClick={() => onViewOnMap(listing)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{lang === 'am' ? 'በካርታ ይዩ' : 'Map'}</span>
                      </button>
                    )}
                  </div>

                  {listing.sellerTelebirrPhone && (
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                        <Smartphone className="w-3.5 h-3.5 text-emerald-700" />
                        Telebirr:
                      </span>
                      <span className="font-mono font-bold text-slate-950 tabular-nums">
                        {listing.sellerTelebirrPhone}
                      </span>
                    </div>
                  )}
                </div>

                {/* Action CTAs */}
                {isOwner ? (
                  <div className="pt-2">
                    {onEditListing && (
                      <button
                        type="button"
                        onClick={() => onEditListing(listing)}
                        className="w-full min-h-[48px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {t('editListingTitle')}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="pt-2 space-y-2.5">
                    {listing.price > 0 && !orderOpen && !placedOrder && (
                      <button
                        type="button"
                        onClick={handleOpenOrderForm}
                        className="w-full min-h-[48px] rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4" />
                        <span>{lang === 'am' ? 'ትዕዛዝ ያስቀምጡ' : 'Place Order'}</span>
                      </button>
                    )}

                    {/* Inline Order Placement Drawer */}
                    {orderOpen && !placedOrder && (
                      <form
                        onSubmit={handlePlaceOrder}
                        className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-950">
                            {lang === 'am' ? 'የትዕዛዝ ዝርዝር' : 'Order Details'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setOrderOpen(false)}
                            className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            {t('cancel')}
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              {lang === 'am' ? 'ብዛት' : 'Quantity'}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={quantity}
                              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              {lang === 'am' ? 'የማድረሻ ከተማ' : 'Delivery City'}
                            </label>
                            <select
                              value={deliveryCity}
                              onChange={(e) => setDeliveryCity(e.target.value)}
                              className="w-full min-h-[38px] px-2 rounded-lg border border-slate-300 bg-white text-xs"
                            >
                              {ETHIOPIAN_CITIES.map((c) => (
                                <option key={c.nameEn} value={c.nameEn}>
                                  {c.nameEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            {lang === 'am' ? 'ስልክ ቁጥርዎ' : 'Your Phone Number'}
                          </label>
                          <input
                            type="tel"
                            value={buyerPhone}
                            onChange={(e) => setBuyerPhone(e.target.value)}
                            placeholder="+251 911 000 000"
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs tabular-nums"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            {lang === 'am' ? 'ማስታወሻ (አማራጭ)' : 'Note to Seller (Optional)'}
                          </label>
                          <input
                            type="text"
                            maxLength={250}
                            value={buyerNote}
                            onChange={(e) => setBuyerNote(e.target.value)}
                            placeholder={lang === 'am' ? 'የመገናኛ ቦታ ወይም ሰዓት...' : 'Preferred meeting area or time...'}
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs font-bold text-slate-900 pt-1 border-t border-emerald-200/70">
                          <span>{lang === 'am' ? 'ጠቅላላ ዋጋ' : 'Total'}</span>
                          <span className="text-emerald-700 tabular-nums">
                            {formatETB(listing.price * quantity, lang)}
                          </span>
                        </div>

                        {orderError && (
                          <div className="text-[11px] text-rose-700 font-semibold">{orderError}</div>
                        )}

                        <button
                          type="submit"
                          disabled={placingOrder}
                          className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                        >
                          {placingOrder
                            ? t('loading')
                            : lang === 'am'
                              ? 'ትዕዛዝ አረጋግጥ'
                              : 'Confirm Order'}
                        </button>
                      </form>
                    )}

                    {/* Placed Order Success Box */}
                    {placedOrder && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>
                            {lang === 'am' ? 'ትዕዛዝ ተመዝግቧል' : 'Order Placed'} (#{placedOrder.id.slice(-6)})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenPayment(listing, placedOrder)}
                            className="flex-1 min-h-[40px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>{lang === 'am' ? 'በቴሌብር ይክፈሉ' : 'Pay with Telebirr'}</span>
                          </button>
                          {onOpenOrders && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenOrders();
                              }}
                              className="min-h-[40px] px-3 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                            >
                              {lang === 'am' ? 'ትዕዛዞቼ' : 'My Orders'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {listing.price > 0 && !placedOrder && (
                      <button
                        type="button"
                        onClick={() => onOpenPayment(listing)}
                        className="w-full min-h-[46px] rounded-xl border border-emerald-600 text-emerald-800 bg-emerald-50/70 hover:bg-emerald-100 text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>{lang === 'am' ? 'በቴሌብር ይክፈሉ' : 'Pay with Telebirr'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onStartChat(listing)}
                      className="w-full min-h-[46px] rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-400" />
                      <span>{t('chatSeller')}</span>
                    </button>

                    {listing.showPhone && listing.sellerPhone ? (
                      <a
                        href={`tel:${listing.sellerPhone.replace(/[^+\d]/g, '')}`}
                        className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2 tabular-nums"
                      >
                        <Phone className="w-4 h-4 text-emerald-600" />
                        <span>
                          {t('callSeller')} · {listing.sellerPhone}
                        </span>
                      </a>
                    ) : (
                      <div className="w-full min-h-[42px] rounded-xl bg-slate-50 border border-slate-200 px-3 text-xs font-medium text-slate-600 flex items-center justify-center gap-2">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{t('phoneHidden')}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Safety Tips & Report Listing */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <ShieldAlert className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{t('safetyTipsTitle')}</span>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                  <li>1. {t('safetyTip1')}</li>
                  <li>2. {t('safetyTip2')}</li>
                  <li>3. {t('safetyTip3')}</li>
                </ul>
                {!isOwner && (
                  <button
                    type="button"
                    onClick={() => onOpenReport(listing)}
                    className="pt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800 cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>{t('reportListing')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

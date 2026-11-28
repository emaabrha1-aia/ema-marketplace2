import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Landmark,
  Phone,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  getSellerTelebirrPhoneByUid,
  submitTelebirrPhonePayment,
} from '../lib/firestoreService';
import {
  Language,
  Listing,
  PaymentProvider,
  PaymentRecord,
  UserProfile,
} from '../types/marketplace';
import { formatETB, useT } from '../i18n/translations';

interface PaymentModalProps {
  listing: Listing;
  buyer: UserProfile;
  lang: Language;
  orderId?: string;
  amountETB?: number;
  onClose: () => void;
  onCreated: (msg: string) => void;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  listing,
  buyer,
  lang,
  orderId,
  amountETB,
  onClose,
  onCreated,
}) => {
  const t = useT(lang);
  const [provider, setProvider] = useState<PaymentProvider>('telebirr');
  const [sellerTelebirr, setSellerTelebirr] = useState<string>(
    listing.sellerTelebirrPhone || ''
  );
  const [loadingPhone, setLoadingPhone] = useState(!listing.sellerTelebirrPhone);
  const [buyerReference, setBuyerReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRecord, setCreatedRecord] = useState<PaymentRecord | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const payableAmount = amountETB ?? listing.price;

  useEffect(() => {
    let active = true;
    if (!listing.sellerTelebirrPhone) {
      setLoadingPhone(true);
      getSellerTelebirrPhoneByUid(listing.sellerId)
        .then((phone) => {
          if (active) setSellerTelebirr(phone || listing.sellerPhone || '');
        })
        .catch(() => {
          if (active) setSellerTelebirr(listing.sellerPhone || '');
        })
        .finally(() => {
          if (active) setLoadingPhone(false);
        });
    } else {
      setLoadingPhone(false);
    }
    return () => {
      active = false;
    };
  }, [listing.sellerId, listing.sellerTelebirrPhone, listing.sellerPhone]);

  const handleCopySellerPhone = async () => {
    if (!sellerTelebirr) return;
    try {
      await navigator.clipboard.writeText(sellerTelebirr);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyRef = async () => {
    if (!createdRecord) return;
    try {
      await navigator.clipboard.writeText(createdRecord.referenceCode);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (buyer.uid === listing.sellerId) {
      setError(
        lang === 'am'
          ? 'በራስዎ ማስታወቂያ ላይ ክፍያ መላክ አይችሉም።'
          : 'You cannot submit a payment on your own listing.'
      );
      return;
    }

    const cleanRef = buyerReference.trim();
    if (cleanRef.length < 4) {
      setError(
        lang === 'am'
          ? 'እባክዎ ከቴሌብር/ባንክ ያገኙትን የግብይት መለያ ቁጥር (ቢያንስ 4 ፊደላት) ያስገቡ።'
          : 'Please enter the transaction reference number from your Telebirr / transfer SMS receipt (at least 4 characters).'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const rec = await submitTelebirrPhonePayment({
        listing,
        buyer,
        sellerTelebirrPhone: sellerTelebirr || 'Seller phone via chat',
        buyerReference: cleanRef,
        provider,
        orderId,
        amountETB: payableAmount,
      });
      setCreatedRecord(rec);
      onCreated(
        lang === 'am'
          ? `የክፍያ ማረጋገጫ ቀርቧል (${rec.referenceCode}) — የሻጭ ወይም የአስተዳዳሪ ማረጋገጫ በመጠባበቅ ላይ።`
          : `Payment reference submitted (${rec.referenceCode}) — awaiting Seller or Super Admin confirmation.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit payment confirmation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="bg-white rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[92vh] shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-emerald-700" />
            <h2 className="text-base font-bold text-slate-950">
              {lang === 'am' ? 'በቴሌብር ክፍያ ይፈጽሙ' : 'Pay with Telebirr'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Product & Amount Summary */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{listing.title}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {lang === 'am' ? 'ሻጭ፡' : 'Seller:'} {listing.sellerName}
                {orderId ? ` · Order #${orderId.slice(-6)}` : ''}
              </div>
            </div>
            <div className="text-base font-extrabold text-emerald-700 tabular-nums shrink-0">
              {formatETB(payableAmount, lang)}
            </div>
          </div>

          {!createdRecord ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Provider Switch */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setProvider('telebirr')}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    provider === 'telebirr'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Smartphone className="w-4 h-4 text-emerald-700" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Ethio Telecom
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-950 mt-1.5">
                    {t('paymentTelebirr')}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setProvider('cbe_birr')}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    provider === 'cbe_birr'
                      ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Landmark className="w-4 h-4 text-slate-800" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      CBE
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-950 mt-1.5">
                    {t('paymentCbeBirr')}
                  </div>
                </button>
              </div>

              {/* Seller Telebirr Number Display */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    {lang === 'am' ? 'የሻጩ ቴሌብር ስልክ ቁጥር' : "Seller's Telebirr Phone Number"}
                  </span>
                  {sellerTelebirr && (
                    <button
                      type="button"
                      onClick={handleCopySellerPhone}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      {copiedPhone ? (
                        <Check className="w-3 h-3" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedPhone ? (lang === 'am' ? 'ተቀድቷል' : 'Copied') : lang === 'am' ? 'ቅዳ' : 'Copy'}
                    </button>
                  )}
                </div>

                {loadingPhone ? (
                  <div className="h-7 w-44 rounded bg-emerald-100 animate-pulse" />
                ) : sellerTelebirr ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-lg font-mono font-extrabold text-slate-950 tabular-nums">
                      {sellerTelebirr}
                    </div>
                    <a
                      href="tel:*127%23"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{lang === 'am' ? 'ቴሌብር ክፈት (*127#)' : 'Dial Telebirr (*127#)'}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                    {lang === 'am'
                      ? 'ሻጩ የቴሌብር ስልክ ቁጥሩን ገና አልመዘገበም። እባክዎ በቻት ይጠይቁትና ከላኩ በኋላ የግብይት መለያውን ያስገቡ።'
                      : 'This seller has not registered their Telebirr phone number yet. Confirm their Telebirr number in Chat before transferring.'}
                  </div>
                )}

                <ol className="text-xs text-emerald-950 space-y-1 pt-2 border-t border-emerald-200/70 list-decimal list-inside">
                  <li>
                    {lang === 'am'
                      ? `የቴሌብር መተግበሪያዎን ይክፈቱ ወይም *127# ይደውሉና ${formatETB(payableAmount, lang)} ወደ ሻጩ ስልክ ይላኩ።`
                      : `Open your official Telebirr app or dial *127# and send ${formatETB(payableAmount, lang)} to the seller's phone number above.`}
                  </li>
                  <li>
                    {lang === 'am'
                      ? 'ከቴሌብር የሚደርስዎትን የግብይት መለያ ቁጥር (Transaction ID) ከታች ያስገቡ።'
                      : 'Copy the Transaction Reference ID from your Telebirr SMS receipt and enter it below.'}
                  </li>
                  <li>
                    {lang === 'am'
                      ? 'ሻጩ ወይም የEMA አስተዳዳሪ ክፍያውን ካረጋገጡ በኋላ ሁኔታው ወደ "ተረጋግጧል" ይቀየራል።'
                      : 'Your payment stays "Awaiting Confirmation" until the Seller or EMA Super Admin verifies receipt.'}
                  </li>
                </ol>
              </div>

              {/* Security Guarantee: Never ask for PIN or OTP */}
              <div className="rounded-xl bg-slate-900 text-slate-100 p-3 flex items-start gap-2.5 text-[11px] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  {lang === 'am'
                    ? 'ደህንነት፡ EMA የቴሌብር ፒን (PIN) ወይም የማረጋገጫ ኮድ (OTP) በፍጹም አይጠይቅም። ክፍያው የሚፈጸመው በራስዎ የቴሌብር መተግበሪያ ብቻ ነው።'
                    : 'Security Notice: EMA never asks for your Telebirr PIN, password, or OTP. Complete the transfer only in your own Telebirr app.'}
                </span>
              </div>

              {/* Buyer Transaction Reference Input */}
              <div>
                <label className="block text-xs font-bold text-slate-900 mb-1.5">
                  {lang === 'am'
                    ? 'የቴሌብር የግብይት መለያ ቁጥር (Transaction Reference) *'
                    : 'Telebirr Transaction Reference Number *'}
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={120}
                  value={buyerReference}
                  onChange={(e) => setBuyerReference(e.target.value)}
                  placeholder="e.g. BHG73829104 or SMS Ref ID"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? t('loading')
                    : lang === 'am'
                      ? 'የክፍያ ማረጋገጫ ላክ'
                      : 'Submit Payment Confirmation'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                  <ShieldCheck className="w-5 h-5 text-amber-700" />
                  {lang === 'am'
                    ? 'የሻጭ/አስተዳዳሪ ማረጋገጫ በመጠባበቅ ላይ'
                    : 'Awaiting Seller / Admin Confirmation'}
                </div>
                <p className="text-xs text-amber-900 mt-1.5 leading-relaxed">
                  {createdRecord.providerNotice}
                </p>

                <div className="mt-3 pt-3 border-t border-amber-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-amber-800 font-semibold">
                      Submitted Reference
                    </div>
                    <div className="text-sm font-mono font-bold text-slate-950">
                      {createdRecord.referenceCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRef}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedRef ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed">
                {lang === 'am'
                  ? 'ሻጩ የቴሌብር ሂሳቡን አረጋግጦ ሲቀበለው ወዲያውኑ ማሳወቂያ ይደርስዎታል።'
                  : 'You will receive a notification as soon as the Seller or Super Admin verifies the transfer and confirms your payment.'}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-slate-950 hover:bg-slate-800 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
                >
                  {t('close')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

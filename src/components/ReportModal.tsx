import React, { useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Language, Listing, ReportReason, SCHEMA_LIMITS, UserProfile } from '../types/marketplace';
import { submitAccountReport, submitListingReport } from '../lib/firestoreService';
import { useT } from '../i18n/translations';

interface ReportModalProps {
  listing?: Listing | null;
  reportedAccount?: { uid: string; name: string } | null;
  reporter: UserProfile;
  lang: Language;
  onClose: () => void;
  onSubmitted: (msg: string) => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  listing,
  reportedAccount,
  reporter,
  lang,
  onClose,
  onSubmitted,
}) => {
  const t = useT(lang);
  const [reason, setReason] = useState<ReportReason>(reportedAccount ? 'harassment' : 'scam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAccountReport = Boolean(reportedAccount && !listing);

  const reasons: { value: ReportReason; label: string }[] = [
    { value: 'scam', label: t('reasonScam') },
    { value: 'prohibited', label: t('reasonProhibited') },
    { value: 'counterfeit', label: t('reasonCounterfeit') },
    { value: 'misleading', label: t('reasonMisleading') },
    { value: 'harassment', label: t('reasonHarassment') },
    { value: 'other', label: t('reasonOther') },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (details.trim().length < SCHEMA_LIMITS.REPORT_DETAILS_MIN) {
      setError('Please add at least a brief description (5+ characters).');
      return;
    }
    setSubmitting(true);
    try {
      if (isAccountReport && reportedAccount) {
        await submitAccountReport(
          reportedAccount.uid,
          reportedAccount.name,
          reporter,
          reason,
          details.trim()
        );
      } else if (listing) {
        await submitListingReport(listing, reporter, reason, details.trim());
      }
      onSubmitted(t('reportSubmitted'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2 text-rose-700">
            <AlertTriangle className="w-5 h-5" />
            <h3 className="font-display text-base font-bold text-slate-950">
              {isAccountReport ? t('reportAccountTitle') : t('reportTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 line-clamp-2 font-medium">
            {isAccountReport ? reportedAccount?.name : listing?.title}
          </p>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 text-rose-800 text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              {t('reportReasonLabel')}
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value as ReportReason)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
            >
              {reasons.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1.5">
              {t('reportDetailsLabel')}
            </label>
            <textarea
              required
              rows={3}
              minLength={SCHEMA_LIMITS.REPORT_DETAILS_MIN}
              maxLength={SCHEMA_LIMITS.REPORT_DETAILS_MAX}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t('reportDetailsPlaceholder')}
              className="w-full p-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{t('submitReport')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

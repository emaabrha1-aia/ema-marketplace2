import React from 'react';
import {
  CheckCircle2,
  CreditCard,
  Database,
  HardDrive,
  KeyRound,
  MapPin,
  ShieldCheck,
  X,
} from 'lucide-react';
import { firebaseConfig } from '../lib/firebase';
import { Language } from '../types/marketplace';
import { useT } from '../i18n/translations';

interface FirebaseSetupModalProps {
  lang: Language;
  onClose: () => void;
}

export const FirebaseSetupModal: React.FC<FirebaseSetupModalProps> = ({ lang, onClose }) => {
  const t = useT(lang);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="font-display text-lg font-extrabold text-slate-950">
            {t('firebaseGuide')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm text-slate-700 leading-relaxed">
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              <span>Firebase Authentication, Firestore &amp; Hardened v3 Rules Provisioned</span>
            </div>
            <p className="text-xs text-emerald-900">
              Project ID: <code className="font-mono font-semibold">{firebaseConfig.projectId}</code> ·
              Database: <code className="font-mono font-semibold">{firebaseConfig.firestoreDatabaseId}</code>
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600" />
              <span>1. Enable Email/Password &amp; Phone OTP in Firebase Console</span>
            </h3>
            <p className="text-xs text-slate-600">
              To activate buyer registration with Email/Password and Ethiopian SMS Phone OTP verification:
            </p>
            <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1 pl-1">
              <li>Open Firebase Console → <strong>Authentication → Sign-in method</strong>.</li>
              <li>Enable <strong>Email/Password</strong>, <strong>Google</strong>, and <strong>Phone</strong> providers.</li>
              <li>Add your deployment domain under <strong>Authentication → Settings → Authorized domains</strong> for SMS reCAPTCHA verification.</li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>2. Fayda Document Verification &amp; Official eSignet OIDC</span>
            </h3>
            <p className="text-xs text-slate-600">
              EMA enforces Fayda seller verification in both the UI and <code>firestore.rules</code>.
              Sellers complete the 7-step camera/ID/signature + EMA Seller Agreement workflow for Super Admin review
              (with document purge after review). For automated official Fayda eSignet OIDC verification:
            </p>
            <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1 pl-1">
              <li>Register EMA as an authorized Relying Party with the Ethiopian National ID Program (Fayda / eSignet OIDC).</li>
              <li>Set <code>VITE_FAYDA_OIDC_AUTH_URL</code>, <code>VITE_FAYDA_CLIENT_ID</code>, and <code>VITE_FAYDA_REDIRECT_URI</code> and handle token exchange server-side.</li>
              <li>Never collect or store Fayda PINs, passwords, or OTP codes directly in the client app.</li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              <span>3. Telebirr Phone-Number Payment Flow</span>
            </h3>
            <p className="text-xs text-slate-600">
              Buyers transfer ETB externally to the seller&apos;s Telebirr phone number and submit their transaction
              reference (stored as <code>awaiting_confirmation</code>). Firestore rules prevent buyers from self-confirming;
              only the receiving Seller or Super Admin can mark payments <code>confirmed</code> or <code>rejected</code>.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <span>4. Hardened Firestore Collections &amp; RBAC Security</span>
            </h3>
            <p className="text-xs text-slate-600">
              Collections: <code>users</code>, <code>users/&#123;uid&#125;/private</code>, <code>sellers</code>,{' '}
              <code>buyers</code>, <code>phoneRegistry</code>, <code>admins</code>, <code>categories</code>,{' '}
              <code>listings</code>, <code>orders</code>, <code>advertisements</code>, <code>faydaVerifications</code>,{' '}
              <code>sellerAgreements</code>, <code>notifications</code>, <code>adminLogs</code>, <code>appSettings</code>,{' '}
              <code>favorites</code>, <code>chats</code>, <code>blockedUsers</code>, <code>payments</code>, and <code>reports</code>.
              Please review <code>firestore.rules</code> in Firebase Console before broad public launch.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-emerald-600" />
              <span>5. Firebase Storage Rules (Listings, Private Verifications &amp; Admin Assets)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Storage bucket: <code>{firebaseConfig.storageBucket}</code>. Restrict <code>verifications/&#123;uid&#125;/**</code>{' '}
              strictly to the owning seller and Super Admins; allow authenticated image uploads (&lt; 5MB, <code>image/*</code>)
              under <code>listings/&#123;uid&#125;/**</code> and admin-only writes under <code>admin/**</code>.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-950 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-emerald-600" />
              <span>6. Google Maps Platform Key Restrictions</span>
            </h3>
            <p className="text-xs text-slate-600">
              Restrict your browser Maps API key in Google Cloud Console to your production HTTP referrer domain(s)
              and limit it to the Maps JavaScript API.
            </p>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};

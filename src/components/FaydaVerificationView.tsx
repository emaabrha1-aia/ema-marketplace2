import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  Eraser,
  FileCheck2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  FaydaVerificationSubmission,
  Language,
  UserProfile,
} from '../types/marketplace';
import {
  EMA_SELLER_AGREEMENT_PARAGRAPHS,
  EMA_SELLER_AGREEMENT_VERSION,
} from '../lib/cryptoPrivacy';
import { uploadPrivateVerificationAsset } from '../lib/firebase';
import {
  submitFaydaDocumentVerification,
  subscribeMyFaydaVerifications,
} from '../lib/firestoreService';
import { useAuth } from '../context/AuthContext';
import { useT } from '../i18n/translations';

interface FaydaVerificationViewProps {
  profile: UserProfile | null;
  isAdmin: boolean;
  lang: Language;
  signingIn: boolean;
  onSignInGoogle: () => Promise<unknown>;
  onRefreshProfile: () => Promise<void>;
  onBack: () => void;
  onOpenSell: () => void;
  onOpenSetupGuide: () => void;
  onNotify: (msg: string) => void;
}

type CaptureSlot = 'selfie' | 'front' | 'back';

export const FaydaVerificationView: React.FC<FaydaVerificationViewProps> = ({
  profile,
  isAdmin,
  lang,
  signingIn,
  onSignInGoogle,
  onRefreshProfile,
  onBack,
  onOpenSell,
  onOpenSetupGuide,
  onNotify,
}) => {
  const t = useT(lang);
  const { appSettings } = useAuth();

  // Previous submissions for this seller
  const [mySubmissions, setMySubmissions] = useState<FaydaVerificationSubmission[]>([]);

  // Privacy Consent Gate
  const [privacyConsent, setPrivacyConsent] = useState(false);

  // 7-Step Wizard State
  const [selfieDataUrl, setSelfieDataUrl] = useState('');
  const [frontDataUrl, setFrontDataUrl] = useState('');
  const [backDataUrl, setBackDataUrl] = useState('');
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [hasDrawnSignature, setHasDrawnSignature] = useState(false);
  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Camera Modal / Panel State
  const [activeCameraSlot, setActiveCameraSlot] = useState<CaptureSlot | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Interactive Digital Finger Signature Pad
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    if (!profile) return;
    const unsub = subscribeMyFaydaVerifications(profile.uid, setMySubmissions);
    return () => unsub();
  }, [profile]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setActiveCameraSlot(null);
    setCameraError(null);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async (slot: CaptureSlot) => {
    stopCamera();
    setActiveCameraSlot(slot);
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        lang === 'am'
          ? 'ካሜራ በዚህ አሳሽ ላይ አይገኝም። ከታች ፎቶ መጫን ይችላሉ።'
          : 'Live camera is unavailable in this browser. Use the photo upload option below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: slot === 'selfie' ? 'user' : 'environment',
          width: { ideal: 960 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setCameraError(
        lang === 'am'
          ? 'የካሜራ ፈቃድ ተከልክሏል ወይም ካሜራ አልተገኘም። ከታች ፎቶ መምረጥ ይችላሉ።'
          : 'Camera permission was declined or no camera was detected. You can upload a clear photo directly below.'
      );
    }
  };

  const captureFromCamera = () => {
    if (!videoRef.current || !activeCameraSlot) return;
    const video = videoRef.current;
    const w = Math.min(820, video.videoWidth || 640);
    const h = Math.round((w / Math.max(1, video.videoWidth || 640)) * (video.videoHeight || 480));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

    if (activeCameraSlot === 'selfie') setSelfieDataUrl(dataUrl);
    if (activeCameraSlot === 'front') setFrontDataUrl(dataUrl);
    if (activeCameraSlot === 'back') setBackDataUrl(dataUrl);
    stopCamera();
  };

  const handleFallbackFileUpload = (slot: CaptureSlot, file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = 820;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        if (slot === 'selfie') setSelfieDataUrl(compressed);
        if (slot === 'front') setFrontDataUrl(compressed);
        if (slot === 'back') setBackDataUrl(compressed);
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  // Digital Finger / Pointer Signature Pad Handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !sigCanvasRef.current) return;
    const ctx = sigCanvasRef.current.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasDrawnSignature(true);
  };

  const handleSigPointerUp = () => {
    if (!drawingRef.current || !sigCanvasRef.current) return;
    drawingRef.current = false;
    setSignatureDataUrl(sigCanvasRef.current.toDataURL('image/png'));
  };

  const clearSignature = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnSignature(false);
    setSignatureDataUrl('');
  };

  const handleSubmitVerification = async () => {
    if (!profile) return;
    setErrorMsg(null);

    if (!privacyConsent) {
      setErrorMsg('Please accept the identity document security & retention consent first.');
      return;
    }
    if (!selfieDataUrl || !frontDataUrl || !backDataUrl) {
      setErrorMsg('Please complete Step 1 (Live Selfie), Step 2 (Fayda Front), and Step 3 (Fayda Back).');
      return;
    }
    if (!hasDrawnSignature || !signatureDataUrl) {
      setErrorMsg('Please sign inside the digital finger signature box in Step 4.');
      return;
    }
    if (!agreementAccepted) {
      setErrorMsg('You must check the EMA Seller Agreement acceptance box in Step 6.');
      return;
    }

    setSubmitting(true);
    try {
      const [selfieUrl, frontUrl, backUrl, sigUrl] = await Promise.all([
        uploadPrivateVerificationAsset(selfieDataUrl, profile.uid, 'selfie'),
        uploadPrivateVerificationAsset(frontDataUrl, profile.uid, 'fayda_front'),
        uploadPrivateVerificationAsset(backDataUrl, profile.uid, 'fayda_back'),
        uploadPrivateVerificationAsset(signatureDataUrl, profile.uid, 'signature'),
      ]);

      const { transactionRef } = await submitFaydaDocumentVerification({
        seller: profile,
        selfieImage: selfieUrl,
        faydaFrontImage: frontUrl,
        faydaBackImage: backUrl,
        signatureImage: sigUrl,
        retentionDays: appSettings.documentRetentionDays || 90,
      });

      await onRefreshProfile();
      onNotify(
        lang === 'am'
          ? `የፋይዳ ሰነድዎ ተልኳል (${transactionRef})። የSuper Admin ግምገማ በመጠባበቅ ላይ ነው።`
          : `Seller verification submitted (${transactionRef}). Status is now Verification Pending.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit verification.');
    } finally {
      setSubmitting(false);
    }
  };

  const status = profile?.faydaStatus ?? 'not_verified';
  const latestSubmission = mySubmissions[0] || null;
  const canSubmitNew = Boolean(profile && !isAdmin && (status === 'not_verified' || status === 'failed'));

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-950 mb-5 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{t('back')}</span>
      </button>

      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs mb-6">
        <div className="bg-slate-950 text-white px-6 py-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                EMA Seller Identity & Document Verification
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
                {t('becomeSellerTitle')}
              </h1>
              <p className="text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
                {lang === 'am'
                  ? 'ምርቶችን ለመሸጥ እባክዎ 7 ደረጃ ያለውን የፋይዳ መታወቂያ ሰነድ፣ የቀጥታ ፎቶ እና የሻጭ ስምምነት ፊርማ ያጠናቅቁ።'
                  : 'Complete the 7-step Fayda document submission and digitally signed EMA Seller Agreement. A Super Admin reviews every application before seller publishing unlocks.'}
              </p>
            </div>

            {profile && (
              <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-right">
                <p className="text-[11px] uppercase tracking-wider text-slate-300">Status</p>
                <p className="text-sm font-extrabold mt-0.5 flex items-center gap-1.5 justify-end">
                  {status === 'verified' || isAdmin ? (
                    <>
                      <BadgeCheck className="w-4 h-4 text-emerald-400" />
                      <span className="text-emerald-300">{t('faydaStatusVerified')}</span>
                    </>
                  ) : status === 'pending' ? (
                    <>
                      <Clock className="w-4 h-4 text-amber-300" />
                      <span className="text-amber-200">{t('faydaStatusPending')}</span>
                    </>
                  ) : status === 'failed' ? (
                    <>
                      <XCircle className="w-4 h-4 text-red-400" />
                      <span className="text-red-300">{t('faydaStatusFailed')}</span>
                    </>
                  ) : (
                    <span>{t('faydaStatusNotVerified')}</span>
                  )}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Strict Privacy & No-Fake-Verification Honesty Notice */}
        <div className="p-5 bg-emerald-50/60 border-t border-emerald-100 flex items-start gap-3 text-xs text-slate-700 leading-relaxed">
          <Lock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-slate-950">
              Strict Document Security & Honest Verification Policy
            </p>
            <p className="mt-1">
              EMA <strong>never</strong> asks for your Fayda PIN, password, or OTP code and{' '}
              <strong>never</strong> claims official government Fayda API verification without an
              authorized eSignet integration. Submitted documents are restricted exclusively to you and
              authorized EMA Super Admins, hashed with SHA-256 for integrity, and scheduled for
              retention deletion after {appSettings.documentRetentionDays || 90} days.
            </p>
          </div>
        </div>
      </div>

      {/* Unauthenticated Gate */}
      {!profile && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <ShieldCheck className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-950">
            {lang === 'am' ? 'መጀመሪያ በመለያዎ ይግቡ' : 'Sign in or Register First'}
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-md mx-auto">
            {lang === 'am'
              ? 'የሻጭ ማረጋገጫ ለማስገባት መለያዎን ይፍጠሩ ወይም ይግቡ።'
              : 'Create a buyer account or sign in before submitting your seller identity documents.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={signingIn}
              className="min-h-[44px] px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
            >
              {t('signInGoogle')}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold cursor-pointer"
            >
              {lang === 'am' ? 'በኢሜል ተመዝገብ' : 'Register with Email & Phone'}
            </button>
          </div>
        </div>
      )}

      {/* Already Verified Banner */}
      {profile && (status === 'verified' || isAdmin) && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-emerald-950">{t('faydaVerifiedBanner')}</h2>
              {profile.faydaTransactionRef && (
                <p className="text-xs text-emerald-800 font-mono mt-1">
                  Ref: {profile.faydaTransactionRef} · Reviewed by EMA Super Admin
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSell}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            {t('sellTitle')}
          </button>
        </div>
      )}

      {/* Pending Verification Banner */}
      {profile && !isAdmin && status === 'pending' && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h2 className="text-base font-bold text-amber-950">
                {lang === 'am' ? 'የሻጭ ማረጋገጫዎ በግምገማ ላይ ነው' : 'Verification Pending — Awaiting Super Admin Review'}
              </h2>
              <p className="text-xs text-amber-900 mt-1 leading-relaxed">
                {lang === 'am'
                  ? 'የቀጥታ ፎቶዎ፣ የፋይዳ መታወቂያ ፎቶዎችዎ እና የተፈረመው የሻጭ ስምምነት ለSuper Admin ደርሷል። ሲጸድቅ ማሳወቂያ ይደርስዎታል።'
                  : 'Your live selfie, Fayda ID front & back photos, and signed EMA Seller Agreement have been securely submitted. A Super Admin will inspect them and approve or reject your seller application.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-mono text-amber-900">
                <span>Ref: {profile.faydaTransactionRef || latestSubmission?.transactionRef}</span>
                {latestSubmission && (
                  <span>Retention: {new Date(latestSubmission.retentionExpiresAt).toLocaleDateString()}</span>
                )}
              </div>
              <button
                type="button"
                onClick={onRefreshProfile}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-amber-300 text-xs font-bold text-amber-950 hover:bg-amber-100 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {lang === 'am' ? 'ሁኔታውን አድስ' : 'Refresh Verification Status'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rejected / Failed Reason Banner */}
      {profile && !isAdmin && status === 'failed' && (
        <div className="mb-6 rounded-2xl border border-red-200 bg-red-50 p-5 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-xs text-red-900">
            <p className="font-bold text-sm">
              {lang === 'am' ? 'የቀደመው ማረጋገጫ ውድቅ ተደርጓል' : 'Previous Verification Was Rejected'}
            </p>
            <p className="mt-1">
              {profile.faydaFailureReason ||
                latestSubmission?.reviewNotes ||
                'Document images were unclear. Please recapture clear photos and resubmit below.'}
            </p>
          </div>
        </div>
      )}

      {/* 7-STEP VERIFICATION WIZARD */}
      {canSubmitNew && profile && (
        <div className="space-y-6">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Mandatory Explicit Consent Checkbox BEFORE Document Capture */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={privacyConsent}
                onChange={(e) => setPrivacyConsent(e.target.checked)}
                className="mt-1 w-4 h-4 accent-emerald-600 rounded shrink-0"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-950 block mb-0.5">
                  Explicit Identity Document Consent (Required Before Capture)
                </strong>
                I voluntarily consent to capturing and submitting my live selfie and the front &amp;
                back images of my Fayda ID card solely for EMA Marketplace seller identity review by
                authorized Super Admins, subject to EMA’s {appSettings.documentRetentionDays || 90}-day
                document retention policy.
              </span>
            </label>
          </div>

          {/* Live Camera Preview Overlay */}
          {activeCameraSlot && (
            <div className="rounded-2xl border-2 border-emerald-600 bg-slate-950 text-white p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold">
                  {activeCameraSlot === 'selfie'
                    ? 'Step 1 Camera: Align Your Face for a Live Selfie'
                    : activeCameraSlot === 'front'
                      ? 'Step 2 Camera: Capture FRONT SIDE of Fayda ID'
                      : 'Step 3 Camera: Capture BACK SIDE of Fayda ID'}
                </h3>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
                >
                  Close Camera
                </button>
              </div>

              {cameraError ? (
                <div className="rounded-xl bg-amber-950/60 border border-amber-500/40 p-4 text-xs text-amber-200">
                  {cameraError}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-[320px] mx-auto">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={captureFromCamera}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold cursor-pointer"
                    >
                      <Camera className="w-4 h-4" />
                      Capture Photo
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEPS 1, 2, 3: Camera Document Capture Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(
              [
                {
                  slot: 'selfie' as const,
                  step: 'Step 1',
                  title: 'Live Selfie',
                  desc: 'Take a clear, well-lit live photo of your face using your front camera.',
                  img: selfieDataUrl,
                  captureAttr: 'user' as const,
                },
                {
                  slot: 'front' as const,
                  step: 'Step 2',
                  title: 'Fayda ID — Front Side',
                  desc: 'Capture the full front side of your Ethiopian Fayda ID card clearly.',
                  img: frontDataUrl,
                  captureAttr: 'environment' as const,
                },
                {
                  slot: 'back' as const,
                  step: 'Step 3',
                  title: 'Fayda ID — Back Side',
                  desc: 'Capture the full back side of your Fayda ID card including QR/barcode.',
                  img: backDataUrl,
                  captureAttr: 'environment' as const,
                },
              ] as const
            ).map((card) => (
              <div
                key={card.slot}
                className={`rounded-2xl border p-4 bg-white flex flex-col justify-between ${
                  card.img ? 'border-emerald-300' : 'border-slate-200'
                } ${!privacyConsent ? 'opacity-60 pointer-events-none' : ''}`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                      {card.step}
                    </span>
                    {card.img && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                  </div>
                  <h3 className="text-sm font-bold text-slate-950 mt-1">{card.title}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.desc}</p>

                  {card.img ? (
                    <img
                      src={card.img}
                      alt={card.title}
                      className="mt-3 w-full h-36 object-cover rounded-xl border border-slate-200 bg-slate-100"
                    />
                  ) : (
                    <div className="mt-3 w-full h-36 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400">
                      <Camera className="w-6 h-6 mb-1.5" />
                      <span className="text-[11px] font-medium">Not captured yet</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => startCamera(card.slot)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {card.img ? 'Retake' : 'Open Camera'}
                  </button>
                  <label className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>File</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture={card.captureAttr}
                      className="hidden"
                      onChange={(e) => handleFallbackFileUpload(card.slot, e.target.files?.[0])}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* STEP 4: Interactive Digital Finger Signature Pad */}
          <div
            className={`rounded-2xl border border-slate-200 bg-white p-5 ${
              !privacyConsent ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Step 4
                </span>
                <h3 className="text-base font-bold text-slate-950">
                  Digital Finger Signature
                </h3>
                <p className="text-xs text-slate-500">
                  Sign directly inside the box below using your finger (mobile) or mouse/trackpad.
                </p>
              </div>
              <button
                type="button"
                onClick={clearSignature}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear Signature
              </button>
            </div>

            <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 overflow-hidden touch-none">
              <canvas
                ref={sigCanvasRef}
                width={720}
                height={180}
                onPointerDown={handleSigPointerDown}
                onPointerMove={handleSigPointerMove}
                onPointerUp={handleSigPointerUp}
                onPointerLeave={handleSigPointerUp}
                className="w-full h-40 cursor-crosshair block"
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
              <span>Signer: {profile.displayName} (ID: {profile.uid.slice(0, 12)})</span>
              <span className={hasDrawnSignature ? 'text-emerald-700 font-bold' : ''}>
                {hasDrawnSignature ? 'Signature captured ✓' : 'Waiting for signature'}
              </span>
            </div>
          </div>

          {/* STEP 5: Verbatim EMA SELLER AGREEMENT */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Step 5
                </span>
                <h3 className="text-base font-bold text-slate-950 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-emerald-600" />
                  EMA SELLER AGREEMENT
                </h3>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {EMA_SELLER_AGREEMENT_VERSION}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 max-h-72 overflow-y-auto space-y-3 text-xs sm:text-sm text-slate-800 leading-relaxed">
              {EMA_SELLER_AGREEMENT_PARAGRAPHS.map((para, idx) => (
                <p
                  key={idx}
                  className={idx === 0 ? 'font-display font-extrabold text-slate-950 text-base' : ''}
                >
                  {para}
                </p>
              ))}
            </div>

            {/* STEP 6: Required Acceptance Checkbox */}
            <div className="mt-4 pt-4 border-t border-slate-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 block mb-2">
                Step 6 — Required Agreement Acceptance
              </span>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreementAccepted}
                  onChange={(e) => setAgreementAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-emerald-600 rounded shrink-0"
                />
                <span className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed">
                  I have read, understood, signed, and voluntarily accept the EMA SELLER AGREEMENT.
                  <span className="block text-[11px] font-normal text-slate-500 mt-0.5">
                    Acceptance Date &amp; Time: {new Date().toLocaleString()} · Seller ID: {profile.uid}
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* STEP 7: Submit Verification Button */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Step 7 — Final Submission
              </span>
              <p className="text-xs text-slate-700 mt-0.5">
                Submitting saves your signed agreement &amp; documents securely, notifies the Super
                Admin, and sets your status to <strong>Verification Pending</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSubmitVerification}
              disabled={submitting || !privacyConsent || !agreementAccepted}
              className="min-h-[48px] px-7 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {submitting ? 'Submitting Verification...' : 'Submit Verification'}
            </button>
          </div>
        </div>
      )}

      {/* Official Integration Guide Link */}
      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={onOpenSetupGuide}
          className="text-xs font-semibold text-slate-500 hover:text-emerald-700 underline underline-offset-4 cursor-pointer"
        >
          {lang === 'am'
            ? 'የFayda eSignet API እና Firebase ማዋቀሪያ መመሪያ'
            : 'View Official Fayda eSignet & Firebase Setup Instructions'}
        </button>
      </div>
    </div>
  );
};

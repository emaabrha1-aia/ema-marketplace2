import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Eye,
  HelpCircle,
  ImagePlus,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  Language,
  Listing,
  ListingCondition,
  ModerationOutcome,
  SCHEMA_LIMITS,
  UserPrivateInfo,
  UserProfile,
} from '../types/marketplace';
import {
  checkProhibitedContent,
  ETHIOPIAN_CITIES,
  getApproximatePublicCoords,
} from '../data/ethiopia';
import {
  moderateProductText,
  validateEthiopianPhone,
} from '../lib/contentModeration';
import {
  AiGeneratedProductDetails,
  generateProductDetailsWithAi,
  moderateImageWithAi,
  moderateTextWithAi,
} from '../lib/aiService';
import { uploadProductImage } from '../lib/firebase';
import {
  createListing,
  createModerationResult,
  updateListingBySeller,
} from '../lib/firestoreService';
import { useAuth } from '../context/AuthContext';
import { formatETB, useT } from '../i18n/translations';

interface UploadedImageItem {
  url: string;
  aiSourceDataUrl?: string;
  moderationOutcome: ModerationOutcome | 'EXISTING';
  confidence?: number;
  reason?: string;
}

interface SellModalProps {
  lang: Language;
  categories: Category[];
  profile: UserProfile;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  editingListing?: Listing | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const SellModal: React.FC<SellModalProps> = ({
  lang,
  categories,
  profile,
  privateInfo,
  isAdmin,
  editingListing,
  onClose,
  onSuccess,
}) => {
  const t = useT(lang);
  const { appSettings } = useAuth();

  const [title, setTitle] = useState(editingListing?.title || '');
  const [categoryId, setCategoryId] = useState(
    editingListing?.categoryId || categories[0]?.id || 'electronics'
  );
  const [condition, setCondition] = useState<ListingCondition>(
    editingListing?.condition || 'new'
  );
  const [price, setPrice] = useState(editingListing ? String(editingListing.price) : '');
  const [originalPrice, setOriginalPrice] = useState(
    editingListing && editingListing.originalPrice > 0
      ? String(editingListing.originalPrice)
      : ''
  );
  const [negotiable, setNegotiable] = useState(editingListing?.negotiable ?? true);
  const [city, setCity] = useState(editingListing?.city || profile.city || 'Addis Ababa');
  const [subCity, setSubCity] = useState(editingListing?.subCity || '');
  const [description, setDescription] = useState(editingListing?.description || '');
  const [showPhone, setShowPhone] = useState(
    editingListing ? editingListing.showPhone : profile.showPhone
  );
  const [sellerPhone, setSellerPhone] = useState(
    editingListing?.sellerPhone || privateInfo?.phone || ''
  );
  const [sellerTelebirrPhone, setSellerTelebirrPhone] = useState(
    editingListing?.sellerTelebirrPhone || profile.telebirrPhone || privateInfo?.phone || ''
  );
  const [imageItems, setImageItems] = useState<UploadedImageItem[]>(
    (editingListing?.images || []).map((url) => ({
      url,
      moderationOutcome: 'EXISTING',
    }))
  );

  const [uploading, setUploading] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [moderationNotice, setModerationNotice] = useState<string | null>(null);

  // Replace-image state
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);

  // AI Product Details Generator state
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiGeneratedProductDetails | null>(null);
  const [aiDraftTitle, setAiDraftTitle] = useState('');
  const [aiDraftDescription, setAiDraftDescription] = useState('');
  const [aiDraftCategoryId, setAiDraftCategoryId] = useState('');
  const [aiEditMode, setAiEditMode] = useState(false);

  // Preview mode before submission
  const [showPreview, setShowPreview] = useState(false);

  const images = useMemo(() => imageItems.map((i) => i.url), [imageItems]);
  const hasFlaggedImage = useMemo(
    () => imageItems.some((i) => i.moderationOutcome === 'FLAGGED'),
    [imageItems]
  );

  const cityOptions = useMemo(() => {
    const base = ETHIOPIAN_CITIES.map((c) => ({
      nameEn: c.nameEn,
      nameAm: c.nameAm,
    }));
    const existingNames = new Set(base.map((b) => b.nameEn.toLowerCase()));
    const extras = (appSettings.customLocations || [])
      .filter((loc) => loc && !existingNames.has(loc.toLowerCase()))
      .map((loc) => ({ nameEn: loc, nameAm: loc }));
    return [...base, ...extras];
  }, [appSettings.customLocations]);

  const subCitySuggestions = useMemo(() => {
    return ETHIOPIAN_CITIES.find((c) => c.nameEn === city)?.subCities || [];
  }, [city]);

  const processSingleFile = async (
    file: File,
    onProgressPct: (pct: number) => void
  ): Promise<UploadedImageItem | null> => {
    if (!file.type.startsWith('image/')) {
      throw new Error('Only JPG, PNG, or WEBP product images are supported.');
    }

    // Prepare a CORS-free local preview data URL so "AI GENERATE PRODUCT DETAILS" works even when Firebase Storage returns an HTTPS URL
    const localDataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

    let modOutcome: ModerationOutcome = 'APPROVED';
    let modConfidence = 1;
    let modReason = 'Image screened and approved.';
    let modCategory = 'safe_product';
    let modModel = 'gemini-4-hydrogen';

    // Real server-side AI image moderation BEFORE publishing
    if (appSettings.autoModerationEnabled !== false) {
      setUploadStatusText(
        lang === 'am' ? 'AI ምስሉን በመፈተሽ ላይ...' : 'AI screening photo for marketplace safety...'
      );
      const verdict = await moderateImageWithAi({
        source: file,
        filename: file.name,
      });
      modOutcome = verdict.outcome;
      modConfidence = verdict.confidence;
      modReason = verdict.reason;
      modCategory = verdict.detectedCategory;
      modModel = verdict.model;
    }

    // Upload image (or compact fallback) to get a URL for listing / moderation log
    setUploadStatusText(lang === 'am' ? 'ምስሉ በመጫን ላይ...' : 'Optimizing and uploading photo...');
    const { url } = await uploadProductImage(file, profile.uid, onProgressPct);

    // Record every AI moderation decision in Firestore moderationResults
    if (appSettings.autoModerationEnabled !== false) {
      await createModerationResult({
        listingId: editingListing?.id || '',
        listingTitle: title.trim() || file.name,
        seller: profile,
        imageUrl: url,
        outcome: modOutcome,
        confidence: modConfidence,
        detectedCategory: modCategory,
        reason: modReason,
        modelUsed: modModel,
        processingStatus: 'completed',
      });
    }

    if (modOutcome === 'REJECTED') {
      setError(
        lang === 'am'
          ? `ምስሉ በAI የደህንነት ፍተሻ ተከልክሏል (${Math.round(modConfidence * 100)}%)፡ ${modReason}`
          : `Photo blocked by AI Image Moderation (${Math.round(modConfidence * 100)}% confidence): ${modReason}`
      );
      return null;
    }

    if (modOutcome === 'FLAGGED') {
      setModerationNotice(
        lang === 'am'
          ? `አንድ ምስል ለአስተዳዳሪ ግምገማ ተለይቷል (FLAGGED)፡ ${modReason}`
          : `One uploaded photo was marked FLAGGED for Super Admin review (${Math.round(modConfidence * 100)}%): ${modReason}`
      );
    }

    return {
      url,
      aiSourceDataUrl: localDataUrl || undefined,
      moderationOutcome: modOutcome,
      confidence: modConfidence,
      reason: modReason,
    };
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setError(null);

    const slotsRemaining = SCHEMA_LIMITS.MAX_IMAGES - imageItems.length;
    if (slotsRemaining <= 0) {
      setError(`Maximum ${SCHEMA_LIMITS.MAX_IMAGES} photos allowed per listing.`);
      e.target.value = '';
      return;
    }

    const toUpload = files.slice(0, slotsRemaining);
    setUploading(true);
    try {
      const accepted: UploadedImageItem[] = [];
      for (let i = 0; i < toUpload.length; i++) {
        const result = await processSingleFile(toUpload[i], (pct) => {
          const overall = Math.round(((i + pct / 100) / toUpload.length) * 100);
          setUploadProgress(overall);
        });
        if (result) accepted.push(result);
      }
      if (accepted.length > 0) {
        setImageItems((prev) => [...prev, ...accepted].slice(0, SCHEMA_LIMITS.MAX_IMAGES));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to screen or upload image.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadStatusText('');
      e.target.value = '';
    }
  };

  const triggerReplaceImage = (idx: number) => {
    setReplacingIndex(idx);
    replaceInputRef.current?.click();
  };

  const handleReplaceFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetIdx = replacingIndex;
    e.target.value = '';
    setReplacingIndex(null);
    if (!file || targetIdx === null) return;

    setError(null);
    setUploading(true);
    try {
      const replaced = await processSingleFile(file, (pct) => setUploadProgress(pct));
      if (replaced) {
        setImageItems((prev) => prev.map((item, i) => (i === targetIdx ? replaced : item)));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to replace image.');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      setUploadStatusText('');
    }
  };

  const removeImage = (idx: number) => {
    setImageItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const makeCover = (idx: number) => {
    if (idx === 0) return;
    setImageItems((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      return [picked, ...copy];
    });
  };

  const handleGenerateAiDetails = async () => {
    if (imageItems.length === 0) {
      setError(
        lang === 'am'
          ? 'መጀመሪያ ቢያንስ አንድ የምርት ፎቶ ይጫኑ።'
          : 'Upload at least 1 product photo first to generate AI product details.'
      );
      return;
    }
    setError(null);
    setAiGenerating(true);
    try {
      const result = await generateProductDetailsWithAi({
        source: imageItems[0].aiSourceDataUrl || imageItems[0].url,
        lang,
        categories,
      });
      setAiSuggestion(result);
      setAiDraftTitle(result.title);
      setAiDraftDescription(result.description);
      setAiDraftCategoryId(result.suggestedCategoryId || categoryId);
      setAiEditMode(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'AI product details generation failed. Please enter details manually.'
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const handleAcceptAiSuggestion = () => {
    if (!aiSuggestion) return;
    if (aiDraftTitle.trim()) setTitle(aiDraftTitle.trim());
    if (aiDraftDescription.trim()) setDescription(aiDraftDescription.trim());
    if (aiDraftCategoryId && categories.some((c) => c.id === aiDraftCategoryId)) {
      setCategoryId(aiDraftCategoryId);
    }
    setAiSuggestion(null);
    setAiEditMode(false);
  };

  const validateBeforeSubmitOrPreview = (): {
    valid: boolean;
    numericPrice?: number;
    normalizedTelebirr?: string;
  } => {
    setError(null);

    if (profile.isSuspended) {
      setError(t('suspendedWarning'));
      return { valid: false };
    }
    if (editingListing && editingListing.sellerId !== profile.uid) {
      setError('Only the product owner can edit their own product.');
      return { valid: false };
    }
    if (!editingListing && !isAdmin && profile.faydaStatus !== 'verified') {
      setError(t('faydaSellGateError'));
      return { valid: false };
    }
    if (images.length < 1) {
      setError('Please upload at least 1 clear product photo.');
      return { valid: false };
    }
    if (title.trim().length < SCHEMA_LIMITS.TITLE_MIN) {
      setError(`Title must be at least ${SCHEMA_LIMITS.TITLE_MIN} characters.`);
      return { valid: false };
    }
    if (description.trim().length < SCHEMA_LIMITS.DESC_MIN) {
      setError(`Description must be at least ${SCHEMA_LIMITS.DESC_MIN} characters.`);
      return { valid: false };
    }
    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice) || numericPrice < 0 || numericPrice > SCHEMA_LIMITS.PRICE_MAX) {
      setError('Please enter a valid price in ETB.');
      return { valid: false };
    }
    if (showPhone && sellerPhone.trim().length < 7) {
      setError('Please enter a valid Ethiopian phone number or turn off phone visibility.');
      return { valid: false };
    }

    let normalizedTelebirr = '';
    if (sellerTelebirrPhone.trim()) {
      const check = validateEthiopianPhone(sellerTelebirrPhone.trim());
      if (!check.valid) {
        setError(
          lang === 'am'
            ? 'እባክዎ ትክክለኛ የኢትዮጵያ የቴሌብር ስልክ ቁጥር ያስገቡ (ለምሳሌ +251 911 234 567 ወይም 0911234567)።'
            : 'Please enter a valid Ethiopian Telebirr phone number (e.g. +251 911 234 567 or 0911234567).'
        );
        return { valid: false };
      }
      normalizedTelebirr = check.normalized;
    }

    return { valid: true, numericPrice, normalizedTelebirr };
  };

  const handleOpenPreview = () => {
    const check = validateBeforeSubmitOrPreview();
    if (check.valid) {
      setShowPreview(true);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const check = validateBeforeSubmitOrPreview();
    if (!check.valid || check.numericPrice === undefined) return;

    // Fast local prohibited word screening
    if (appSettings.autoModerationEnabled !== false) {
      const localMod = moderateProductText(title, description);
      if (!localMod.allowed) {
        setError(
          lang === 'am'
            ? `ማስታወቂያው በደህንነት ፍተሻ ታግዷል፡ ${localMod.flaggedReasons.join(', ')}`
            : `Submission blocked by EMA content moderation: ${localMod.flaggedReasons.join(', ')}.`
        );
        setShowPreview(false);
        return;
      }
    }

    const safety = checkProhibitedContent(title, description);
    if (safety.blocked) {
      setError(t('prohibitedBlocked'));
      setShowPreview(false);
      return;
    }

    setSubmitting(true);
    try {
      let flaggedByAi = hasFlaggedImage;

      // Real server-side AI text screening
      if (appSettings.autoModerationEnabled !== false) {
        try {
          const textVerdict = await moderateTextWithAi({
            title: title.trim(),
            description: description.trim(),
          });
          if (textVerdict.outcome === 'REJECTED') {
            setError(
              lang === 'am'
                ? `ጽሑፉ በAI የደህንነት ፍተሻ ተከልክሏል፡ ${textVerdict.reason}`
                : `Listing text blocked by AI safety screening: ${textVerdict.reason}`
            );
            setShowPreview(false);
            setSubmitting(false);
            return;
          }
          if (textVerdict.outcome === 'FLAGGED') {
            flaggedByAi = true;
          }
        } catch (aiErr) {
          setError(
            aiErr instanceof Error
              ? aiErr.message
              : 'AI moderation check failed. Please retry.'
          );
          setShowPreview(false);
          setSubmitting(false);
          return;
        }
      }

      const publicCoords = getApproximatePublicCoords(city, subCity.trim());
      const input = {
        title: title.trim(),
        description: description.trim(),
        price: check.numericPrice,
        originalPrice: originalPrice ? Number(originalPrice) : 0,
        negotiable,
        categoryId,
        region: publicCoords.region,
        city,
        subCity: subCity.trim(),
        approxLat: publicCoords.lat,
        approxLng: publicCoords.lng,
        condition,
        images,
        showPhone,
        sellerPhone: showPhone ? sellerPhone.trim() : '',
        sellerTelebirrPhone: check.normalizedTelebirr || '',
        flaggedByAi,
      };

      if (editingListing) {
        await updateListingBySeller(editingListing, input, profile.uid, isAdmin);
        onSuccess(
          flaggedByAi
            ? lang === 'am'
              ? 'ማስታወቂያው ተቀምጧል እና በAI ተለይቶ ወደ አስተዳዳሪ የምስል ፍተሻ ወረፋ (FLAGGED) ተልኳል።'
              : 'Listing saved and routed to the Super Admin AI Moderation Queue (FLAGGED) for manual review.'
            : isAdmin
              ? lang === 'am'
                ? 'ማስታወቂያው ተዘምኗል።'
                : 'Listing updated.'
              : lang === 'am'
                ? 'ማስታወቂያው ተዘምኗል እና ለአስተዳዳሪ ግምገማ (PENDING_REVIEW) ቀርቧል።'
                : 'Listing updated and submitted for Super Admin safety review (PENDING_REVIEW).'
        );
      } else {
        await createListing(input, profile, isAdmin);
        onSuccess(
          flaggedByAi
            ? lang === 'am'
              ? 'ምርትዎ ተቀምጧል ነገር ግን በAI የተለየ ምስል/ጽሑፍ ስላለው ወደ አስተዳዳሪ የፍተሻ ወረፋ (FLAGGED) ተልኳል።'
              : 'Product saved as FLAGGED for Super Admin moderation review before publishing.'
            : isAdmin
              ? lang === 'am'
                ? 'ማስታወቂያው በቀጥታ ታትሟል።'
                : 'Listing published live on EMA.'
              : lang === 'am'
                ? 'ምርትዎ በተሳካ ሁኔታ ቀርቧል! የአስተዳዳሪ ፈቃድ (PENDING_REVIEW) ከተሰጠ በኋላ በገበያው ላይ ይታያል።'
                : 'Product submitted! Status is PENDING_REVIEW until approved by Super Admin.'
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save listing.');
      setShowPreview(false);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategoryObj = categories.find((c) => c.id === categoryId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/60 backdrop-blur-xs md:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingListing ? t('editListingTitle') : t('sellTitle')}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[94vh] bg-white rounded-t-3xl md:rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200"
      >
        {/* Hidden input for replacing a specific photo slot */}
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/*"
          onChange={handleReplaceFileChange}
          className="hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-950">
              {showPreview
                ? lang === 'am'
                  ? 'የማስታወቂያ ቅድመ-እይታ'
                  : 'Preview Listing Before Submitting'
                : editingListing
                  ? t('editListingTitle')
                  : t('sellTitle')}
            </h2>
            <p className="text-[11px] text-slate-500">
              {showPreview
                ? lang === 'am'
                  ? 'ገዢዎች ምርትዎን እንዴት እንደሚያዩት ያረጋግጡ።'
                  : 'Confirm how buyers will see your product before submitting for review.'
                : lang === 'am'
                  ? 'ፎቶ ይጫኑ፣ AI መግለጫ ያመንጩ እና ለግምገማ ይላኩ'
                  : 'Upload or capture photos, optionally draft details with AI, and preview before publishing.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl text-slate-500 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
            aria-label={t('close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PREVIEW STEP */}
        {showPreview ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
              <div className="aspect-[16/10] bg-slate-100 relative">
                {images[0] && (
                  <img
                    src={images[0]}
                    alt={title}
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[11px] font-bold">
                  {selectedCategoryObj
                    ? lang === 'am'
                      ? selectedCategoryObj.nameAm
                      : selectedCategoryObj.nameEn
                    : categoryId}
                </span>
                {hasFlaggedImage && (
                  <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-bold">
                    AI Flagged · Admin Review
                  </span>
                )}
              </div>

              {images.length > 1 && (
                <div className="p-3 bg-slate-50 border-t border-slate-100 flex gap-2 overflow-x-auto">
                  {images.map((url, idx) => (
                    <img
                      key={`${url.slice(0, 20)}_${idx}`}
                      src={url}
                      alt={`Preview ${idx + 1}`}
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ))}
                </div>
              )}

              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-slate-950">{title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                      {city}
                      {subCity ? `, ${subCity}` : ''} · {condition}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-lg font-extrabold text-emerald-700 tabular-nums">
                      {formatETB(Number(price) || 0, lang)}
                    </p>
                    {originalPrice && Number(originalPrice) > Number(price) && (
                      <p className="text-xs text-slate-400 line-through tabular-nums">
                        {formatETB(Number(originalPrice), lang)}
                      </p>
                    )}
                    {negotiable && (
                      <span className="text-[11px] font-semibold text-slate-500">
                        {lang === 'am' ? 'ዋጋው ይደራደራል' : 'Negotiable'}
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed border-t border-slate-100 pt-3">
                  {description}
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {profile.displayName}
                  </span>
                  {sellerTelebirrPhone.trim() && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium tabular-nums">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      Telebirr: {sellerTelebirrPhone.trim()}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="min-h-[46px] px-5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ← {lang === 'am' ? 'ወደ አርትዖት ተመለስ' : 'Back to Edit'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit()}
                className="min-h-[46px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('publishing')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {editingListing
                        ? lang === 'am'
                          ? 'አረጋግጥና አዘምን'
                          : 'Confirm & Update'
                        : lang === 'am'
                          ? 'አረጋግጥና ለግምገማ ላክ'
                          : 'Confirm & Submit Listing'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          /* FORM BODY */
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
            {error && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {moderationNotice && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{moderationNotice}</span>
              </div>
            )}

            {/* Photo Upload + Direct Phone Camera Capture Studio */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-sm font-semibold text-slate-900">
                    {t('photosLabel')} ({imageItems.length}/{SCHEMA_LIMITS.MAX_IMAGES})
                  </label>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {lang === 'am'
                      ? 'ከጋለሪ ይምረጡ ወይም በስልክ ካሜራ ፎቶ ያንሱ — ሁሉም ፎቶዎች በAI የደህንነት ፍተሻ ይፈተሻሉ።'
                      : 'Upload from gallery or capture with phone camera. Every photo is screened by AI safety moderation.'}
                  </p>
                </div>

                {imageItems.length > 0 && (
                  <button
                    type="button"
                    disabled={aiGenerating || uploading}
                    onClick={handleGenerateAiDetails}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {aiGenerating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>{lang === 'am' ? 'AI በመተንተን ላይ...' : 'Analyzing Photo...'}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                        <span>
                          {lang === 'am'
                            ? 'AI የምርት ዝርዝር ፍጠር'
                            : 'AI GENERATE PRODUCT DETAILS'}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {uploading && (
                <div className="mt-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-emerald-900 font-medium">
                  <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
                  <span className="flex-1">{uploadStatusText || 'Processing photo...'}</span>
                  <span className="font-bold tabular-nums">{uploadProgress}%</span>
                </div>
              )}

              <div className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-3">
                {imageItems.map((item, idx) => (
                  <div
                    key={`${item.url.slice(0, 24)}_${idx}`}
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group"
                  >
                    <img
                      src={item.url}
                      alt={`Product upload ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />

                    {/* AI Moderation status badge */}
                    {item.moderationOutcome === 'APPROVED' && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[9px] font-bold">
                        AI Safe
                      </span>
                    )}
                    {item.moderationOutcome === 'FLAGGED' && (
                      <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-bold">
                        Flagged
                      </span>
                    )}

                    {/* Cover / Set Cover */}
                    {idx === 0 ? (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 text-white text-[10px] font-semibold">
                        Cover
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makeCover(idx)}
                        className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-white/95 text-slate-800 text-[10px] font-semibold hover:bg-white cursor-pointer"
                      >
                        Cover
                      </button>
                    )}

                    {/* Replace & Delete controls */}
                    <div className="absolute top-1 right-1 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => triggerReplaceImage(idx)}
                        disabled={uploading}
                        aria-label="Replace photo"
                        title="Replace photo"
                        className="w-7 h-7 rounded-lg bg-slate-950/75 text-white flex items-center justify-center hover:bg-emerald-600 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label="Remove photo"
                        title="Remove photo"
                        className="w-7 h-7 rounded-lg bg-slate-950/75 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {imageItems.length < SCHEMA_LIMITS.MAX_IMAGES && (
                  <>
                    <label className="aspect-square rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-emerald-500 hover:bg-emerald-50/40 transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer text-slate-600">
                      <ImagePlus className="w-5 h-5 text-emerald-600" />
                      <span className="text-[11px] font-semibold text-center px-1">
                        {lang === 'am' ? 'ጋለሪ' : 'Gallery'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={uploading}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>

                    <label className="aspect-square rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/30 hover:border-emerald-600 hover:bg-emerald-50 transition-colors flex flex-col items-center justify-center gap-1 cursor-pointer text-emerald-800">
                      <Camera className="w-5 h-5 text-emerald-700" />
                      <span className="text-[11px] font-semibold text-center px-1">
                        {lang === 'am' ? 'ካሜራ' : 'Camera'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={uploading}
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </>
                )}
              </div>
            </div>

            {/* AI PRODUCT DETAILS SUGGESTION PANEL (Accept / Edit / Reject / Regenerate) */}
            {aiSuggestion && (
              <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    <span className="text-xs font-extrabold text-emerald-950 uppercase tracking-wide">
                      {lang === 'am'
                        ? 'የAI የምርት ዝርዝር ሀሳብ (በፎቶው ላይ ብቻ የተመሰረተ)'
                        : `AI Draft · Detected: ${aiSuggestion.likelyProduct}`}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-700">
                    {aiSuggestion.model}
                  </span>
                </div>

                {aiSuggestion.visibleCharacteristics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {aiSuggestion.visibleCharacteristics.map((trait) => (
                      <span
                        key={trait}
                        className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[11px] text-slate-700 font-medium"
                      >
                        {trait}
                      </span>
                    ))}
                  </div>
                )}

                {aiEditMode ? (
                  <div className="space-y-2.5 bg-white p-3 rounded-xl border border-emerald-200">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Suggested Title
                      </label>
                      <input
                        type="text"
                        value={aiDraftTitle}
                        onChange={(e) => setAiDraftTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Suggested Category
                      </label>
                      <select
                        value={aiDraftCategoryId}
                        onChange={(e) => setAiDraftCategoryId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs text-slate-900 bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {lang === 'am' ? c.nameAm : c.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Suggested Description
                      </label>
                      <textarea
                        rows={3}
                        value={aiDraftDescription}
                        onChange={(e) => setAiDraftDescription(e.target.value)}
                        className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-slate-900"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-xl border border-emerald-200 p-3 space-y-1.5 text-xs">
                    <p className="font-bold text-slate-950">{aiDraftTitle}</p>
                    <p className="text-slate-700 leading-relaxed">{aiDraftDescription}</p>
                    {aiDraftCategoryId && (
                      <p className="text-[11px] text-emerald-700 font-semibold">
                        Suggested Category:{' '}
                        {categories.find((c) => c.id === aiDraftCategoryId)?.nameEn ||
                          aiDraftCategoryId}
                      </p>
                    )}
                  </div>
                )}

                {aiSuggestion.uncertainFieldsToAskSeller.length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
                    <p className="font-bold flex items-center gap-1.5 mb-1">
                      <HelpCircle className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        {lang === 'am'
                          ? 'በፎቶው ላይ የማይታዩ ዝርዝሮች — እባክዎ ያረጋግጡ፡'
                          : 'Details not visible in the photo — please verify & add:'}
                      </span>
                    </p>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-900">
                      {aiSuggestion.uncertainFieldsToAskSeller.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAcceptAiSuggestion}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    {lang === 'am' ? 'ተቀበል እና ሙላ' : 'Accept & Apply'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiEditMode((prev) => !prev)}
                    className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-bold cursor-pointer"
                  >
                    {aiEditMode ? 'Done Editing' : 'Edit Draft'}
                  </button>
                  <button
                    type="button"
                    disabled={aiGenerating}
                    onClick={handleGenerateAiDetails}
                    className="px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                  >
                    Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiSuggestion(null)}
                    className="px-3 py-2 rounded-lg text-rose-700 hover:bg-rose-50 text-xs font-semibold cursor-pointer"
                  >
                    Reject / Write Manually
                  </button>
                </div>
              </div>
            )}

            {/* Title */}
            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                {t('titleLabel')} *
              </label>
              <input
                type="text"
                required
                minLength={SCHEMA_LIMITS.TITLE_MIN}
                maxLength={SCHEMA_LIMITS.TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('titlePlaceholder')}
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>

            {/* Category & Condition */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('categoryLabel')} *
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'am' ? c.nameAm : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('conditionLabel')} *
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as ListingCondition)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  <option value="new">{t('conditionNew')}</option>
                  <option value="used">{t('conditionUsed')}</option>
                  <option value="refurbished">{t('conditionRefurbished')}</option>
                  <option value="service">{t('conditionService')}</option>
                </select>
              </div>
            </div>

            {/* Price & Original Price */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('priceLabel')} *
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={SCHEMA_LIMITS.PRICE_MAX}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="45000"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('originalPriceLabel')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={SCHEMA_LIMITS.PRICE_MAX}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="52000"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={negotiable}
                onChange={(e) => setNegotiable(e.target.checked)}
                className="w-4 h-4 rounded accent-emerald-600"
              />
              <span>{t('negotiableLabel')}</span>
            </label>

            {/* City & Sub-city */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('cityLabel')} *
                </label>
                <select
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setSubCity('');
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  {cityOptions.map((c) => (
                    <option key={c.nameEn} value={c.nameEn}>
                      {lang === 'am' ? c.nameAm : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                  {t('subCityLabel')}
                </label>
                <input
                  type="text"
                  list="ema-subcities"
                  maxLength={SCHEMA_LIMITS.SUBCITY_MAX}
                  value={subCity}
                  onChange={(e) => setSubCity(e.target.value)}
                  placeholder={t('subCityPlaceholder')}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
                />
                <datalist id="ema-subcities">
                  {subCitySuggestions.map((sc) => (
                    <option key={sc} value={sc} />
                  ))}
                </datalist>
              </div>
            </div>
            <p className="-mt-3 text-[11px] text-slate-500">{t('privacyAddressNote')}</p>

            {/* Description */}
            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-1.5">
                {t('descLabel')} *
              </label>
              <textarea
                required
                rows={4}
                minLength={SCHEMA_LIMITS.DESC_MIN}
                maxLength={SCHEMA_LIMITS.DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('descPlaceholder')}
                className="w-full p-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-emerald-600 resize-y"
              />
            </div>

            {/* Telebirr Payment Phone Number */}
            <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-emerald-950">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <span>
                  {lang === 'am'
                    ? 'የቴሌብር መቀበያ ስልክ ቁጥር (ለገዢዎች)'
                    : 'Telebirr Payment Phone Number (For Buyers)'}
                </span>
              </label>
              <input
                type="tel"
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={sellerTelebirrPhone}
                onChange={(e) => setSellerTelebirrPhone(e.target.value)}
                placeholder="+251 911 234 567"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-emerald-300 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
              />
              <p className="text-[11px] text-emerald-800">
                {lang === 'am'
                  ? 'ገዢዎች በቀጥታ ወደዚህ ቁጥር በቴሌብር ከፍለው የግብይት መለያውን ይልኩልዎታል።'
                  : 'Buyers transfer ETB to this Telebirr number externally and submit their transaction reference for your confirmation.'}
              </p>
            </div>

            {/* Privacy Control for Phone Contact */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <label className="flex items-start gap-3 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showPhone}
                  onChange={(e) => setShowPhone(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded accent-emerald-600"
                />
                <span className="font-medium">{t('showPhoneLabel')}</span>
              </label>

              {showPhone && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t('phoneNumberLabel')}
                  </label>
                  <input
                    type="tel"
                    maxLength={SCHEMA_LIMITS.PHONE_MAX}
                    value={sellerPhone}
                    onChange={(e) => setSellerPhone(e.target.value)}
                    placeholder="+251 911 000 000"
                    className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
                  />
                </div>
              )}
            </div>

            {/* Mandatory AI Moderation + Super Admin Review Notice */}
            <div className="flex items-start gap-2.5 text-xs text-slate-700 bg-amber-50/80 border border-amber-200 rounded-xl p-3.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                {lang === 'am'
                  ? 'AI የምስል ፍተሻ እና የአስተዳዳሪ ማረጋገጫ፡ ሁሉም ፎቶዎች በAI ይፈተሻሉ። አጠራጣሪ ምስሎች ወደ FLAGGED ይላካሉ፣ ሌሎች ደግሞ በPENDING_REVIEW ውስጥ ቆይተው በEMA ሱፐር አድሚን ሲጸድቁ ይታያሉ።'
                  : 'Real AI Moderation & Super Admin Review: Uploaded photos and text are screened by AI. Flagged items enter Admin AI Moderation Review, and approved listings enter PENDING_REVIEW until published by Super Admin.'}
              </span>
            </div>

            {/* Footer Submit Actions */}
            <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={submitting || uploading}
                onClick={handleOpenPreview}
                className="min-h-[46px] px-4 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Eye className="w-4 h-4" />
                <span>{lang === 'am' ? 'ቅድመ-እይታ' : 'Preview Listing'}</span>
              </button>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="min-h-[46px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('publishing')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{editingListing ? t('updateBtn') : t('publishBtn')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

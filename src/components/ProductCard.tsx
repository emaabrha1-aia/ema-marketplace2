import React, { useState } from 'react';
import { BadgeCheck, Heart, MapPin } from 'lucide-react';
import { Category, Language, Listing } from '../types/marketplace';
import { formatETB, useT } from '../i18n/translations';
import { CategoryIcon } from './CategoryIcon';

interface ProductCardProps {
  listing: Listing;
  category?: Category;
  lang: Language;
  isFavorite: boolean;
  distanceKm?: number;
  onToggleFavorite: (listing: Listing) => void;
  onSelect: (listing: Listing) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  listing,
  category,
  lang,
  isFavorite,
  distanceKm,
  onToggleFavorite,
  onSelect,
}) => {
  const t = useT(lang);
  const [imgError, setImgError] = useState(false);

  const coverImage = listing.images?.[0];
  const categoryName = category ? (lang === 'am' ? category.nameAm : category.nameEn) : listing.categoryId;
  const hasDiscount = listing.isSpecialOffer && listing.originalPrice > listing.price;
  const discountPct = hasDiscount
    ? Math.round(((listing.originalPrice - listing.price) / listing.originalPrice) * 100)
    : 0;

  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-slate-200/90 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      {/* Uniform 4:3 Image Container */}
      <div
        onClick={() => onSelect(listing)}
        className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden cursor-pointer"
      >
        {coverImage && !imgError ? (
          <img
            src={coverImage}
            alt={listing.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-emerald-50/60 p-4 text-center">
            <CategoryIcon name={category?.icon || 'Package'} className="w-8 h-8 text-emerald-700/70 mb-2" />
            <span className="text-xs font-medium text-slate-500 line-clamp-2">{listing.title}</span>
          </div>
        )}

        {/* Single quiet top-left tag if Special Offer or Featured (max 1 tag) */}
        {(hasDiscount || listing.isFeatured) && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/85 text-white text-[11px] font-semibold tracking-tight backdrop-blur-xs">
            {hasDiscount ? `-${discountPct}%` : t('featured')}
          </span>
        )}

        {/* Favorite Heart Button (44px hitbox) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(listing);
          }}
          aria-label={isFavorite ? t('savedFavorite') : t('saveFavorite')}
          className="absolute top-2 right-2 w-10 h-10 rounded-full bg-white/90 backdrop-blur-xs flex items-center justify-center text-slate-700 hover:bg-white transition-colors shadow-xs cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isFavorite ? 'fill-emerald-600 text-emerald-600' : 'text-slate-700'
            }`}
          />
        </button>

        {/* Image count cue when multiple photos exist */}
        {listing.images.length > 1 && (
          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-slate-950/70 text-white text-[11px] font-medium tabular-nums">
            1/{listing.images.length}
          </span>
        )}
      </div>

      {/* Card Body: Clean Unboxed Metadata + Title + Tabular ETB Price */}
      <div
        onClick={() => onSelect(listing)}
        className="flex flex-col flex-1 p-4 cursor-pointer"
      >
        <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
          <span className="truncate">{categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 truncate">
            <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
            <span className="truncate">
              {listing.subCity ? `${listing.subCity}, ${listing.city}` : listing.city}
            </span>
          </span>
          {typeof distanceKm === 'number' && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 tabular-nums text-slate-600">
                ~{Math.max(1, Math.round(distanceKm))} km
              </span>
            </>
          )}
        </div>

        <h3 className="mt-1.5 text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2 group-hover:text-emerald-800 transition-colors">
          {listing.title}
        </h3>

        <div className="mt-auto pt-3 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-base font-bold text-slate-950 tabular-nums">
              {formatETB(listing.price, lang)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-slate-400 line-through tabular-nums">
                {formatETB(listing.originalPrice, lang)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {listing.sellerVerified && (
              <span
                title={t('verifiedSellerBadge')}
                className="inline-flex items-center text-emerald-600"
              >
                <BadgeCheck className="w-4 h-4" />
              </span>
            )}
            {listing.negotiable && (
              <span className="text-[11px] font-medium text-emerald-700">
                {t('negotiable')}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

import React, { useMemo } from 'react';
import { Heart } from 'lucide-react';
import { Category, Language, Listing } from '../types/marketplace';
import { useT } from '../i18n/translations';
import { ProductCard } from './ProductCard';

interface FavoritesViewProps {
  listings: Listing[];
  favoriteIds: string[];
  categories: Category[];
  lang: Language;
  isSignedIn: boolean;
  onToggleFavorite: (listing: Listing) => void;
  onSelectListing: (listing: Listing) => void;
  onSignIn: () => void;
  onBrowseHome: () => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  listings,
  favoriteIds,
  categories,
  lang,
  isSignedIn,
  onToggleFavorite,
  onSelectListing,
  onSignIn,
  onBrowseHome,
}) => {
  const t = useT(lang);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const savedListings = useMemo(
    () => listings.filter((l) => favoriteIds.includes(l.id)),
    [listings, favoriteIds]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      <div className="mb-6">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
          {t('navFavorites')}
        </h1>
        <p className="mt-1 text-xs text-slate-500 tabular-nums">
          {savedListings.length} {t('itemsCount')}
        </p>
      </div>

      {!isSignedIn ? (
        <div className="py-16 px-6 rounded-2xl border border-slate-200 bg-slate-50/70 text-center max-w-lg mx-auto">
          <Heart className="w-9 h-9 text-emerald-600 mx-auto mb-3" />
          <p className="text-base font-bold text-slate-900">{t('signInRequired')}</p>
          <p className="mt-1.5 text-sm text-slate-600">{t('noFavoritesHint')}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-5 min-h-[44px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            {t('signInGoogle')}
          </button>
        </div>
      ) : savedListings.length === 0 ? (
        <div className="py-16 px-6 rounded-2xl border border-slate-200 bg-slate-50/70 text-center max-w-lg mx-auto">
          <Heart className="w-9 h-9 text-slate-300 mx-auto mb-3" />
          <p className="text-base font-bold text-slate-900">{t('noFavoritesYet')}</p>
          <p className="mt-1.5 text-sm text-slate-600">{t('noFavoritesHint')}</p>
          <button
            type="button"
            onClick={onBrowseHome}
            className="mt-5 min-h-[44px] px-6 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
          >
            {t('navHome')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {savedListings.map((item) => (
            <ProductCard
              key={item.id}
              listing={item}
              category={categoryMap.get(item.categoryId)}
              lang={lang}
              isFavorite={true}
              onToggleFavorite={onToggleFavorite}
              onSelect={onSelectListing}
            />
          ))}
        </div>
      )}
    </div>
  );
};

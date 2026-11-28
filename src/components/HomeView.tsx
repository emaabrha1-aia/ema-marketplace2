import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Globe,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AdvertisementSlide,
  AppSettings,
  Category,
  Language,
  Listing,
  SortOption,
} from '../types/marketplace';
import { ETHIOPIAN_CITIES } from '../data/ethiopia';
import { useT } from '../i18n/translations';
import { ProductCard } from './ProductCard';
import { CategoryIcon } from './CategoryIcon';
import { PWAInstallButton } from './PWAInstallButton';
import { AdSlider } from './AdSlider';

interface HomeViewProps {
  listings: Listing[];
  loadingListings: boolean;
  categories: Category[];
  advertisements: AdvertisementSlide[];
  appSettings: AppSettings;
  lang: Language;
  onToggleLang: () => void;
  selectedCity: string;
  onSelectCity: (city: string) => void;
  selectedCategory: string;
  onSelectCategory: (categoryId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  favoriteIds: string[];
  onToggleFavorite: (listing: Listing) => void;
  onSelectListing: (listing: Listing) => void;
  onOpenCategoriesTab: () => void;
  onOpenMap: () => void;
  onOpenSell: () => void;
  onOpenFirebaseGuide: () => void;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
  onAdActionLink: (linkUrl: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  listings,
  loadingListings,
  categories,
  advertisements,
  appSettings,
  lang,
  onToggleLang,
  selectedCity,
  onSelectCity,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  favoriteIds,
  onToggleFavorite,
  onSelectListing,
  onOpenCategoriesTab,
  onOpenMap,
  onOpenSell,
  onOpenFirebaseGuide,
  isSignedIn,
  onOpenAuth,
  isAdmin,
  onOpenAdmin,
  onAdActionLink,
}) => {
  const t = useT(lang);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showcaseMode, setShowcaseMode] = useState<'featured' | 'offers'>('featured');
  const [showFilters, setShowFilters] = useState(false);

  const cityOptions = useMemo(() => {
    const base = ETHIOPIAN_CITIES.map((c) => ({ nameEn: c.nameEn, nameAm: c.nameAm }));
    const seen = new Set(base.map((b) => b.nameEn.toLowerCase()));
    const custom = (appSettings.customLocations || [])
      .filter((loc) => loc && !seen.has(loc.toLowerCase()))
      .map((loc) => ({ nameEn: loc, nameAm: loc }));
    return [...base, ...custom];
  }, [appSettings.customLocations]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const featuredList = useMemo(
    () => listings.filter((l) => l.isFeatured).slice(0, 4),
    [listings]
  );

  const offersList = useMemo(
    () => listings.filter((l) => l.isSpecialOffer && l.originalPrice > l.price).slice(0, 4),
    [listings]
  );

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minVal = minPrice ? Number(minPrice) : null;
    const maxVal = maxPrice ? Number(maxPrice) : null;

    const result = listings.filter((item) => {
      if (selectedCity && item.city !== selectedCity) return false;
      if (selectedCategory && item.categoryId !== selectedCategory) return false;
      if (minVal !== null && !Number.isNaN(minVal) && item.price < minVal) return false;
      if (maxVal !== null && !Number.isNaN(maxVal) && item.price > maxVal) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.city} ${item.subCity}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'price_asc') {
      return [...result].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'price_desc') {
      return [...result].sort((a, b) => b.price - a.price);
    }
    return result;
  }, [listings, searchQuery, selectedCity, selectedCategory, minPrice, maxPrice, sortBy]);

  const hasActiveFilters = Boolean(
    searchQuery || selectedCity || selectedCategory || minPrice || maxPrice || sortBy !== 'newest'
  );

  const clearAllFilters = () => {
    onSearchChange('');
    onSelectCity('');
    onSelectCategory('');
    setMinPrice('');
    setMaxPrice('');
    setSortBy('newest');
  };

  const activeShowcase = showcaseMode === 'featured' ? featuredList : offersList;
  const heroHeadline = t('heroTitle');

  return (
    <div className="pb-24 md:pb-16">
      {/* Section 1: Storefront Utility Row + 5-Slide Homepage Ad Carousel + Search */}
      <section className="bg-slate-50/70 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 md:py-8 space-y-5">
          {/* Compact utility row: Location, Nearby Map, Language, Register, Admin shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <select
                aria-label={t('cityLabel')}
                value={selectedCity}
                onChange={(e) => onSelectCity(e.target.value)}
                className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer pr-1"
              >
                <option value="">{t('allEthiopia')}</option>
                {cityOptions.map((c) => (
                  <option key={c.nameEn} value={c.nameEn}>
                    {lang === 'am' ? c.nameAm : c.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onOpenMap}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-700" />
                <span>{t('navMap')}</span>
              </button>
              <button
                type="button"
                onClick={onToggleLang}
                className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lang === 'en' ? 'አማርኛ' : 'English'}</span>
              </button>
              <PWAInstallButton lang={lang} variant="toolbar" />
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{lang === 'am' ? 'ተመዝገብ / ግባ' : 'Register / Log In'}</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{lang === 'am' ? 'ሱፐር አድሚን' : 'Super Admin'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Five-Slide Dynamic Homepage Advertisement System (4-second auto-slide) */}
          {appSettings.showAdSlider !== false && (
            <AdSlider slides={advertisements} lang={lang} onActionLink={onAdActionLink} />
          )}

          {/* Headline + Unified Search Bar + Popular Categories Bar */}
          <div className="pt-1 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 leading-tight">
                  {heroHeadline}
                </h1>
                <p className="mt-1 text-sm text-slate-600">{t('heroSubtitle')}</p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  document.getElementById('ema-catalog')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="w-full lg:max-w-xl flex flex-col sm:flex-row gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs"
              >
                <div className="relative flex-1 flex items-center">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={t('searchPlaceholder')}
                    className="w-full min-h-[42px] pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t('searchButton')}
                </button>
              </form>
            </div>

            {/* Popular Categories Interactive Filter Bar */}
            {appSettings.showCategoriesBar !== false && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => onSelectCategory('')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === ''
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {t('allCategories')}
                </button>
                {categories.slice(0, 8).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onSelectCategory(selectedCategory === cat.id ? '' : cat.id)}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedCategory === cat.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                    <span>{lang === 'am' ? cat.nameAm : cat.nameEn}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={onOpenCategoriesTab}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t('viewAll')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Featured & Special Offers Showcase */}
      {appSettings.showFeaturedSection !== false &&
        !hasActiveFilters &&
        (featuredList.length > 0 || offersList.length > 0) && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <h2 className="font-display text-2xl font-bold text-slate-950 tracking-tight">
                {showcaseMode === 'featured' ? t('featuredListings') : t('specialOffers')}
              </h2>

              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowcaseMode('featured')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    showcaseMode === 'featured'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('featuredListings')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowcaseMode('offers')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    showcaseMode === 'offers'
                      ? 'bg-white text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('specialOffers')}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {activeShowcase.map((item) => (
                <ProductCard
                  key={item.id}
                  listing={item}
                  category={categoryMap.get(item.categoryId)}
                  lang={lang}
                  isFavorite={favoriteIds.includes(item.id)}
                  onToggleFavorite={onToggleFavorite}
                  onSelect={onSelectListing}
                />
              ))}
            </div>
          </section>
        )}

      {/* Section 3: Latest Listings + Filter & Sort Bar */}
      <section id="ema-catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200/80">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-950 tracking-tight">
              {selectedCategory && categoryMap.get(selectedCategory)
                ? lang === 'am'
                  ? categoryMap.get(selectedCategory)!.nameAm
                  : categoryMap.get(selectedCategory)!.nameEn
                : t('latestListings')}
            </h2>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {filteredListings.length} {t('itemsCount')}
              {selectedCity ? ` · ${selectedCity}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFilters || minPrice || maxPrice
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{t('filterByPrice')}</span>
            </button>

            <select
              aria-label={t('sortBy')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-600 cursor-pointer"
            >
              <option value="newest">{t('sortNewest')}</option>
              <option value="price_asc">{t('sortPriceAsc')}</option>
              <option value="price_desc">{t('sortPriceDesc')}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="min-h-[40px] inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-950 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t('clearFilters')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Expandable Price & Location Filter Panel */}
        {showFilters && (
          <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('categoryLabel')}
              </label>
              <select
                value={selectedCategory}
                onChange={(e) => onSelectCategory(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                <option value="">{t('allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'am' ? c.nameAm : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('cityLabel')}
              </label>
              <select
                value={selectedCity}
                onChange={(e) => onSelectCity(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-emerald-600"
              >
                <option value="">{t('allEthiopia')}</option>
                {cityOptions.map((c) => (
                  <option key={c.nameEn} value={c.nameEn}>
                    {lang === 'am' ? c.nameAm : c.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('minPrice')}
              </label>
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="0"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                {t('maxPrice')}
              </label>
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="50,000,000"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 tabular-nums focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>
        )}

        {/* Listings Grid */}
        {loadingListings ? (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                <div className="aspect-[4/3] bg-slate-100 animate-pulse" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-2/3 bg-slate-100 rounded animate-pulse" />
                  <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
                  <div className="h-5 w-1/2 bg-slate-100 rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="mt-10 py-16 px-6 rounded-2xl border border-slate-200 bg-slate-50/60 text-center">
            <p className="text-base font-semibold text-slate-900">{t('noListingsYet')}</p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  {t('clearFilters')}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSell}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
              >
                {t('sellTitle')}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredListings.map((item) => (
              <ProductCard
                key={item.id}
                listing={item}
                category={categoryMap.get(item.categoryId)}
                lang={lang}
                isFavorite={favoriteIds.includes(item.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectListing}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 4: Quiet Trust & Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 pt-10 border-t border-slate-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pb-10">
          <div>
            <p className="font-display text-lg font-extrabold text-slate-950">
              {appSettings.appName || 'EMA'}{' '}
              <span className="text-emerald-700">{appSettings.appNameAm || 'እማ'}</span>
            </p>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {lang === 'am'
                ? 'ዘመናዊ የኢትዮጵያ የመስመር ላይ የግዢ እና ሽያጭ ገበያ።'
                : 'A modern, transparent Ethiopian buy-and-sell marketplace built for trusted local trade in ETB.'}
            </p>
            {appSettings.marketplacePolicies && (
              <p className="mt-2 text-xs text-slate-500 line-clamp-2">
                {appSettings.marketplacePolicies}
              </p>
            )}
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">{t('safetyTipsTitle')}</h3>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 leading-relaxed">
              <li>{t('safetyTip1')}</li>
              <li>{t('safetyTip2')}</li>
              <li>{t('safetyTip3')}</li>
            </ul>
          </div>

          <div className="flex flex-col items-start md:items-end justify-between gap-3">
            <button
              type="button"
              onClick={onOpenFirebaseGuide}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-4 cursor-pointer"
            >
              {t('firebaseGuide')}
            </button>
            <p className="text-xs text-slate-400">
              © {new Date().getFullYear()} {appSettings.appName || 'EMA'} ({appSettings.appNameAm || 'እማ'}) · Ethiopia
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};

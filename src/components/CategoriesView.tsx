import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { Category, Language, Listing } from '../types/marketplace';
import { useT } from '../i18n/translations';
import { CategoryIcon } from './CategoryIcon';

interface CategoriesViewProps {
  categories: Category[];
  listings: Listing[];
  lang: Language;
  onChooseCategory: (categoryId: string) => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  listings,
  lang,
  onChooseCategory,
}) => {
  const t = useT(lang);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    listings.forEach((l) => {
      map.set(l.categoryId, (map.get(l.categoryId) || 0) + 1);
    });
    return map;
  }, [listings]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      <div className="mb-8">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950 tracking-tight">
          {t('navCategories')}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {lang === 'am'
            ? 'የሚፈልጉትን ምርት በምድብ ይምረጡ'
            : 'Browse listings across all 9 official EMA Ethiopia marketplace categories.'}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((cat) => {
          const itemCount = counts.get(cat.id) || 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onChooseCategory(cat.id)}
              className="group min-h-[76px] flex items-center justify-between gap-4 p-5 rounded-2xl border border-slate-200 bg-white text-left hover:border-emerald-500/60 hover:shadow-sm transition-all cursor-pointer"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                  <CategoryIcon name={cat.icon} className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-950 truncate">
                    {lang === 'am' ? cat.nameAm : cat.nameEn}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {lang === 'am' ? cat.nameEn : cat.nameAm} · {itemCount} {t('itemsCount')}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
};

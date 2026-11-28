import React from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import { ActiveTab, Language, UserRole } from '../types/marketplace';
import { useT } from '../i18n/translations';
import { EmaLogo } from './EmaLogo';

interface HeaderProps {
  activeTab: ActiveTab;
  role: UserRole;
  isSignedIn: boolean;
  isAdmin: boolean;
  isVerifiedSeller: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenSell: () => void;
  onOpenLogin: () => void;
  lang: Language;
  onToggleLang: () => void;
  unreadCount: number;
  unreadNotificationsCount: number;
  favoritesCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  isSignedIn,
  isAdmin,
  isVerifiedSeller,
  onSelectTab,
  onOpenSell,
  onOpenLogin,
  lang,
  onToggleLang,
  unreadCount,
  unreadNotificationsCount,
  favoritesCount,
}) => {
  const t = useT(lang);

  const navItems: { id: ActiveTab; label: string; count?: number }[] = [
    { id: 'home', label: t('navHome') },
    { id: 'categories', label: t('navCategories') },
    { id: 'map', label: t('navMap') },
    { id: 'favorites', label: t('navFavorites'), count: favoritesCount },
    { id: 'orders', label: lang === 'am' ? 'ትዕዛዞች' : 'Orders' },
    { id: 'messages', label: t('navMessages'), count: unreadCount },
    ...(isVerifiedSeller || isAdmin
      ? [{ id: 'seller-dashboard' as ActiveTab, label: lang === 'am' ? 'የሻጭ ዳሽቦርድ' : 'Seller' }]
      : []),
    { id: 'account', label: t('navAccount'), count: unreadNotificationsCount },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[52px] md:h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Dynamic Brand Mark */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
          aria-label="EMA Marketplace Home"
        >
          <EmaLogo size="md" />
        </button>

        {/* Zone 2: Clean Single-Line Role-Aware Navigation (Desktop) */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => {
            const isActive =
              activeTab === item.id ||
              (item.id === 'account' && activeTab === 'seller-verify');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-950 font-semibold'
                    : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="ml-1 text-xs font-semibold text-emerald-700 tabular-nums">
                    ({item.count})
                  </span>
                )}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[21px] h-0.5 bg-emerald-600" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action (Desktop) / Compact Language Switch (Mobile) */}
        <div className="flex items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onSelectTab('admin')}
              className={`hidden md:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-slate-950 text-emerald-400'
                  : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{lang === 'am' ? 'አድሚን' : 'Admin'}</span>
            </button>
          )}

          {!isSignedIn && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center justify-center min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-900 text-xs sm:text-sm font-semibold hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'am' ? 'ግባ' : 'Log In'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSell}
            className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{t('navSell')}</span>
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="md:hidden min-h-[40px] min-w-[44px] px-3 rounded-lg text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Switch Language"
          >
            {lang === 'en' ? 'አማርኛ' : 'English'}
          </button>
        </div>
      </div>
    </header>
  );
};

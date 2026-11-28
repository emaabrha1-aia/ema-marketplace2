import React from 'react';
import {
  Grid2X2,
  Heart,
  Home,
  LayoutDashboard,
  Package,
  Plus,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Store,
  User,
  Users,
} from 'lucide-react';
import { ActiveTab, Language, UserRole } from '../types/marketplace';
import { useT } from '../i18n/translations';

export type AdminBottomSection = 'overview' | 'users' | 'products' | 'ai-moderation' | 'settings';

interface BottomNavProps {
  activeTab: ActiveTab;
  activeAdminSection?: AdminBottomSection;
  role: UserRole;
  isAdmin: boolean;
  isVerifiedSeller: boolean;
  onSelectTab: (tab: ActiveTab) => void;
  onSelectAdminSection: (section: AdminBottomSection) => void;
  onOpenSell: () => void;
  lang: Language;
  unreadCount: number;
  favoritesCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  activeAdminSection = 'overview',
  isAdmin,
  isVerifiedSeller,
  onSelectTab,
  onSelectAdminSection,
  onOpenSell,
  lang,
  unreadCount,
  favoritesCount,
}) => {
  const t = useT(lang);

  // ADMIN BOTTOM NAVIGATION: Dashboard | Users | Products | Moderation | Settings
  if (isAdmin) {
    const adminItems: { id: AdminBottomSection; label: string; icon: React.ReactNode }[] = [
      {
        id: 'overview',
        label: lang === 'am' ? 'ዳሽቦርድ' : 'Dashboard',
        icon: <LayoutDashboard className="w-5 h-5" />,
      },
      {
        id: 'users',
        label: lang === 'am' ? 'ተጠቃሚዎች' : 'Users',
        icon: <Users className="w-5 h-5" />,
      },
      {
        id: 'products',
        label: lang === 'am' ? 'ምርቶች' : 'Products',
        icon: <Package className="w-5 h-5" />,
      },
      {
        id: 'ai-moderation',
        label: lang === 'am' ? 'ፍተሻ' : 'Moderation',
        icon: <ShieldAlert className="w-5 h-5" />,
      },
      {
        id: 'settings',
        label: lang === 'am' ? 'ቅንብሮች' : 'Settings',
        icon: <Settings className="w-5 h-5" />,
      },
    ];

    return (
      <nav
        aria-label="Admin Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px] px-1">
          {adminItems.map((item) => {
            const active = activeTab === 'admin' && activeAdminSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAdminSection(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-semibold tracking-tight truncate max-w-[66px]">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  // SELLER BOTTOM NAVIGATION: Home | My Products | Add Product | Orders | Account
  if (isVerifiedSeller) {
    return (
      <nav
        aria-label="Seller Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-[60px] px-1">
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'home' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
            <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
              {t('navHome')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('seller-dashboard')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'seller-dashboard'
                ? 'text-emerald-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Store
              className={`w-5 h-5 ${
                activeTab === 'seller-dashboard' ? 'stroke-[2.4]' : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
              {lang === 'am' ? 'ምርቶቼ' : 'My Products'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSell}
            className="min-h-[44px] flex flex-col items-center justify-center cursor-pointer"
            aria-label={lang === 'am' ? 'ምርት ጨምር' : 'Add Product'}
          >
            <span className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform">
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('orders')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'orders' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <ShoppingBag
              className={`w-5 h-5 ${activeTab === 'orders' ? 'stroke-[2.4]' : 'stroke-[1.8]'}`}
            />
            <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
              {lang === 'am' ? 'ትዕዛዞች' : 'Orders'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('account')}
            className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'account' || activeTab === 'messages' || activeTab === 'seller-verify'
                ? 'text-emerald-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <User
              className={`w-5 h-5 ${
                activeTab === 'account' || activeTab === 'messages' || activeTab === 'seller-verify'
                  ? 'stroke-[2.4]'
                  : 'stroke-[1.8]'
              }`}
            />
            <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
              {t('navAccount')}
            </span>
            {unreadCount > 0 && (
              <span className="absolute top-1 right-3 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </nav>
    );
  }

  // BUYER BOTTOM NAVIGATION: Home | Categories | Favorites | Orders | Account
  return (
    <nav
      aria-label="Buyer Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-[60px] px-1">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'home' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Home className={`w-5 h-5 ${activeTab === 'home' ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
          <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
            {t('navHome')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('categories')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'categories' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Grid2X2
            className={`w-5 h-5 ${activeTab === 'categories' ? 'stroke-[2.4]' : 'stroke-[1.8]'}`}
          />
          <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
            {t('navCategories')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('favorites')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'favorites' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Heart
            className={`w-5 h-5 ${
              activeTab === 'favorites' ? 'stroke-[2.4] fill-emerald-50' : 'stroke-[1.8]'
            }`}
          />
          <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
            {t('navFavorites')}
          </span>
          {favoritesCount > 0 && (
            <span className="absolute top-1 right-3 text-[10px] font-bold text-emerald-700 tabular-nums">
              {favoritesCount > 9 ? '9+' : favoritesCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('orders')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'orders' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <ShoppingBag
            className={`w-5 h-5 ${activeTab === 'orders' ? 'stroke-[2.4]' : 'stroke-[1.8]'}`}
          />
          <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
            {lang === 'am' ? 'ትዕዛዞች' : 'Orders'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('account')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
            activeTab === 'account' || activeTab === 'messages' || activeTab === 'seller-verify'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <User
            className={`w-5 h-5 ${
              activeTab === 'account' || activeTab === 'messages' || activeTab === 'seller-verify'
                ? 'stroke-[2.4]'
                : 'stroke-[1.8]'
            }`}
          />
          <span className="text-[10px] font-medium tracking-tight truncate max-w-[64px]">
            {t('navAccount')}
          </span>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-3 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </button>
      </div>
    </nav>
  );
};

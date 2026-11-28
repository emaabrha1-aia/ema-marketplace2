import React, { useEffect, useMemo, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { AdminBottomSection, BottomNav } from './components/BottomNav';
import { HomeView } from './components/HomeView';
import { CategoriesView } from './components/CategoriesView';
import { NearbyMapView } from './components/NearbyMapView';
import { FavoritesView } from './components/FavoritesView';
import { OrdersView } from './components/OrdersView';
import { MessagesView } from './components/MessagesView';
import { AccountView } from './components/AccountView';
import { SellerDashboardView } from './components/SellerDashboardView';
import { FaydaVerificationView } from './components/FaydaVerificationView';
import { SuperAdminDashboardView } from './components/SuperAdminDashboardView';
import { BuyerAuthPanel } from './components/BuyerAuthPanel';
import { ProductDetailModal } from './components/ProductDetailModal';
import { SellModal } from './components/SellModal';
import { ReportModal } from './components/ReportModal';
import { PaymentModal } from './components/PaymentModal';
import { FirebaseSetupModal } from './components/FirebaseSetupModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  getOrCreateChatThread,
  subscribeAdvertisements,
  subscribeApprovedListings,
  subscribeCategories,
  subscribeUserListings,
  toggleFavoriteListing,
} from './lib/firestoreService';
import { isSafeHttpOrHashUrl } from './lib/contentModeration';
import {
  ActiveTab,
  AdvertisementSlide,
  Category,
  Language,
  Listing,
  Order,
} from './types/marketplace';
import { DEFAULT_CATEGORIES } from './data/ethiopia';
import { useT } from './i18n/translations';

const EmaMarketplaceApp: React.FC = () => {
  const {
    user,
    profile,
    privateInfo,
    appSettings,
    role,
    isAdmin,
    isBootstrapAdmin,
    isVerifiedSeller,
    favoriteIds,
    chats,
    orders,
    notifications,
    unreadNotificationsCount,
    blockedUsers,
    payments,
    unreadCount,
    signingIn,
    signInWithGoogle,
    logout,
    refreshProfile,
  } = useAuth();

  const [lang, setLang] = useState<Language>(() => {
    const saved = window.localStorage.getItem('ema_lang');
    return saved === 'am' ? 'am' : 'en';
  });
  const t = useT(lang);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [adminSection, setAdminSection] = useState<AdminBottomSection>('overview');
  const [listings, setListings] = useState<Listing[]>([]);
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES as Category[]);
  const [advertisements, setAdvertisements] = useState<AdvertisementSlide[]>([]);

  // Search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  // Active modals & deep links
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [sellModalOpen, setSellModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [reportingListing, setReportingListing] = useState<Listing | null>(null);
  const [reportingAccount, setReportingAccount] = useState<{ uid: string; name: string } | null>(
    null
  );
  const [payingContext, setPayingContext] = useState<{
    listing: Listing;
    orderId?: string;
    amountETB?: number;
  } | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'register' | 'login'>('register');
  const [accountInitialSection, setAccountInitialSection] = useState<
    'dashboard' | 'notifications' | 'profile'
  >('dashboard');
  const [mapFocusCoords, setMapFocusCoords] = useState<{
    lat: number;
    lng: number;
    label?: string;
  } | null>(null);
  const [showFirebaseGuide, setShowFirebaseGuide] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [quotaHit, setQuotaHit] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaHit(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'en' ? 'am' : 'en';
      window.localStorage.setItem('ema_lang', next);
      return next;
    });
  };

  // Subscribe to public approved listings, active categories & 5-slide advertisements
  useEffect(() => {
    setLoadingListings(true);
    const unsubListings = subscribeApprovedListings(
      (items) => {
        setListings(items);
        setLoadingListings(false);
      },
      () => {
        setLoadingListings(false);
      }
    );
    const unsubCategories = subscribeCategories(setCategories, false);
    const unsubAds = subscribeAdvertisements(setAdvertisements, false);
    return () => {
      unsubListings();
      unsubCategories();
      unsubAds();
    };
  }, []);

  // Subscribe to current seller's own listings for standalone Seller Dashboard tab
  useEffect(() => {
    if (!profile) {
      setMyListings([]);
      return;
    }
    const unsub = subscribeUserListings(profile.uid, setMyListings);
    return () => unsub();
  }, [profile?.uid]);

  // Support shared product link (?item=listingId)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const itemId = params.get('item');
    if (itemId && listings.length > 0) {
      const found = listings.find((l) => l.id === itemId);
      if (found) {
        setSelectedListing(found);
        params.delete('item');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }
  }, [listings]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const goToTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Strict Fayda Seller Posting Permission Gate
  const handleOpenSell = () => {
    if (!user || !profile) {
      goToTab('seller-verify');
      showToast(t('faydaSellGateError'));
      return;
    }
    if (profile.isSuspended) {
      showToast(t('suspendedWarning'));
      return;
    }
    if (!isVerifiedSeller) {
      goToTab('seller-verify');
      showToast(t('faydaSellGateError'));
      return;
    }
    setEditingListing(null);
    setSellModalOpen(true);
  };

  const handleToggleFavorite = async (listing: Listing) => {
    if (!user) {
      setAuthModalOpen(true);
      showToast(t('signInRequired'));
      return;
    }
    const isSaved = favoriteIds.includes(listing.id);
    await toggleFavoriteListing(user.uid, listing.id, isSaved);
    showToast(
      isSaved
        ? lang === 'am'
          ? 'ከተወዳጆች ተወግዷል'
          : 'Removed from favorites'
        : t('savedFavorite')
    );
  };

  const handleStartChat = async (listing: Listing) => {
    if (!user || !profile) {
      setSelectedListing(null);
      setAuthModalOpen(true);
      showToast(t('signInRequired'));
      return;
    }
    if (listing.sellerId === profile.uid) {
      showToast(t('cannotChatSelf'));
      return;
    }
    try {
      const thread = await getOrCreateChatThread(listing, profile);
      setSelectedListing(null);
      setActiveChatId(thread.id);
      goToTab('messages');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start conversation.');
    }
  };

  const handleOpenPayment = (listing: Listing, order?: Order) => {
    if (!user || !profile) {
      setSelectedListing(null);
      setAuthModalOpen(true);
      showToast(t('signInRequired'));
      return;
    }
    setSelectedListing(null);
    setPayingContext({
      listing,
      orderId: order?.id,
      amountETB: order?.totalETB ?? listing.price,
    });
  };

  const handlePayForOrder = (order: Order) => {
    if (!user || !profile) {
      setAuthModalOpen(true);
      return;
    }
    const existing = listings.find((l) => l.id === order.listingId);
    const fallbackListing: Listing = existing || {
      id: order.listingId,
      title: order.listingTitle,
      description: '',
      price: order.totalETB,
      originalPrice: 0,
      negotiable: false,
      categoryId: 'other',
      region: 'Addis Ababa',
      city: order.deliveryCity || 'Addis Ababa',
      subCity: '',
      approxLat: 9.0192,
      approxLng: 38.7525,
      condition: 'new',
      images: order.listingImage ? [order.listingImage] : [],
      sellerId: order.sellerId,
      sellerName: order.sellerName,
      sellerPhoto: '',
      sellerVerified: true,
      showPhone: false,
      sellerPhone: '',
      sellerTelebirrPhone: order.sellerTelebirrPhone || '',
      status: 'approved',
      isFeatured: false,
      isSpecialOffer: false,
      viewsCount: 0,
      reportCount: 0,
      rejectionReason: '',
      createdAt: null,
      updatedAt: null,
    };
    setPayingContext({
      listing: fallbackListing,
      orderId: order.id,
      amountETB: order.totalETB,
    });
  };

  const handleOpenReport = (listing: Listing) => {
    if (!user || !profile) {
      setSelectedListing(null);
      setAuthModalOpen(true);
      showToast(t('signInRequired'));
      return;
    }
    setReportingAccount(null);
    setReportingListing(listing);
  };

  const handleOpenReportAccount = (target: { uid: string; name: string }) => {
    if (!user || !profile) {
      setAuthModalOpen(true);
      showToast(t('signInRequired'));
      return;
    }
    setReportingListing(null);
    setReportingAccount(target);
  };

  const handleViewListingOnMap = (listing: Listing) => {
    setSelectedListing(null);
    setMapFocusCoords({
      lat: listing.approxLat,
      lng: listing.approxLng,
      label: listing.title,
    });
    goToTab('map');
  };

  const handleAdActionLink = (linkUrl: string) => {
    const clean = (linkUrl || '').trim();
    if (!clean || !isSafeHttpOrHashUrl(clean)) return;

    if (clean.startsWith('#category:')) {
      const catId = clean.replace('#category:', '').trim();
      setSelectedCategory(catId);
      setActiveTab('home');
      window.setTimeout(() => {
        document.getElementById('ema-catalog')?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
      return;
    }
    if (clean === '#action:sell' || clean === '#sell') {
      handleOpenSell();
      return;
    }
    if (clean === '#map') {
      goToTab('map');
      return;
    }
    if (clean === '#orders') {
      goToTab('orders');
      return;
    }
    if (clean === '#register' || clean === '#account') {
      if (!user) setAuthModalOpen(true);
      else goToTab('account');
      return;
    }
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      const a = document.createElement('a');
      a.href = clean;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {quotaHit && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-between gap-3 bg-amber-50 border-b border-amber-300 px-4 py-2 text-xs text-amber-950"
        >
          <span>
            Google Maps demo quota exceeded. Switch to your own Google Cloud API key to continue:{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold"
            >
              Quota &amp; Billing Guide
            </a>
          </span>
          <button
            type="button"
            onClick={() => setQuotaHit(false)}
            aria-label="Dismiss quota notice"
            className="font-bold px-2 py-0.5 rounded hover:bg-amber-200/70"
          >
            ×
          </button>
        </div>
      )}

      <Header
        activeTab={activeTab}
        role={role}
        isSignedIn={Boolean(user)}
        isAdmin={isAdmin}
        isVerifiedSeller={isVerifiedSeller}
        onSelectTab={goToTab}
        onOpenSell={handleOpenSell}
        onOpenLogin={() => {
          setAuthModalMode('login');
          setAuthModalOpen(true);
        }}
        lang={lang}
        onToggleLang={toggleLang}
        unreadCount={unreadCount}
        unreadNotificationsCount={unreadNotificationsCount}
        favoritesCount={favoriteIds.length}
      />

      <main className="flex-1">
        {activeTab === 'home' && (
          <HomeView
            listings={listings}
            loadingListings={loadingListings}
            categories={categories}
            advertisements={advertisements}
            appSettings={appSettings}
            lang={lang}
            onToggleLang={toggleLang}
            selectedCity={selectedCity}
            onSelectCity={setSelectedCity}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={setSelectedListing}
            onOpenCategoriesTab={() => goToTab('categories')}
            onOpenMap={() => goToTab('map')}
            onOpenSell={handleOpenSell}
            onOpenFirebaseGuide={() => setShowFirebaseGuide(true)}
            isSignedIn={Boolean(user)}
            onOpenAuth={() => {
              setAuthModalMode('register');
              setAuthModalOpen(true);
            }}
            isAdmin={isAdmin}
            onOpenAdmin={() => goToTab('admin')}
            onAdActionLink={handleAdActionLink}
          />
        )}

        {activeTab === 'categories' && (
          <CategoriesView
            categories={categories}
            listings={listings}
            lang={lang}
            onChooseCategory={(catId) => {
              setSelectedCategory(catId);
              setActiveTab('home');
              window.setTimeout(() => {
                document.getElementById('ema-catalog')?.scrollIntoView({ behavior: 'smooth' });
              }, 80);
            }}
          />
        )}

        {activeTab === 'map' && (
          <NearbyMapView
            listings={listings}
            categories={categories}
            lang={lang}
            favoriteIds={favoriteIds}
            initialFocusCoords={mapFocusCoords}
            onSelectListing={setSelectedListing}
            onToggleFavorite={handleToggleFavorite}
            onNotify={showToast}
          />
        )}

        {activeTab === 'favorites' && (
          <FavoritesView
            listings={listings}
            favoriteIds={favoriteIds}
            categories={categories}
            lang={lang}
            isSignedIn={Boolean(user)}
            onToggleFavorite={handleToggleFavorite}
            onSelectListing={setSelectedListing}
            onSignIn={() => setAuthModalOpen(true)}
            onBrowseHome={() => goToTab('home')}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersView
            profile={profile}
            orders={orders}
            payments={payments}
            listings={listings}
            lang={lang}
            defaultScope={isVerifiedSeller ? 'seller' : 'buyer'}
            onOpenAuth={() => setAuthModalOpen(true)}
            onPayForOrder={handlePayForOrder}
            onNotify={showToast}
          />
        )}

        {activeTab === 'messages' && (
          <MessagesView
            chats={chats}
            blockedUsers={blockedUsers}
            profile={profile}
            lang={lang}
            initialChatId={activeChatId}
            onRequireSignIn={() => setAuthModalOpen(true)}
            onReportAccount={handleOpenReportAccount}
            onNotify={showToast}
          />
        )}

        {activeTab === 'seller-dashboard' && profile && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
            <div className="mb-6">
              <h1 className="font-display text-2xl font-extrabold text-slate-950">
                {lang === 'am' ? 'የሻጭ ዳሽቦርድ' : 'Seller Dashboard'}
              </h1>
              <p className="text-sm text-slate-500 mt-1">
                {lang === 'am'
                  ? 'ምርቶችዎን፣ የደንበኛ ትዕዛዞችን፣ ሽያጮችን እና የቴሌብር ስልክ ቁጥርዎን እዚህ ያስተዳድሩ።'
                  : 'Manage your own products, customer orders, sales, and Telebirr payment confirmations.'}
              </p>
            </div>
            <SellerDashboardView
              profile={profile}
              isAdmin={isAdmin}
              isVerifiedSeller={isVerifiedSeller}
              myListings={myListings}
              orders={orders}
              payments={payments}
              unreadCount={unreadCount}
              favoritesCount={favoriteIds.length}
              lang={lang}
              onOpenSell={handleOpenSell}
              onOpenFaydaVerify={() => goToTab('seller-verify')}
              onEditListing={(lst) => {
                setEditingListing(lst);
                setSellModalOpen(true);
              }}
              onSelectListing={setSelectedListing}
              onOpenMessages={() => goToTab('messages')}
              onOpenFavorites={() => goToTab('favorites')}
              onOpenAccountSettings={() => {
                setAccountInitialSection('profile');
                goToTab('account');
              }}
              onRefreshProfile={refreshProfile}
              onNotify={showToast}
            />
          </div>
        )}

        {activeTab === 'account' && (
          <AccountView
            profile={profile}
            privateInfo={privateInfo}
            role={role}
            isAdmin={isAdmin}
            isVerifiedSeller={isVerifiedSeller}
            orders={orders}
            payments={payments}
            notifications={notifications}
            unreadNotificationsCount={unreadNotificationsCount}
            lang={lang}
            onToggleLang={toggleLang}
            unreadCount={unreadCount}
            favoritesCount={favoriteIds.length}
            onLogout={logout}
            onRefreshProfile={refreshProfile}
            onRedirectHome={() => goToTab('home')}
            onOpenSell={handleOpenSell}
            onOpenFaydaVerify={() => goToTab('seller-verify')}
            onOpenSellerDashboard={() => goToTab('seller-dashboard')}
            onOpenOrders={() => goToTab('orders')}
            onEditListing={(lst) => {
              setEditingListing(lst);
              setSellModalOpen(true);
            }}
            onSelectListing={setSelectedListing}
            onOpenMessages={() => goToTab('messages')}
            onOpenFavorites={() => goToTab('favorites')}
            onOpenAdmin={() => goToTab('admin')}
            onOpenFirebaseGuide={() => setShowFirebaseGuide(true)}
            onNotify={showToast}
            initialSection={accountInitialSection}
          />
        )}

        {activeTab === 'seller-verify' && (
          <FaydaVerificationView
            profile={profile}
            isAdmin={isAdmin}
            lang={lang}
            signingIn={signingIn}
            onSignInGoogle={signInWithGoogle}
            onRefreshProfile={refreshProfile}
            onBack={() => goToTab('account')}
            onOpenSell={handleOpenSell}
            onOpenSetupGuide={() => setShowFirebaseGuide(true)}
            onNotify={showToast}
          />
        )}

        {activeTab === 'admin' && isAdmin && profile && (
          <SuperAdminDashboardView
            adminProfile={profile}
            isBootstrapAdmin={isBootstrapAdmin}
            lang={lang}
            initialSection={adminSection}
            onNotify={showToast}
            onSelectListing={setSelectedListing}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        activeAdminSection={adminSection}
        role={role}
        isAdmin={isAdmin}
        isVerifiedSeller={isVerifiedSeller}
        onSelectTab={goToTab}
        onSelectAdminSection={(sec) => {
          setAdminSection(sec);
          goToTab('admin');
        }}
        onOpenSell={handleOpenSell}
        lang={lang}
        unreadCount={unreadCount + unreadNotificationsCount}
        favoritesCount={favoriteIds.length}
      />

      {/* Buyer Registration / Login Modal */}
      {authModalOpen && (
        <BuyerAuthPanel
          lang={lang}
          initialMode={authModalMode}
          isModal
          onClose={() => setAuthModalOpen(false)}
          onSuccessRedirectHome={() => {
            setAuthModalOpen(false);
            goToTab('home');
          }}
          onNotify={showToast}
        />
      )}

      {/* Product Details Modal */}
      {selectedListing && (
        <ProductDetailModal
          listing={selectedListing}
          category={categoryMap.get(selectedListing.categoryId)}
          lang={lang}
          isFavorite={favoriteIds.includes(selectedListing.id)}
          isOwner={Boolean(profile && selectedListing.sellerId === profile.uid)}
          isSignedIn={Boolean(user)}
          buyerProfile={profile}
          buyerPrivateInfo={privateInfo}
          onClose={() => setSelectedListing(null)}
          onToggleFavorite={handleToggleFavorite}
          onStartChat={handleStartChat}
          onOpenPayment={handleOpenPayment}
          onOpenReport={handleOpenReport}
          onRequireAuth={() => {
            setSelectedListing(null);
            setAuthModalOpen(true);
          }}
          onViewOnMap={handleViewListingOnMap}
          onOpenOrders={() => goToTab('orders')}
          onNotify={showToast}
          onEditListing={(lst) => {
            setSelectedListing(null);
            setEditingListing(lst);
            setSellModalOpen(true);
          }}
        />
      )}

      {/* Sell / Edit Listing Modal (Fayda-Verified Sellers Only, Owner-Only Edit) */}
      {sellModalOpen && profile && (
        <SellModal
          lang={lang}
          categories={categories}
          profile={profile}
          privateInfo={privateInfo}
          isAdmin={isAdmin}
          editingListing={editingListing}
          onClose={() => {
            setSellModalOpen(false);
            setEditingListing(null);
          }}
          onSuccess={showToast}
        />
      )}

      {/* Telebirr Phone-Number Payment Modal */}
      {payingContext && profile && (
        <PaymentModal
          listing={payingContext.listing}
          buyer={profile}
          lang={lang}
          orderId={payingContext.orderId}
          amountETB={payingContext.amountETB}
          onClose={() => setPayingContext(null)}
          onCreated={showToast}
        />
      )}

      {/* Report Listing or User Account Modal */}
      {(reportingListing || reportingAccount) && profile && (
        <ReportModal
          listing={reportingListing}
          reportedAccount={reportingAccount}
          reporter={profile}
          lang={lang}
          onClose={() => {
            setReportingListing(null);
            setReportingAccount(null);
          }}
          onSubmitted={showToast}
        />
      )}

      {/* Firebase, Fayda & Payment Setup Guide Modal */}
      {showFirebaseGuide && (
        <FirebaseSetupModal lang={lang} onClose={() => setShowFirebaseGuide(false)} />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed top-16 md:top-20 right-4 z-[70] max-w-sm rounded-xl bg-slate-950 text-white px-4 py-3 text-xs font-semibold shadow-lg border border-slate-800"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <EmaMarketplaceApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}

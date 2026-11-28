import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  BadgeCheck,
  Check,
  Compass,
  Copy,
  LocateFixed,
  MapPin,
  Navigation,
  Send,
  Share2,
  Shield,
  SlidersHorizontal,
  Store,
  Users,
  X,
} from 'lucide-react';
import {
  ETHIOPIAN_CITIES,
  ETHIOPIAN_REGIONS,
  getCityInfo,
  haversineKm,
} from '../data/ethiopia';
import {
  subscribeNearbyVerifiedSellers,
  subscribeOptedInBuyers,
} from '../lib/firestoreService';
import {
  BuyerRecord,
  Category,
  Language,
  Listing,
  UserProfile,
} from '../types/marketplace';
import { formatETB, useT } from '../i18n/translations';

interface NearbyMapViewProps {
  listings: Listing[];
  categories: Category[];
  lang: Language;
  favoriteIds: string[];
  initialFocusCoords?: { lat: number; lng: number; label?: string } | null;
  onSelectListing: (listing: Listing) => void;
  onToggleFavorite: (listing: Listing) => void;
  onNotify: (msg: string) => void;
}

type MapFilterMode = 'all' | 'products' | 'sellers' | 'buyers';
const DISTANCE_OPTIONS = [0, 5, 15, 50, 200] as const;

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface CameraTarget {
  lat: number;
  lng: number;
  zoom: number;
  nonce: number;
}

// Inner camera controller using useMap() so user dragging/zooming stays free
// while clicking Current Location or selecting a city actively pans & zooms the map.
const MapCameraController: React.FC<{ target: CameraTarget | null }> = ({ target }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !target) return;
    map.panTo({ lat: target.lat, lng: target.lng });
    map.setZoom(target.zoom);
  }, [map, target]);

  return null;
};

export const NearbyMapView: React.FC<NearbyMapViewProps> = ({
  listings,
  categories,
  lang,
  initialFocusCoords,
  onSelectListing,
  onNotify,
}) => {
  const t = useT(lang);

  const [verifiedSellers, setVerifiedSellers] = useState<UserProfile[]>([]);
  const [optedInBuyers, setOptedInBuyers] = useState<BuyerRecord[]>([]);
  const [selectedRegion, setSelectedRegion] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(0);
  const [filterMode, setFilterMode] = useState<MapFilterMode>('all');

  // Explicit revocable device GPS consent state — never invokes geolocation silently on mount
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    null
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [copiedLocLink, setCopiedLocLink] = useState(false);

  // Camera pan/zoom trigger
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);

  const [selectedMarker, setSelectedMarker] = useState<
    | { kind: 'listing'; item: Listing }
    | { kind: 'seller'; seller: UserProfile }
    | { kind: 'buyer'; buyer: BuyerRecord }
    | { kind: 'user'; coords: { lat: number; lng: number } }
    | null
  >(null);

  useEffect(() => {
    const unsubSellers = subscribeNearbyVerifiedSellers(setVerifiedSellers);
    const unsubBuyers = subscribeOptedInBuyers(setOptedInBuyers);
    return () => {
      unsubSellers();
      unsubBuyers();
    };
  }, []);

  // Pan to initial focused listing coords when navigated from "View on Map"
  useEffect(() => {
    if (initialFocusCoords) {
      setCameraTarget({
        lat: initialFocusCoords.lat,
        lng: initialFocusCoords.lng,
        zoom: 14,
        nonce: Date.now(),
      });
    }
  }, [initialFocusCoords]);

  const handleRequestGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsError(
        lang === 'am'
          ? 'ይህ መሳሪያ GPS አይደግፍም። እባክዎ ከተማዎን በእጅ ይምረጡ።'
          : 'GPS is not supported on this device. Please select your Ethiopian city manually below.'
      );
      return;
    }

    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const realCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        };
        setGpsCoords(realCoords);
        setGpsEnabled(true);
        setGpsLoading(false);
        setSelectedMarker({ kind: 'user', coords: realCoords });
        setCameraTarget({
          lat: realCoords.lat,
          lng: realCoords.lng,
          zoom: 15,
          nonce: Date.now(),
        });
        if (radiusKm === 0) setRadiusKm(50);
        onNotify(
          lang === 'am'
            ? 'ትክክለኛ የመሳሪያዎ ቦታ ተገኝቷል እና ካርታው ላይ ቀርቧል።'
            : 'Current device location found and centered on the map.'
        );
      },
      (err) => {
        setGpsLoading(false);
        setGpsEnabled(false);
        const msg =
          err.code === err.PERMISSION_DENIED
            ? lang === 'am'
              ? 'የቦታ ፈቃድ ተከልክሏል። ከታች ከተማ ወይም ክልል በእጅ መምረጥ ይችላሉ።'
              : 'Location permission was declined. You can select your city or region manually below.'
            : lang === 'am'
              ? 'የGPS ምልክት ማግኘት አልተቻለም። እባክዎ የመሳሪያዎን GPS ያብሩ ወይም ከተማ በእጅ ይምረጡ።'
              : 'Unable to acquire GPS signal right now. Please enable device Location Services or choose your city manually.';
        setGpsError(msg);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  const handleRevokeGps = () => {
    setGpsEnabled(false);
    setGpsCoords(null);
    setGpsError(null);
    if (selectedMarker?.kind === 'user') setSelectedMarker(null);
    onNotify(lang === 'am' ? 'የGPS ቦታ ማጋራት ቆሟል' : 'Device GPS location cleared.');
  };

  // Explicit consent-gated Share Location URLs (Telegram, WhatsApp, Copy)
  const shareLocationLinks = useMemo(() => {
    if (!gpsEnabled || !gpsCoords) return null;
    const mapsUrl = `https://www.google.com/maps?q=${gpsCoords.lat},${gpsCoords.lng}`;
    const shareText =
      lang === 'am'
        ? `የእኔ የአሁኑ ቦታ በEMA (እማ) ገበያ፡ ${mapsUrl}`
        : `My current location shared via EMA Marketplace: ${mapsUrl}`;
    return {
      mapsUrl,
      telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(mapsUrl)}&text=${encodeURIComponent(
        lang === 'am' ? 'የእኔ ቦታ በEMA ገበያ' : 'My location via EMA Marketplace'
      )}`,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    };
  }, [gpsEnabled, gpsCoords, lang]);

  const handleCopyLocationLink = async () => {
    if (!shareLocationLinks) return;
    try {
      await navigator.clipboard.writeText(shareLocationLinks.mapsUrl);
      setCopiedLocLink(true);
      onNotify(lang === 'am' ? 'የቦታ ሊንክ ተቀድቷል።' : 'Google Maps location link copied.');
      window.setTimeout(() => setCopiedLocLink(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Determine active distance origin: GPS (if consented) OR selected manual city (else Addis Ababa center)
  const originPoint = useMemo(() => {
    if (gpsEnabled && gpsCoords) return gpsCoords;
    if (selectedCity) {
      const city = getCityInfo(selectedCity);
      return { lat: city.lat, lng: city.lng };
    }
    return { lat: 9.0192, lng: 38.7525 };
  }, [gpsEnabled, gpsCoords, selectedCity]);

  const hasActiveOrigin = Boolean((gpsEnabled && gpsCoords) || selectedCity);

  const regionCities = useMemo(() => {
    if (!selectedRegion) return ETHIOPIAN_CITIES;
    return ETHIOPIAN_CITIES.filter((c) => c.regionEn === selectedRegion);
  }, [selectedRegion]);

  const filteredListings = useMemo(() => {
    return listings
      .map((item) => ({
        item,
        distanceKm: haversineKm(originPoint.lat, originPoint.lng, item.approxLat, item.approxLng),
      }))
      .filter(({ item, distanceKm }) => {
        if (selectedRegion && item.region !== selectedRegion) return false;
        if (selectedCity && item.city !== selectedCity) return false;
        if (selectedCategory && item.categoryId !== selectedCategory) return false;
        if (radiusKm > 0 && distanceKm > radiusKm) return false;
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [listings, originPoint, selectedRegion, selectedCity, selectedCategory, radiusKm]);

  const filteredSellers = useMemo(() => {
    return verifiedSellers
      .map((seller) => ({
        seller,
        distanceKm: haversineKm(originPoint.lat, originPoint.lng, seller.approxLat, seller.approxLng),
      }))
      .filter(({ seller, distanceKm }) => {
        if (selectedRegion && seller.region !== selectedRegion) return false;
        if (selectedCity && seller.city !== selectedCity) return false;
        if (radiusKm > 0 && distanceKm > radiusKm) return false;
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [verifiedSellers, originPoint, selectedRegion, selectedCity, radiusKm]);

  const filteredBuyers = useMemo(() => {
    return optedInBuyers
      .map((buyer) => ({
        buyer,
        distanceKm: haversineKm(originPoint.lat, originPoint.lng, buyer.approxLat, buyer.approxLng),
      }))
      .filter(({ buyer, distanceKm }) => {
        if (selectedRegion && buyer.region !== selectedRegion) return false;
        if (selectedCity && buyer.city !== selectedCity) return false;
        if (radiusKm > 0 && distanceKm > radiusKm) return false;
        return true;
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [optedInBuyers, originPoint, selectedRegion, selectedCity, radiusKm]);

  const handleSelectCity = (cityName: string) => {
    setSelectedCity(cityName);
    if (cityName) {
      const info = getCityInfo(cityName);
      setCameraTarget({
        lat: info.lat,
        lng: info.lng,
        zoom: 12,
        nonce: Date.now(),
      });
    } else if (!gpsEnabled) {
      setCameraTarget({
        lat: 9.0192,
        lng: 38.7525,
        zoom: 6,
        nonce: Date.now(),
      });
    }
  };

  const showProductsOnMap = filterMode === 'all' || filterMode === 'products';
  const showSellersOnMap = filterMode === 'all' || filterMode === 'sellers';
  const showBuyersOnMap = filterMode === 'all' || filterMode === 'buyers';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-14">
      {/* Header & Current Location GPS Consent Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">{t('nearbyTitle')}</h1>
          <p className="text-sm text-slate-500 mt-1">{t('nearbySubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRequestGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            <LocateFixed className="w-4 h-4" />
            {gpsLoading
              ? t('loading')
              : gpsEnabled
                ? lang === 'am'
                  ? 'ወደ አሁኑ ቦታዬ አድስ'
                  : 'Re-Center Current Location'
                : lang === 'am'
                  ? 'የአሁኑ ቦታዬ (GPS)'
                  : 'Current Location (GPS)'}
          </button>

          {gpsEnabled && (
            <button
              type="button"
              onClick={handleRevokeGps}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 px-3.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              {t('revokeGpsBtn')}
            </button>
          )}
        </div>
      </div>

      {/* Share Location Bar (STRICTLY enabled only after explicit user GPS consent) */}
      {shareLocationLinks ? (
        <div className="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Navigation className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-950">
              <div className="font-bold">
                {lang === 'am' ? 'የመሳሪያዎ ቦታ ዝግጁ ነው' : 'Live Device Location Active'}{' '}
                <span className="font-mono font-normal text-emerald-800">
                  ({gpsCoords?.lat.toFixed(5)}, {gpsCoords?.lng.toFixed(5)})
                </span>
              </div>
              <p className="text-emerald-800 mt-0.5">
                {lang === 'am'
                  ? 'ቦታዎን በግልጽ ፈቃድዎ በTelegram ወይም WhatsApp ማጋራት ይችላሉ።'
                  : 'Share your current pin securely via Telegram or WhatsApp — shared only when you click below.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={shareLocationLinks.telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 text-xs font-bold transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{lang === 'am' ? 'በTelegram አጋራ' : 'Share on Telegram'}</span>
            </a>
            <a
              href={shareLocationLinks.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{lang === 'am' ? 'በWhatsApp አጋራ' : 'Share on WhatsApp'}</span>
            </a>
            <button
              type="button"
              onClick={handleCopyLocationLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              {copiedLocLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLocLink ? 'Copied' : lang === 'am' ? 'ሊንክ ቅዳ' : 'Copy Pin'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mb-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3 text-xs text-slate-700">
          <Shield className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-slate-900">{t('gpsConsentTitle')}: </span>
            {t('gpsConsentDesc')}{' '}
            {lang === 'am'
              ? 'በTelegram እና WhatsApp ቦታ ለማጋራት መጀመሪያ "የአሁኑ ቦታዬ (GPS)" ቁልፍን ይጫኑ።'
              : 'Click "Current Location (GPS)" above to center on your real location and unlock Telegram / WhatsApp location sharing.'}
          </div>
        </div>
      )}

      {gpsError && (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {gpsError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {t('regionLabel')}
          </label>
          <select
            value={selectedRegion}
            onChange={(e) => {
              setSelectedRegion(e.target.value);
              setSelectedCity('');
            }}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600"
          >
            <option value="">{t('allRegions')}</option>
            {ETHIOPIAN_REGIONS.map((reg) => (
              <option key={reg.id} value={reg.nameEn}>
                {lang === 'am' ? reg.nameAm : reg.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {t('cityLabel')}
          </label>
          <select
            value={selectedCity}
            onChange={(e) => handleSelectCity(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600"
          >
            <option value="">{t('allEthiopia')}</option>
            {regionCities.map((c) => (
              <option key={c.nameEn} value={c.nameEn}>
                {lang === 'am' ? c.nameAm : c.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {t('categoryLabel')}
          </label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600"
          >
            <option value="">{t('allCategories')}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {lang === 'am' ? cat.nameAm : cat.nameEn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {t('distanceFilterLabel')}
          </label>
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-600"
          >
            {DISTANCE_OPTIONS.map((km) => (
              <option key={km} value={km}>
                {km === 0 ? t('anyDistance') : `≤ ${km} km`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
            {lang === 'am' ? 'እይታ' : 'Show on Map'}
          </label>
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                ['all', lang === 'am' ? 'ሁሉም' : 'All'],
                ['products', lang === 'am' ? 'ምርት' : 'Items'],
                ['sellers', lang === 'am' ? 'ሻጭ' : 'Sellers'],
                ['buyers', lang === 'am' ? 'ገዢ' : 'Buyers'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  filterMode === mode
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Google Map Canvas */}
      <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-100 shadow-sm mb-8">
        <div className="h-[430px] md:h-[520px] w-full relative">
          {MAPS_API_KEY ? (
            <APIProvider
              apiKey={MAPS_API_KEY}
              libraries={['marker']}
              language={lang === 'am' ? 'am' : 'en'}
              region="ET"
            >
              <GoogleMap
                defaultCenter={{ lat: 9.0192, lng: 38.7525 }}
                defaultZoom={6}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onClick={() => setSelectedMarker(null)}
                className="w-full h-full"
              >
                <MapCameraController target={cameraTarget} />

                {/* Actual Consented User Device GPS Marker */}
                {gpsEnabled && gpsCoords && (
                  <AdvancedMarker
                    position={{ lat: gpsCoords.lat, lng: gpsCoords.lng }}
                    title={lang === 'am' ? 'የእርስዎ ቦታ' : 'Your Current Location'}
                    onClick={() => setSelectedMarker({ kind: 'user', coords: gpsCoords })}
                  >
                    <Pin background="#0F172A" borderColor="#34D399" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                )}

                {/* Nearby Product Markers (Emerald) */}
                {showProductsOnMap &&
                  filteredListings.map(({ item }) => (
                    <AdvancedMarker
                      key={`listing-${item.id}`}
                      position={{ lat: item.approxLat, lng: item.approxLng }}
                      title={item.title}
                      onClick={() => setSelectedMarker({ kind: 'listing', item })}
                    >
                      <Pin background="#059669" borderColor="#064E3B" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  ))}

                {/* Nearby Verified Seller Markers (Sky Blue) */}
                {showSellersOnMap &&
                  filteredSellers.map(({ seller }) => (
                    <AdvancedMarker
                      key={`seller-${seller.uid}`}
                      position={{ lat: seller.approxLat, lng: seller.approxLng }}
                      title={seller.displayName}
                      onClick={() => setSelectedMarker({ kind: 'seller', seller })}
                    >
                      <Pin background="#0284C7" borderColor="#0C4A6E" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  ))}

                {/* Opted-In Buyer Location Markers (Violet) */}
                {showBuyersOnMap &&
                  filteredBuyers.map(({ buyer }) => (
                    <AdvancedMarker
                      key={`buyer-${buyer.uid}`}
                      position={{ lat: buyer.approxLat, lng: buyer.approxLng }}
                      title={buyer.displayName}
                      onClick={() => setSelectedMarker({ kind: 'buyer', buyer })}
                    >
                      <Pin background="#7C3AED" borderColor="#4C1D95" glyphColor="#FFFFFF" />
                    </AdvancedMarker>
                  ))}

                {/* Selected Marker InfoWindows */}
                {selectedMarker && selectedMarker.kind === 'user' && (
                  <InfoWindow
                    position={selectedMarker.coords}
                    onCloseClick={() => setSelectedMarker(null)}
                  >
                    <div className="w-48 p-1 text-slate-900">
                      <div className="text-xs font-bold text-slate-950">
                        {lang === 'am' ? 'የእርስዎ የአሁኑ ቦታ' : 'Your Current Location'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                        {selectedMarker.coords.lat.toFixed(5)}, {selectedMarker.coords.lng.toFixed(5)}
                      </div>
                    </div>
                  </InfoWindow>
                )}

                {selectedMarker && selectedMarker.kind === 'listing' && (
                  <InfoWindow
                    position={{
                      lat: selectedMarker.item.approxLat,
                      lng: selectedMarker.item.approxLng,
                    }}
                    onCloseClick={() => setSelectedMarker(null)}
                  >
                    <div className="w-56 p-1 text-slate-900">
                      <img
                        src={selectedMarker.item.images[0]}
                        alt={selectedMarker.item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-24 object-cover rounded-lg mb-2 bg-slate-100"
                      />
                      <div className="text-sm font-bold text-emerald-700 tabular-nums">
                        {formatETB(selectedMarker.item.price, lang)}
                      </div>
                      <div className="text-xs font-semibold text-slate-900 line-clamp-2 mt-0.5">
                        {selectedMarker.item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {selectedMarker.item.city}
                        {selectedMarker.item.subCity ? `, ${selectedMarker.item.subCity}` : ''}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectListing(selectedMarker.item)}
                        className="mt-2 w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {lang === 'am' ? 'ዝርዝር ይመልከቱ' : 'View Product'}
                      </button>
                    </div>
                  </InfoWindow>
                )}

                {selectedMarker && selectedMarker.kind === 'seller' && (
                  <InfoWindow
                    position={{
                      lat: selectedMarker.seller.approxLat,
                      lng: selectedMarker.seller.approxLng,
                    }}
                    onCloseClick={() => setSelectedMarker(null)}
                  >
                    <div className="w-52 p-1 text-slate-900">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-950">
                        <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="truncate">{selectedMarker.seller.displayName}</span>
                      </div>
                      <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                        {t('verifiedSellerBadge')}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {selectedMarker.seller.city}, {selectedMarker.seller.region}
                      </div>
                      {selectedMarker.seller.bio && (
                        <p className="text-[11px] text-slate-600 mt-1.5 line-clamp-2">
                          {selectedMarker.seller.bio}
                        </p>
                      )}
                    </div>
                  </InfoWindow>
                )}

                {selectedMarker && selectedMarker.kind === 'buyer' && (
                  <InfoWindow
                    position={{
                      lat: selectedMarker.buyer.approxLat,
                      lng: selectedMarker.buyer.approxLng,
                    }}
                    onCloseClick={() => setSelectedMarker(null)}
                  >
                    <div className="w-48 p-1 text-slate-900">
                      <div className="text-xs font-bold text-slate-950 truncate">
                        {selectedMarker.buyer.displayName}
                      </div>
                      <div className="text-[11px] text-violet-700 font-medium mt-0.5">
                        {lang === 'am' ? 'ቦታውን ያጋራ ገዢ' : 'Opted-In EMA Buyer'}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {selectedMarker.buyer.city}, {selectedMarker.buyer.region}
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
              <Compass className="w-10 h-10 text-emerald-600 mb-3" />
              <div className="text-sm font-bold text-slate-900">
                {lang === 'am' ? 'የGoogle ካርታ ቁልፍ በመጠባበቅ ላይ' : 'Interactive Map Ready'}
              </div>
              <p className="text-xs text-slate-500 max-w-md mt-1">
                {lang === 'am'
                  ? 'ካርታው እንዲታይ VITE_GOOGLE_MAPS_API_KEY ያዋቅሩ። በአቅራቢያ ያሉ ምርቶች እና ሻጮች ከታች ይታያሉ።'
                  : 'Nearby products, sellers, and opted-in buyers remain searchable below by region, city, and distance.'}
              </p>
            </div>
          )}
        </div>

        {/* Map Legend Footer */}
        <div className="bg-white border-t border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-4">
            {gpsEnabled && (
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900 ring-2 ring-emerald-400" />
                {lang === 'am' ? 'የእርስዎ ቦታ' : 'You'}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              {t('mapFilterProducts')} ({filteredListings.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-600" />
              {t('mapFilterSellers')} ({filteredSellers.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-violet-600" />
              {lang === 'am' ? 'ገዢዎች' : 'Buyers'} ({filteredBuyers.length})
            </span>
          </div>
          {(selectedRegion || selectedCity || selectedCategory || radiusKm > 0) && (
            <button
              type="button"
              onClick={() => {
                setSelectedRegion('');
                setSelectedCity('');
                setSelectedCategory('');
                setRadiusKm(0);
              }}
              className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {t('clearFilters')}
            </button>
          )}
        </div>
      </div>

      {/* Synchronized Nearby Products, Sellers & Opted-In Buyers Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Nearby Products Column */}
        {showProductsOnMap && (
          <div className={showSellersOnMap || showBuyersOnMap ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
                {t('mapFilterProducts')} ({filteredListings.length})
              </h2>
            </div>

            {filteredListings.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
                {t('noListingsYet')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredListings.map(({ item, distanceKm }) => (
                  <div
                    key={item.id}
                    onClick={() => onSelectListing(item)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onSelectListing(item);
                    }}
                    className="group cursor-pointer rounded-2xl border border-slate-200 bg-white p-3 flex gap-3 hover:border-emerald-300 hover:shadow-md transition-all"
                  >
                    <img
                      src={item.images[0]}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-xl object-cover bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-sm font-bold text-emerald-700 tabular-nums">
                          {formatETB(item.price, lang)}
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 mt-0.5 group-hover:text-emerald-700">
                          {item.title}
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 mt-2">
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          {item.city}
                          {item.subCity ? `, ${item.subCity}` : ''}
                        </span>
                        {hasActiveOrigin && (
                          <span className="font-semibold text-slate-700 tabular-nums">
                            ~{Math.max(1, Math.round(distanceKm))} km
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Side Column: Verified Sellers & Opted-In Buyers */}
        {(showSellersOnMap || showBuyersOnMap) && (
          <div className={`${showProductsOnMap ? 'lg:col-span-1' : 'lg:col-span-3'} space-y-6`}>
            {showSellersOnMap && (
              <div>
                <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2 mb-3">
                  <Store className="w-4 h-4 text-sky-700" />
                  {t('mapFilterSellers')} ({filteredSellers.length})
                </h2>

                {filteredSellers.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 leading-relaxed">
                    {lang === 'am'
                      ? 'በዚህ ክልል ውስጥ የቦታ ማጋራትን የፈቀዱ የተረጋገጡ ሻጮች ገና የሉም።'
                      : 'No verified sellers have opted into public city discovery in this radius yet.'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredSellers.map(({ seller, distanceKm }) => (
                      <div
                        key={seller.uid}
                        onClick={() => {
                          setSelectedMarker({ kind: 'seller', seller });
                          setCameraTarget({
                            lat: seller.approxLat,
                            lng: seller.approxLng,
                            zoom: 13,
                            nonce: Date.now(),
                          });
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            setSelectedMarker({ kind: 'seller', seller });
                          }
                        }}
                        className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 hover:border-sky-300 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-bold text-sm overflow-hidden shrink-0">
                            {seller.photoURL ? (
                              <img
                                src={seller.photoURL}
                                alt={seller.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              seller.displayName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-950 truncate">
                                {seller.displayName}
                              </span>
                              <BadgeCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                            </div>
                            <div className="text-xs text-slate-500 flex items-center justify-between gap-2 mt-0.5">
                              <span className="truncate">
                                {seller.city}, {seller.region}
                              </span>
                              {hasActiveOrigin && (
                                <span className="font-semibold text-slate-700 tabular-nums shrink-0">
                                  ~{Math.max(1, Math.round(distanceKm))} km
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {showBuyersOnMap && (
              <div>
                <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-violet-700" />
                  {lang === 'am' ? 'ቦታ ያጋሩ ገዢዎች' : 'Opted-In Buyers'} ({filteredBuyers.length})
                </h2>

                {filteredBuyers.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                    {lang === 'am'
                      ? 'በአሁኑ ጊዜ ቦታቸውን ለማጋራት የመረጡ ገዢዎች የሉም።'
                      : 'No buyers have opted into map visibility yet. Buyers can enable approximate city sharing in Account Settings.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredBuyers.map(({ buyer, distanceKm }) => (
                      <div
                        key={buyer.uid}
                        onClick={() => {
                          setSelectedMarker({ kind: 'buyer', buyer });
                          setCameraTarget({
                            lat: buyer.approxLat,
                            lng: buyer.approxLng,
                            zoom: 13,
                            nonce: Date.now(),
                          });
                        }}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            setSelectedMarker({ kind: 'buyer', buyer });
                          }
                        }}
                        className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 hover:border-violet-300 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {buyer.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {buyer.city}, {buyer.region}
                          </div>
                        </div>
                        {hasActiveOrigin && (
                          <span className="text-[11px] font-semibold text-violet-700 tabular-nums shrink-0">
                            ~{Math.max(1, Math.round(distanceKm))} km
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

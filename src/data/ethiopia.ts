import { Category, ListingCondition } from '../types/marketplace';

export const HERO_IMAGE_URL = '/src/assets/images/ema_hero_marketplace_1795811535318.jpg';

export const PRODUCT_ASSETS = {
  phone: '/src/assets/images/product_phone_flagship_1795811535014.jpg',
  suv: '/src/assets/images/product_toyota_suv_1795811538401.jpg',
  apartment: '/src/assets/images/product_bole_apartment_1795811538030.jpg',
  laptop: '/src/assets/images/product_laptop_pro_1795811538123.jpg',
  furniture: '/src/assets/images/product_furniture_sofa_1795811539860.jpg',
  hero: HERO_IMAGE_URL,
} as const;

export const THEME_PRESETS = {
  emerald: { label: 'EMA Emerald', primary: '#059669', dark: '#047857', soft: '#ecfdf5' },
  forest: { label: 'Highland Forest', primary: '#15803d', dark: '#166534', soft: '#f0fdf4' },
  teal: { label: 'Rift Teal', primary: '#0d9488', dark: '#0f766e', soft: '#f0fdfa' },
  slate: { label: 'Obsidian Slate', primary: '#0f172a', dark: '#020617', soft: '#f1f5f9' },
  gold: { label: 'Addis Gold', primary: '#b45309', dark: '#92400e', soft: '#fffbeb' },
} as const;

export const DEFAULT_APP_SETTINGS = {
  id: 'global',
  appName: 'EMA',
  appNameAm: 'እማ',
  logoUrl: '',
  primaryColor: '#059669',
  themePreset: 'emerald' as const,
  showAdSlider: true,
  showFeaturedSection: true,
  showCategoriesBar: true,
  autoModerationEnabled: true,
  documentRetentionDays: 90,
  marketplacePolicies:
    'All sellers must complete Fayda document submission and accept the EMA Seller Agreement. Prohibited, illegal, counterfeit, or explicit listings are blocked and removed. Buyers should inspect items in public places before confirming Telebirr transfers.',
  customLocations: [] as string[],
};

export const DEFAULT_ADVERTISEMENTS = [
  {
    id: 'ad_slide_1',
    slot: 1,
    titleEn: 'Verified Electronics & Flagship Phones',
    titleAm: 'የተረጋገጡ ኤሌክትሮኒክስ እና ዘመናዊ ስልኮች',
    subtitleEn: 'Shop factory-unlocked smartphones and laptops from verified Ethiopian sellers.',
    subtitleAm: 'ከተረጋገጡ የኢትዮጵያ ሻጮች ጥራት ያላቸው ስልኮችን እና ላፕቶፖችን ይግዙ።',
    imageUrl: PRODUCT_ASSETS.phone,
    linkUrl: '#category:phones-tablets',
    ctaLabelEn: 'Shop Phones',
    ctaLabelAm: 'ስልኮችን ይመልከቱ',
    isEnabled: true,
  },
  {
    id: 'ad_slide_2',
    slot: 2,
    titleEn: 'Addis Ababa & Regional Vehicles',
    titleAm: 'በአዲስ አበባ እና ክልሎች የሚሸጡ መኪናዎች',
    subtitleEn: 'Inspect hybrid SUVs and private-plate cars with transparent ETB pricing.',
    subtitleAm: 'ንጹህ እና አስተማማኝ ተሽከርካሪዎችን በግልጽ የብር ዋጋ ይፈልጉ።',
    imageUrl: PRODUCT_ASSETS.suv,
    linkUrl: '#category:cars-vehicles',
    ctaLabelEn: 'Browse Vehicles',
    ctaLabelAm: 'መኪናዎችን ይመልከቱ',
    isEnabled: true,
  },
  {
    id: 'ad_slide_3',
    slot: 3,
    titleEn: 'Modern Apartments & Properties Across Ethiopia',
    titleAm: 'ዘመናዊ አፓርታማዎች እና ቤቶች በመላው ኢትዮጵያ',
    subtitleEn: 'Explore sunlit Bole apartments, commercial spaces, and family homes.',
    subtitleAm: 'በቦሌ እና በዋና ከተሞች የሚገኙ ቤቶችን እና ንብረቶችን ያግኙ።',
    imageUrl: PRODUCT_ASSETS.apartment,
    linkUrl: '#category:property-houses',
    ctaLabelEn: 'View Properties',
    ctaLabelAm: 'ቤቶችን ይመልከቱ',
    isEnabled: true,
  },
  {
    id: 'ad_slide_4',
    slot: 4,
    titleEn: 'Ethiopian Handcrafted Furniture & Interiors',
    titleAm: 'በኢትዮጵያ የተሰሩ የቤት ዕቃዎች እና ማስጌጫዎች',
    subtitleEn: 'Solid Wanza timber tables, linen armchairs, and custom home pieces.',
    subtitleAm: 'ጥራት ያላቸው የዋንዛ ጠረጴዛዎች እና ዘመናዊ የቤት ዕቃዎች።',
    imageUrl: PRODUCT_ASSETS.furniture,
    linkUrl: '#category:home-furniture',
    ctaLabelEn: 'Explore Furniture',
    ctaLabelAm: 'የቤት ዕቃዎችን ይዩ',
    isEnabled: true,
  },
  {
    id: 'ad_slide_5',
    slot: 5,
    titleEn: 'Sell Safely on EMA — Direct Telebirr & Map Discovery',
    titleAm: 'በእማ በደህንነት ይሽጡ — ቀጥታ ቴሌብር እና ካርታ',
    subtitleEn: 'Complete seller identity verification, list in minutes, and connect with nearby buyers.',
    subtitleAm: 'የሻጭ ማረጋገጫዎን ያጠናቅቁ እና በአቅራቢያ ካሉ ገዢዎች ጋር በቀላሉ ይገናኙ።',
    imageUrl: PRODUCT_ASSETS.hero,
    linkUrl: '#action:sell',
    ctaLabelEn: 'Become a Seller',
    ctaLabelAm: 'ሻጭ ይሁኑ',
    isEnabled: true,
  },
] as const;

export interface EthiopianRegion {
  id: string;
  nameEn: string;
  nameAm: string;
}

export const ETHIOPIAN_REGIONS: EthiopianRegion[] = [
  { id: 'addis-ababa', nameEn: 'Addis Ababa', nameAm: 'አዲስ አበባ' },
  { id: 'oromia', nameEn: 'Oromia', nameAm: 'ኦሮሚያ' },
  { id: 'amhara', nameEn: 'Amhara', nameAm: 'አማራ' },
  { id: 'sidama', nameEn: 'Sidama', nameAm: 'ሲዳማ' },
  { id: 'tigray', nameEn: 'Tigray', nameAm: 'ትግራይ' },
  { id: 'dire-dawa', nameEn: 'Dire Dawa', nameAm: 'ድሬዳዋ' },
  { id: 'central-ethiopia', nameEn: 'Central Ethiopia', nameAm: 'ማዕከላዊ ኢትዮጵያ' },
  { id: 'south-ethiopia', nameEn: 'South Ethiopia', nameAm: 'ደቡብ ኢትዮጵያ' },
  { id: 'somali', nameEn: 'Somali', nameAm: 'ሶማሌ' },
  { id: 'harari', nameEn: 'Harari', nameAm: 'ሐረሪ' },
];

export interface EthiopianCity {
  nameEn: string;
  nameAm: string;
  regionEn: string;
  lat: number;
  lng: number;
  subCities: string[];
}

// Public city-center coordinates only — residential home addresses are never collected or displayed
export const ETHIOPIAN_CITIES: EthiopianCity[] = [
  {
    nameEn: 'Addis Ababa',
    nameAm: 'አዲስ አበባ',
    regionEn: 'Addis Ababa',
    lat: 9.0192,
    lng: 38.7525,
    subCities: ['Bole', 'Yeka', 'Kirkos', 'CMC', 'Kazanchis', 'Piassa', 'Sarbet', 'Nifas Silk-Lafto', 'Lideta', 'Lemi Kura'],
  },
  {
    nameEn: 'Adama',
    nameAm: 'አዳማ',
    regionEn: 'Oromia',
    lat: 8.54,
    lng: 39.27,
    subCities: ['Center', 'Posta Bet', 'Franko', 'Bole Adama'],
  },
  {
    nameEn: 'Hawassa',
    nameAm: 'ሀዋሳ',
    regionEn: 'Sidama',
    lat: 7.0621,
    lng: 38.4763,
    subCities: ['Tabor', 'Piassa', 'Hayk Dar', 'Misrak'],
  },
  {
    nameEn: 'Bahir Dar',
    nameAm: 'ባህር ዳር',
    regionEn: 'Amhara',
    lat: 11.5742,
    lng: 37.3614,
    subCities: ['Belay Zeleke', 'Gish Abay', 'Tana', 'Poly'],
  },
  {
    nameEn: 'Dire Dawa',
    nameAm: 'ድሬዳዋ',
    regionEn: 'Dire Dawa',
    lat: 9.5931,
    lng: 41.8661,
    subCities: ['Kezira', 'Megala', 'Sabian'],
  },
  {
    nameEn: 'Mekelle',
    nameAm: 'መቐለ',
    regionEn: 'Tigray',
    lat: 13.4967,
    lng: 39.4753,
    subCities: ['Hawelti', 'Ayder', 'Kedamay Weyane', 'Adi Haki'],
  },
  {
    nameEn: 'Gondar',
    nameAm: 'ጎንደር',
    regionEn: 'Amhara',
    lat: 12.6,
    lng: 37.4667,
    subCities: ['Piassa', 'Maraki', 'Azezo'],
  },
  {
    nameEn: 'Jimma',
    nameAm: 'ጅማ',
    regionEn: 'Oromia',
    lat: 7.6734,
    lng: 36.8344,
    subCities: ['Merkato', 'Bosa Kitto', 'Hermata'],
  },
  {
    nameEn: 'Bishoftu',
    nameAm: 'ቢሾፍቱ',
    regionEn: 'Oromia',
    lat: 8.7523,
    lng: 38.9785,
    subCities: ['Babogaya', 'Kuriftu', 'Center'],
  },
  {
    nameEn: 'Dessie',
    nameAm: 'ደሴ',
    regionEn: 'Amhara',
    lat: 11.1333,
    lng: 39.6333,
    subCities: ['Piassa', 'Buanbua Wuha', 'Arada'],
  },
  {
    nameEn: 'Jijiga',
    nameAm: 'ጅግጅጋ',
    regionEn: 'Somali',
    lat: 9.35,
    lng: 42.8,
    subCities: ['Center', 'Qordhere', 'Taiwan'],
  },
  {
    nameEn: 'Harar',
    nameAm: 'ሐረር',
    regionEn: 'Harari',
    lat: 9.3132,
    lng: 42.1182,
    subCities: ['Jugol', 'Shenkor', 'Aboker'],
  },
  {
    nameEn: 'Arba Minch',
    nameAm: 'አርባ ምንጭ',
    regionEn: 'South Ethiopia',
    lat: 6.0333,
    lng: 37.55,
    subCities: ['Sikela', 'Secha', 'Nech Sar'],
  },
  {
    nameEn: 'Hosaena',
    nameAm: 'ሆሳዕና',
    regionEn: 'Central Ethiopia',
    lat: 7.55,
    lng: 37.85,
    subCities: ['Gofer Meda', 'Sech Duna', 'Center'],
  },
];

// Approximate public neighborhood offsets within Addis Ababa (never residential)
const SUBCITY_OFFSETS: Record<string, { dLat: number; dLng: number }> = {
  Bole: { dLat: -0.021, dLng: 0.036 },
  Yeka: { dLat: 0.015, dLng: 0.048 },
  Kirkos: { dLat: -0.013, dLng: 0.008 },
  CMC: { dLat: 0.003, dLng: 0.095 },
  Kazanchis: { dLat: -0.005, dLng: 0.016 },
  Piassa: { dLat: 0.014, dLng: -0.001 },
  Sarbet: { dLat: -0.023, dLng: -0.013 },
  'Nifas Silk-Lafto': { dLat: -0.045, dLng: -0.015 },
  Lideta: { dLat: -0.008, dLng: -0.018 },
  'Lemi Kura': { dLat: -0.012, dLng: 0.115 },
};

export function getCityInfo(cityName: string): EthiopianCity {
  return (
    ETHIOPIAN_CITIES.find((c) => c.nameEn.toLowerCase() === (cityName || '').toLowerCase()) ||
    ETHIOPIAN_CITIES[0]
  );
}

export function getApproximatePublicCoords(
  cityName: string,
  subCity?: string
): { lat: number; lng: number; region: string } {
  const city = getCityInfo(cityName);
  const offset = subCity ? SUBCITY_OFFSETS[subCity] : undefined;
  return {
    lat: Number((city.lat + (offset?.dLat ?? 0)).toFixed(4)),
    lng: Number((city.lng + (offset?.dLng ?? 0)).toFixed(4)),
    region: city.regionEn,
  };
}

// Rounds raw GPS coordinates to ~1.1km grid so exact residential home locations are never stored
export function coarsenCoordsForPrivacy(lat: number, lng: number): { lat: number; lng: number } {
  return {
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100,
  };
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Complete 11 Ethiopian Marketplace Categories
export const DEFAULT_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  { id: 'electronics', nameEn: 'Electronics', nameAm: 'ኤሌክትሮኒክስ', icon: 'Laptop', order: 1, isActive: true },
  { id: 'phones-tablets', nameEn: 'Phones and Tablets', nameAm: 'ስልኮች እና ታብሌቶች', icon: 'Smartphone', order: 2, isActive: true },
  { id: 'cars-vehicles', nameEn: 'Cars and Vehicles', nameAm: 'መኪናዎች እና ተሽከርካሪዎች', icon: 'Car', order: 3, isActive: true },
  { id: 'property-houses', nameEn: 'Houses and Properties', nameAm: 'ቤቶች እና ንብረት', icon: 'Home', order: 4, isActive: true },
  { id: 'fashion-clothing', nameEn: 'Fashion', nameAm: 'ፋሽን', icon: 'Shirt', order: 5, isActive: true },
  { id: 'home-furniture', nameEn: 'Furniture', nameAm: 'የቤት ዕቃዎች', icon: 'Armchair', order: 6, isActive: true },
  { id: 'agriculture', nameEn: 'Agriculture', nameAm: 'ግብርና', icon: 'Sprout', order: 7, isActive: true },
  { id: 'jobs', nameEn: 'Jobs', nameAm: 'ስራዎች', icon: 'Briefcase', order: 8, isActive: true },
  { id: 'services', nameEn: 'Services', nameAm: 'አገልግሎቶች', icon: 'Wrench', order: 9, isActive: true },
  { id: 'beauty-health', nameEn: 'Beauty and Health Products', nameAm: 'ውበት እና ጤና ምርቶች', icon: 'HeartPulse', order: 10, isActive: true },
  { id: 'other', nameEn: 'Other Products', nameAm: 'ሌሎች ምርቶች', icon: 'Package', order: 11, isActive: true },
];

// Proactive Safety & Prohibited Content Filter
const PROHIBITED_PATTERNS = [
  /\b(firearm|pistol|ak-?47|rifle|ammunition|grenade|explosive)\b/i,
  /\b(cocaine|heroin|methamphetamine|narcotic|illegal drugs)\b/i,
  /\b(counterfeit birr|fake money|black dollar|wash money|money doubling)\b/i,
  /\b(stolen passport|fake id|forged license|hacked bank)\b/i,
  /\b(ivory|endangered wildlife|human organ)\b/i,
];

export function checkProhibitedContent(title: string, description: string): { blocked: boolean; reason?: string } {
  const combined = `${title} ${description}`;
  for (const regex of PROHIBITED_PATTERNS) {
    if (regex.test(combined)) {
      return {
        blocked: true,
        reason: 'This listing matches prohibited or illegal item keywords and cannot be published on EMA.',
      };
    }
  }
  return { blocked: false };
}

export interface SeedListingTemplate {
  id: string;
  title: string;
  description: string;
  price: number;
  originalPrice: number;
  negotiable: boolean;
  categoryId: string;
  region: string;
  city: string;
  subCity: string;
  approxLat: number;
  approxLng: number;
  condition: ListingCondition;
  images: string[];
  isFeatured: boolean;
  isSpecialOffer: boolean;
  showPhone: boolean;
  sellerPhone: string;
}

export const SEED_LISTINGS: SeedListingTemplate[] = [
  {
    id: 'ema_seed_phone_01',
    title: 'iPhone 15 Pro Max 256GB Natural Titanium — Factory Unlocked',
    description:
      'Barely used iPhone 15 Pro Max 256GB in Natural Titanium. Battery health 99%, original box, USB-C cable, and MagSafe protective case included. Available for public inspection near Bole Medhanialem.',
    price: 178000,
    originalPrice: 195000,
    negotiable: true,
    categoryId: 'phones-tablets',
    region: 'Addis Ababa',
    city: 'Addis Ababa',
    subCity: 'Bole',
    approxLat: 8.9982,
    approxLng: 38.7885,
    condition: 'used',
    images: [PRODUCT_ASSETS.phone, PRODUCT_ASSETS.hero],
    isFeatured: true,
    isSpecialOffer: true,
    showPhone: true,
    sellerPhone: '+251 911 248 910',
  },
  {
    id: 'ema_seed_suv_02',
    title: '2022 Hybrid Compact SUV — Pearl White, Low Mileage (Code 2)',
    description:
      'Clean private-plate hybrid SUV imported directly with full customs documentation. 28,000 km driven, leather interior, 360 camera, adaptive cruise control, and exceptional fuel economy for Addis Ababa traffic.',
    price: 6850000,
    originalPrice: 7150000,
    negotiable: true,
    categoryId: 'cars-vehicles',
    region: 'Addis Ababa',
    city: 'Addis Ababa',
    subCity: 'CMC',
    approxLat: 9.0222,
    approxLng: 38.8475,
    condition: 'used',
    images: [PRODUCT_ASSETS.suv],
    isFeatured: true,
    isSpecialOffer: true,
    showPhone: true,
    sellerPhone: '+251 911 504 320',
  },
  {
    id: 'ema_seed_apt_03',
    title: 'Modern 2-Bedroom Sunlit Apartment for Sale — Bole Atlas',
    description:
      '132 sqm contemporary 2-bedroom apartment on the 7th floor with panoramic Addis Ababa views, standby generator, underground parking, 24/7 security, and digital title deed ready for transfer.',
    price: 18500000,
    originalPrice: 0,
    negotiable: true,
    categoryId: 'property-houses',
    region: 'Addis Ababa',
    city: 'Addis Ababa',
    subCity: 'Bole',
    approxLat: 9.004,
    approxLng: 38.781,
    condition: 'new',
    images: [PRODUCT_ASSETS.apartment, PRODUCT_ASSETS.furniture],
    isFeatured: true,
    isSpecialOffer: false,
    showPhone: true,
    sellerPhone: '+251 912 880 415',
  },
  {
    id: 'ema_seed_laptop_04',
    title: 'HP EliteBook 840 G10 — Core i7 13th Gen, 16GB RAM, 512GB NVMe',
    description:
      'Brand-new slim aluminum business ultrabook ideal for software engineers, architects, and university students. Backlit keyboard, fingerprint sensor, Thunderbolt 4 ports, and 1-year local hardware warranty.',
    price: 112000,
    originalPrice: 126000,
    negotiable: false,
    categoryId: 'electronics',
    region: 'Sidama',
    city: 'Hawassa',
    subCity: 'Piassa',
    approxLat: 7.0621,
    approxLng: 38.4763,
    condition: 'new',
    images: [PRODUCT_ASSETS.laptop],
    isFeatured: true,
    isSpecialOffer: true,
    showPhone: false,
    sellerPhone: '',
  },
  {
    id: 'ema_seed_furn_05',
    title: 'Handcrafted Solid Walnut Coffee Table & Sage Linen Armchair Set',
    description:
      'Made in Addis Ababa using kiln-dried Wanza & walnut timber with durable woven Ethiopian linen upholstery. Delivery available within Addis Ababa and Bishoftu.',
    price: 46500,
    originalPrice: 54000,
    negotiable: true,
    categoryId: 'home-furniture',
    region: 'Addis Ababa',
    city: 'Addis Ababa',
    subCity: 'Yeka',
    approxLat: 9.0342,
    approxLng: 38.8005,
    condition: 'new',
    images: [PRODUCT_ASSETS.furniture, PRODUCT_ASSETS.hero],
    isFeatured: false,
    isSpecialOffer: true,
    showPhone: true,
    sellerPhone: '+251 921 634 780',
  },
  {
    id: 'ema_seed_coffee_06',
    title: 'Yirgacheffe Washed Grade 1 Green Coffee Beans (50kg Export Sack)',
    description:
      'Freshly harvested single-origin Yirgacheffe Grade 1 washed coffee beans from Gedeb farmers cooperative. Moisture tested and ideal for local roasteries, cafes, and specialty coffee houses.',
    price: 38500,
    originalPrice: 0,
    negotiable: true,
    categoryId: 'agriculture',
    region: 'Sidama',
    city: 'Hawassa',
    subCity: 'Tabor',
    approxLat: 7.055,
    approxLng: 38.485,
    condition: 'new',
    images: [PRODUCT_ASSETS.hero],
    isFeatured: false,
    isSpecialOffer: false,
    showPhone: true,
    sellerPhone: '+251 916 402 119',
  },
  {
    id: 'ema_seed_service_07',
    title: 'Certified Home & Office Solar Inverter Installation — Addis & Adama',
    description:
      'Complete electrical consultation, lithium battery backup sizing, and neat hybrid solar inverter installation for apartments, clinics, and offices across Addis Ababa and Oromia.',
    price: 24000,
    originalPrice: 28000,
    negotiable: true,
    categoryId: 'services',
    region: 'Oromia',
    city: 'Adama',
    subCity: 'Center',
    approxLat: 8.54,
    approxLng: 39.27,
    condition: 'service',
    images: [PRODUCT_ASSETS.apartment],
    isFeatured: false,
    isSpecialOffer: true,
    showPhone: true,
    sellerPhone: '+251 911 875 210',
  },
  {
    id: 'ema_seed_job_08',
    title: 'Senior Full-Stack React & Mobile Engineer — Hybrid Addis Ababa',
    description:
      'Fast-growing Ethiopian fintech & commerce team in Kazanchis seeking an experienced TypeScript engineer. Competitive monthly ETB salary, health coverage, and flexible hybrid schedule.',
    price: 95000,
    originalPrice: 0,
    negotiable: true,
    categoryId: 'jobs',
    region: 'Addis Ababa',
    city: 'Addis Ababa',
    subCity: 'Kazanchis',
    approxLat: 9.0142,
    approxLng: 38.7685,
    condition: 'service',
    images: [PRODUCT_ASSETS.laptop],
    isFeatured: false,
    isSpecialOffer: false,
    showPhone: false,
    sellerPhone: '',
  },
  {
    id: 'ema_seed_beauty_09',
    title: 'Organic Ethiopian Black Seed & Cold-Pressed Moringa Skincare Bundle',
    description:
      '100% pure cold-pressed Ethiopian nigella sativa and Arba Minch moringa oil wellness bundle. Lab-tested, glass-bottled, and sealed for natural skin and hair care.',
    price: 3400,
    originalPrice: 4100,
    negotiable: false,
    categoryId: 'beauty-health',
    region: 'Amhara',
    city: 'Bahir Dar',
    subCity: 'Tana',
    approxLat: 11.5742,
    approxLng: 37.3614,
    condition: 'new',
    images: [PRODUCT_ASSETS.hero],
    isFeatured: false,
    isSpecialOffer: true,
    showPhone: true,
    sellerPhone: '+251 918 330 412',
  },
];

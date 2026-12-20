import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_HERO_SLIDES,
  DEFAULT_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PIZZAS,
  INITIAL_REVIEWS,
} from '../data/seedCatalog';
import {
  formatBranchHoursSummary,
  OPERATING_DAYS_OPTIONS,
  resolveBranchZones,
} from './locationCoverage';
import type {
  BannerDestinationType,
  Branch,
  CartItem,
  Category,
  ContactMessage,
  CustomerAccount,
  CustomizationOption,
  DeliveryZone,
  HeroSlide,
  MenuItemType,
  Offer,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  OtpChallengeResponse,
  OtpChannel,
  OtpProvidersStatus,
  OtpVerifyResponse,
  Pizza,
  PromotionalBanner,
  Review,
  StorefrontSettings,
  VerifiedOrderQuote,
} from '../types/restaurant';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { clampString, FIELD_LIMITS, generateDocId } from './validation';

const BOOTSTRAP_ADMIN_EMAIL = 'mustufashaikh5155@gmail.com';

export interface StorefrontSnapshot {
  categories: Category[];
  banners: PromotionalBanner[];
  pizzas: Pizza[];
  offers: Offer[];
  branches: Branch[];
  reviews: Review[];
  settings: StorefrontSettings;
  isLiveSeeded: boolean;
}

function parseOptionArray(raw: unknown): CustomizationOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `opt-${idx}`),
      label: String(item.label ?? ''),
      extraPrice: Number(item.extraPrice ?? 0),
      enabled: item.enabled !== false,
    }))
    .filter((item) => item.label.trim().length > 0);
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => String(v ?? '').trim()).filter(Boolean);
}

function parseAreaFees(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(v);
    if (k.trim() && Number.isFinite(num) && num >= 0) {
      result[k.trim()] = num;
    }
  }
  return result;
}

function parseHeroSlides(raw: unknown): HeroSlide[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_HERO_SLIDES;
  const slides = raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: String(s.id ?? `slide-${idx}`),
      kicker: String(s.kicker ?? ''),
      heading: String(s.heading ?? ''),
      description: String(s.description ?? ''),
      offerNote: String(s.offerNote ?? ''),
      leftImage: String(s.leftImage ?? DEFAULT_HERO_SLIDES[0].leftImage),
      leftAlt: String(s.leftAlt ?? 'Artisan dish'),
      rightImage: String(s.rightImage ?? DEFAULT_HERO_SLIDES[0].rightImage),
      rightAlt: String(s.rightAlt ?? 'Wood-fired pizza'),
      accentTone: (s.accentTone === 'obsidian' ? 'obsidian' : 'crimson') as 'crimson' | 'obsidian',
    }))
    .filter((s) => s.heading.trim().length > 0);
  return slides.length > 0 ? slides : DEFAULT_HERO_SLIDES;
}

export async function checkIsAdmin(
  uid: string | undefined,
  email: string | null | undefined,
  emailVerified: boolean | undefined,
): Promise<boolean> {
  if (!uid) return false;
  if (email === BOOTSTRAP_ADMIN_EMAIL && emailVerified) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function loadStorefrontData(): Promise<StorefrontSnapshot> {
  let categories: Category[] = [];
  let banners: PromotionalBanner[] = [];
  let pizzas: Pizza[] = [];
  let offers: Offer[] = [];
  let branches: Branch[] = [];
  let reviews: Review[] = [];
  let settings: StorefrontSettings = { ...DEFAULT_SETTINGS };
  let isLiveSeeded = false;

  const parseDestinationType = (raw: unknown): BannerDestinationType => {
    if (raw === 'category' || raw === 'product' || raw === 'deal' || raw === 'none') {
      return raw;
    }
    return 'none';
  };

  try {
    const [catSnap, bannerSnap, pizzaSnap, offerSnap, branchSnap, reviewSnap, settingsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(250))),
        getDocs(query(collection(db, 'banners'), orderBy('sortOrder', 'asc'), limit(100))).catch(
          () => null,
        ),
        getDocs(query(collection(db, 'pizzas'), limit(250))),
        getDocs(query(collection(db, 'offers'), limit(50))),
        getDocs(query(collection(db, 'branches'), limit(50))),
        getDocs(query(collection(db, 'reviews'), limit(20))),
        getDoc(doc(db, 'settings', 'storefront')),
      ]);

    if (settingsSnap.exists()) {
      const data = settingsSnap.data();
      settings = {
        brandName: String(data.brandName ?? DEFAULT_SETTINGS.brandName),
        tagline: String(data.tagline ?? DEFAULT_SETTINGS.tagline),
        logoUrl: String(data.logoUrl ?? ''),
        primaryColor: String(data.primaryColor ?? DEFAULT_SETTINGS.primaryColor),
        accentColor: String(data.accentColor ?? DEFAULT_SETTINGS.accentColor),
        openingHours: String(data.openingHours ?? DEFAULT_SETTINGS.openingHours),
        whatsappNumber: String(data.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber),
        supportEmail: String(data.supportEmail ?? DEFAULT_SETTINGS.supportEmail),
        hqAddress: String(data.hqAddress ?? DEFAULT_SETTINGS.hqAddress),
        deliveryFee: Number(data.deliveryFee ?? DEFAULT_SETTINGS.deliveryFee),
        freeDeliveryThreshold: Number(
          data.freeDeliveryThreshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold,
        ),
        currencySymbol: String(data.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol),
        heroSlides: parseHeroSlides(data.heroSlides),
        seeded: Boolean(data.seeded),
      };
      isLiveSeeded = settings.seeded;
    }

    categories = catSnap.docs.map((d) => {
      const data = d.data();
      const seedMatch = INITIAL_CATEGORIES.find((c) => c.id === d.id || c.slug === data.slug);
      return {
        id: d.id,
        name: String(data.name ?? ''),
        slug: String(data.slug ?? ''),
        description: String(data.description ?? ''),
        bannerImageUrl: String(
          data.bannerImageUrl ?? seedMatch?.bannerImageUrl ?? '/src/assets/images/hero_artisan_pizza_1797089308436.jpg',
        ),
        bannerHeadline: String(
          data.bannerHeadline ?? seedMatch?.bannerHeadline ?? data.name ?? '',
        ),
        bannerSubtext: String(
          data.bannerSubtext ?? seedMatch?.bannerSubtext ?? data.description ?? '',
        ),
        bannerVisible: data.bannerVisible !== undefined ? Boolean(data.bannerVisible) : true,
        bannerDestinationType: parseDestinationType(data.bannerDestinationType),
        bannerDestinationId: String(data.bannerDestinationId ?? ''),
        sortOrder: Number(data.sortOrder ?? 0),
      };
    });

    if (bannerSnap) {
      banners = bannerSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          description: String(data.description ?? ''),
          imageUrl: String(data.imageUrl ?? ''),
          categoryId: String(data.categoryId ?? ''),
          destinationType: parseDestinationType(data.destinationType),
          destinationId: String(data.destinationId ?? ''),
          enabled: data.enabled !== false,
          sortOrder: Number(data.sortOrder ?? 0),
        };
      });
    }

    pizzas = pizzaSnap.docs.map((d) => {
      const data = d.data();
      const rawDiscount = Number(data.discountPrice);
      const itemType: MenuItemType =
        data.itemType === 'deal' || data.itemType === 'item' ? data.itemType : 'pizza';
      const seedMatch = INITIAL_PIZZAS.find((p) => p.id === d.id);
      const rawImageUrl = String(data.imageUrl ?? '').trim();
      const resolvedImageUrl =
        (!rawImageUrl ||
          rawImageUrl === '/src/assets/images/menu_desserts_drinks_1797096518931.jpg') &&
        seedMatch &&
        seedMatch.categoryId === 'cat-drinks'
          ? seedMatch.imageUrl
          : rawImageUrl || seedMatch?.imageUrl || '';
      return {
        id: d.id,
        name: String(data.name ?? ''),
        description: String(data.description ?? ''),
        price: Number(data.price ?? 0),
        discountPrice:
          Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : undefined,
        itemType,
        categoryId: String(data.categoryId ?? ''),
        categoryName: String(data.categoryName ?? ''),
        imageUrl: resolvedImageUrl,
        prepTimeMinutes: Number(data.prepTimeMinutes ?? 15),
        isFeatured: Boolean(data.isFeatured),
        isBestSeller: Boolean(data.isBestSeller),
        isAvailable: Boolean(data.isAvailable ?? true),
        customizable: data.customizable !== undefined ? Boolean(data.customizable) : true,
        includedItems: parseStringArray(data.includedItems),
        pizzaSlots: Math.max(0, Math.min(6, Number(data.pizzaSlots ?? 0))),
        availableFlavors: parseStringArray(data.availableFlavors),
        sizeOptions: parseOptionArray(data.sizeOptions),
        crustOptions: parseOptionArray(data.crustOptions),
        toppingOptions: parseOptionArray(data.toppingOptions),
        addonOptions: parseOptionArray(data.addonOptions),
        drinkOptions: parseStringArray(data.drinkOptions),
      };
    });

    offers = offerSnap.docs.map((d) => {
      const data = d.data();
      const pct = Number(data.discountPercent);
      return {
        id: d.id,
        title: String(data.title ?? ''),
        subtitle: String(data.subtitle ?? ''),
        promoCode: String(data.promoCode ?? ''),
        discountText: String(data.discountText ?? ''),
        discountPercent: Number.isFinite(pct) && pct > 0 ? pct : undefined,
        isActive: Boolean(data.isActive ?? true),
      };
    });

    branches = branchSnap.docs.map((d) => {
      const data = d.data();
      const rawAreas = parseStringArray(data.deliveryAreas);
      const rawFees = parseAreaFees(data.areaDeliveryFees);
      const rawZones: DeliveryZone[] = Array.isArray(data.deliveryZones)
        ? data.deliveryZones
            .filter((z): z is Record<string, unknown> => Boolean(z && typeof z === 'object'))
            .map((z, idx) => ({
              id: String(z.id ?? `zone-${idx}`),
              name: String(z.name ?? '').trim(),
              deliveryFee: Math.max(0, Number(z.deliveryFee ?? 0) || 0),
              enabled: z.enabled !== false,
            }))
            .filter((z) => z.name.length > 0)
        : [];
      const zones = resolveBranchZones({
        deliveryZones: rawZones,
        deliveryAreas: rawAreas,
        areaDeliveryFees: rawFees,
      });
      const activeZones = zones.filter((z) => z.enabled !== false);
      const activeFeesMap: Record<string, number> = {};
      for (const z of activeZones) {
        activeFeesMap[z.name] = z.deliveryFee;
      }
      const parsedDays = parseStringArray(data.operatingDays).filter((day) =>
        (OPERATING_DAYS_OPTIONS as readonly string[]).includes(day),
      );
      const operatingDays =
        parsedDays.length > 0 ? parsedDays : [...OPERATING_DAYS_OPTIONS];
      const openingTime = String(data.openingTime ?? '12:00');
      const closingTime = String(data.closingTime ?? '01:00');
      const hours =
        String(data.hours ?? '').trim() ||
        formatBranchHoursSummary(openingTime, closingTime, operatingDays);
      const rawLat = Number(data.lat);
      const rawLng = Number(data.lng);

      return {
        id: d.id,
        name: String(data.name ?? ''),
        city: String(data.city ?? ''),
        address: String(data.address ?? ''),
        phone: String(data.phone ?? ''),
        email: String(data.email ?? ''),
        openingTime,
        closingTime,
        operatingDays,
        hours,
        imageUrl: String(data.imageUrl ?? ''),
        mapsUrl: String(data.mapsUrl ?? ''),
        isPrimary: Boolean(data.isPrimary),
        isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
        priority:
          Number.isFinite(Number(data.priority)) && Number(data.priority) >= 1
            ? Number(data.priority)
            : data.isPrimary
              ? 1
              : 2,
        deliveryEnabled: Boolean(data.deliveryEnabled ?? true),
        deliveryAreas: activeZones.map((z) => z.name),
        areaDeliveryFees: activeFeesMap,
        deliveryZones: zones,
        estimatedDeliveryMins: Number(data.estimatedDeliveryMins ?? 35),
        lat: Number.isFinite(rawLat) && rawLat !== 0 ? rawLat : undefined,
        lng: Number.isFinite(rawLng) && rawLng !== 0 ? rawLng : undefined,
        disabledProductIds: parseStringArray(data.disabledProductIds),
      };
    });

    reviews = reviewSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        customerName: String(data.customerName ?? ''),
        city: String(data.city ?? ''),
        rating: Number(data.rating ?? 5),
        comment: String(data.comment ?? ''),
        pizzaOrdered: String(data.pizzaOrdered ?? ''),
      };
    });
  } catch (error) {
    console.warn('Loading initial catalog fallback while Firestore is empty or offline:', error);
  }

  return {
    categories: categories.length > 0 ? categories : INITIAL_CATEGORIES,
    banners,
    pizzas: pizzas.length > 0 ? pizzas : INITIAL_PIZZAS,
    offers: offers.length > 0 ? offers : INITIAL_OFFERS,
    branches: isLiveSeeded || branches.length > 0 ? branches : INITIAL_BRANCHES,
    reviews: reviews.length > 0 ? reviews : INITIAL_REVIEWS,
    settings,
    isLiveSeeded,
  };
}

export async function initializeStorefrontDatabase(): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const cat of INITIAL_CATEGORIES) {
    batch.set(doc(db, 'categories', cat.id), {
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      bannerImageUrl: cat.bannerImageUrl,
      bannerHeadline: cat.bannerHeadline,
      bannerSubtext: cat.bannerSubtext,
      bannerVisible: cat.bannerVisible !== false,
      sortOrder: cat.sortOrder,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const pizza of INITIAL_PIZZAS) {
    batch.set(doc(db, 'pizzas', pizza.id), {
      name: pizza.name,
      description: pizza.description,
      price: pizza.price,
      discountPrice: pizza.discountPrice ?? 0,
      itemType: pizza.itemType,
      categoryId: pizza.categoryId,
      categoryName: pizza.categoryName,
      imageUrl: pizza.imageUrl,
      prepTimeMinutes: pizza.prepTimeMinutes,
      isFeatured: pizza.isFeatured,
      isBestSeller: pizza.isBestSeller,
      isAvailable: pizza.isAvailable,
      customizable: pizza.customizable,
      includedItems: pizza.includedItems,
      pizzaSlots: pizza.pizzaSlots,
      availableFlavors: pizza.availableFlavors,
      sizeOptions: pizza.sizeOptions,
      crustOptions: pizza.crustOptions,
      toppingOptions: pizza.toppingOptions,
      addonOptions: pizza.addonOptions,
      drinkOptions: pizza.drinkOptions,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const offer of INITIAL_OFFERS) {
    batch.set(doc(db, 'offers', offer.id), {
      title: offer.title,
      subtitle: offer.subtitle,
      promoCode: offer.promoCode,
      discountText: offer.discountText,
      discountPercent: offer.discountPercent ?? 0,
      isActive: offer.isActive,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const branch of INITIAL_BRANCHES) {
    batch.set(doc(db, 'branches', branch.id), {
      name: branch.name,
      city: branch.city,
      address: branch.address,
      phone: branch.phone,
      email: branch.email,
      openingTime: branch.openingTime,
      closingTime: branch.closingTime,
      operatingDays: branch.operatingDays,
      hours: branch.hours,
      imageUrl: branch.imageUrl,
      mapsUrl: branch.mapsUrl,
      isPrimary: branch.isPrimary,
      isActive: branch.isActive,
      priority: branch.priority,
      deliveryEnabled: branch.deliveryEnabled,
      deliveryAreas: branch.deliveryAreas,
      areaDeliveryFees: branch.areaDeliveryFees,
      deliveryZones: branch.deliveryZones,
      estimatedDeliveryMins: branch.estimatedDeliveryMins,
      ...(typeof branch.lat === 'number' && typeof branch.lng === 'number'
        ? { lat: branch.lat, lng: branch.lng }
        : {}),
      disabledProductIds: branch.disabledProductIds ?? [],
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const review of INITIAL_REVIEWS) {
    batch.set(doc(db, 'reviews', review.id), {
      customerName: review.customerName,
      city: review.city,
      rating: review.rating,
      comment: review.comment,
      pizzaOrdered: review.pizzaOrdered,
      createdAt: now,
    });
  }

  batch.set(doc(db, 'settings', 'storefront'), {
    ...DEFAULT_SETTINGS,
    seeded: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'storefront-seed');
  }
}

export async function getOtpProvidersStatus(): Promise<OtpProvidersStatus> {
  try {
    const res = await fetch('/api/otp/providers');
    if (!res.ok) {
      return { smsAvailable: false, whatsappAvailable: false, emailOtpAvailable: false };
    }
    return (await res.json()) as OtpProvidersStatus;
  } catch {
    return { smsAvailable: false, whatsappAvailable: false, emailOtpAvailable: false };
  }
}

export async function fetchCustomerSession(): Promise<CustomerAccount | null> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'include' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      authenticated?: boolean;
      customer?: CustomerAccount | null;
    };
    return data.authenticated && data.customer ? data.customer : null;
  } catch {
    return null;
  }
}

export async function sendEmailOtp(params: {
  mode: 'register' | 'login';
  name?: string;
  email: string;
}): Promise<OtpChallengeResponse> {
  const res = await fetch('/api/auth/email/send-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as OtpChallengeResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not send email verification code.');
  }
  return data;
}

export async function verifyEmailOtp(params: {
  challengeId: string;
  email: string;
  otp: string;
}): Promise<CustomerAccount> {
  const res = await fetch('/api/auth/email/verify-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as {
    verified?: boolean;
    customer?: CustomerAccount;
    error?: string;
  };
  if (!res.ok || !data.verified || !data.customer) {
    throw new Error(data.error || 'Email verification failed.');
  }
  return data.customer;
}

export async function logoutCustomerSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'PizzaHouse',
    },
  });
}

export async function sendPhoneOtp(params: {
  phone: string;
  channel: OtpChannel;
}): Promise<OtpChallengeResponse> {
  const res = await fetch('/api/otp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as OtpChallengeResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Could not send mobile verification OTP.');
  }
  return data;
}

export async function verifyPhoneOtp(params: {
  challengeId: string;
  phone: string;
  otp: string;
}): Promise<OtpVerifyResponse> {
  const res = await fetch('/api/otp/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as OtpVerifyResponse & { error?: string };
  if (!res.ok || !data.verified || !data.phoneVerificationToken) {
    throw new Error(data.error || 'Mobile OTP verification failed.');
  }
  return data;
}

export async function verifyOrderWithServer(params: {
  cart: CartItem[];
  branchName: string;
  city: string;
  area: string;
  fulfillmentMode: 'delivery' | 'pickup';
  customerCoords?: { lat: number; lng: number };
  promoCode?: string;
  customerPhone?: string;
  phoneVerificationToken?: string;
  requirePhoneVerification?: boolean;
}): Promise<VerifiedOrderQuote> {
  const response = await fetch('/api/orders/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      items: params.cart.map((c) => ({
        pizzaId: c.pizza.id,
        quantity: c.quantity,
        customization: c.customization,
      })),
      branchName: params.branchName,
      city: params.city,
      area: params.area,
      fulfillmentMode: params.fulfillmentMode,
      customerCoords: params.customerCoords,
      promoCode: params.promoCode ?? '',
      customerPhone: params.customerPhone ?? '',
      phoneVerificationToken: params.phoneVerificationToken ?? '',
      requirePhoneVerification: Boolean(params.requirePhoneVerification),
    }),
  });

  const data = (await response.json()) as VerifiedOrderQuote & { error?: string };
  if (!response.ok || !data.verified) {
    throw new Error(data.error || 'Could not verify order pricing with the server.');
  }
  return data;
}

const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/x-png',
  'image/webp',
]);

export async function uploadAdminImage(file: File): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Administrator authentication is required to upload images.');
  }
  const hasValidMime = !file.type || ALLOWED_IMAGE_MIMES.has(file.type.toLowerCase());
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.test(file.name);
  if (!hasValidMime || (!file.type && !hasValidExt)) {
    throw new Error('Only JPG, JPEG, PNG, and WEBP image files are supported.');
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error('Image file size must be 5 MB or smaller.');
  }

  const token = await currentUser.getIdToken();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read image file from disk.'));
    reader.readAsDataURL(file);
  });

  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      filename: file.name,
      dataUrl,
    }),
  });

  let result: { url?: string; error?: string } | null = null;
  const rawText = await response.text();
  if (rawText) {
    try {
      result = JSON.parse(rawText) as { url?: string; error?: string };
    } catch {
      result = null;
    }
  }

  if (!response.ok || !result?.url) {
    throw new Error(
      result?.error ||
        (response.status === 413
          ? 'Image file is too large for upload (max 5 MB).'
          : `Image upload failed (${response.status || 'network error'}).`),
    );
  }
  return result.url;
}

export async function placeCustomerOrder(params: {
  customerAccount?: CustomerAccount | null;
  customerName: string;
  customerPhone: string;
  city: string;
  area: string;
  deliveryAddress: string;
  branchName: string;
  notes: string;
  verifiedQuote: VerifiedOrderQuote;
  channel: 'web' | 'whatsapp';
}): Promise<Order> {
  if (!params.verifiedQuote.phoneVerified || !params.verifiedQuote.phoneVerificationProof) {
    throw new Error('Mobile phone verification must be completed on the server before placing an order.');
  }

  const orderId = generateDocId('ord');
  const orderNumber = `PH-${Math.floor(100000 + Math.random() * 900000)}`;
  const userId = auth.currentUser?.uid ?? 'guest';
  const customerAccountId =
    params.customerAccount?.id ?? auth.currentUser?.uid ?? 'guest';
  const customerEmail =
    params.customerAccount?.email ?? auth.currentUser?.email ?? '';

  const items: OrderItemSnapshot[] = params.verifiedQuote.items.slice(0, 25);
  const verificationChannel: OtpChannel =
    params.verifiedQuote.phoneVerificationChannel === 'whatsapp' ? 'whatsapp' : 'sms';
  const verifiedPhone =
    params.verifiedQuote.verifiedPhone || params.customerPhone;

  const payload = {
    orderNumber,
    userId,
    customerAccountId: clampString(customerAccountId, 128),
    customerEmail: clampString(customerEmail, FIELD_LIMITS.email.max),
    customerName: clampString(params.customerName, FIELD_LIMITS.customerName.max),
    customerPhone: clampString(verifiedPhone, FIELD_LIMITS.phone.max),
    phoneVerified: true,
    phoneVerificationChannel: verificationChannel,
    phoneVerificationProof: clampString(params.verifiedQuote.phoneVerificationProof, 128),
    city: clampString(params.city, FIELD_LIMITS.branchCity.max),
    area: clampString(params.area, FIELD_LIMITS.branchCity.max),
    deliveryAddress: clampString(params.deliveryAddress, FIELD_LIMITS.deliveryAddress.max),
    branchName: clampString(params.branchName, FIELD_LIMITS.branchName.max),
    notes: clampString(params.notes, FIELD_LIMITS.notes.max),
    items,
    subtotal: Number(params.verifiedQuote.subtotal.toFixed(2)),
    deliveryFee: Number(params.verifiedQuote.deliveryFee.toFixed(2)),
    discountAmount: Number(params.verifiedQuote.promoDiscount.toFixed(2)),
    promoCode: clampString(params.verifiedQuote.promoApplied ?? '', FIELD_LIMITS.promoCode.max),
    totalAmount: Number(params.verifiedQuote.totalAmount.toFixed(2)),
    serverVerified: Boolean(params.verifiedQuote.verified),
    status: 'pending' as OrderStatus,
    channel: params.channel,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), payload);
    return {
      id: orderId,
      orderNumber,
      userId,
      customerAccountId: payload.customerAccountId,
      customerEmail: payload.customerEmail,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      phoneVerified: payload.phoneVerified,
      phoneVerificationChannel: payload.phoneVerificationChannel,
      phoneVerificationProof: payload.phoneVerificationProof,
      city: payload.city,
      area: payload.area,
      deliveryAddress: payload.deliveryAddress,
      branchName: payload.branchName,
      notes: payload.notes,
      items,
      subtotal: payload.subtotal,
      deliveryFee: payload.deliveryFee,
      discountAmount: payload.discountAmount,
      promoCode: payload.promoCode,
      totalAmount: payload.totalAmount,
      serverVerified: payload.serverVerified,
      status: 'pending',
      channel: params.channel,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitContactInquiry(params: {
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}): Promise<void> {
  const msgId = generateDocId('msg');
  const path = `contactMessages/${msgId}`;
  try {
    await setDoc(doc(db, 'contactMessages', msgId), {
      name: clampString(params.name, FIELD_LIMITS.customerName.max),
      email: clampString(params.email, FIELD_LIMITS.email.max),
      phone: clampString(params.phone, FIELD_LIMITS.phone.max),
      subject: clampString(params.subject, FIELD_LIMITS.subject.max),
      message: clampString(params.message, FIELD_LIMITS.message.max),
      status: 'unread',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function adminFetchOrders(): Promise<Order[]> {
  const path = 'orders';
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs =
        data.createdAt && typeof data.createdAt.toMillis === 'function'
          ? data.createdAt.toMillis()
          : Date.now();
      return {
        id: d.id,
        orderNumber: String(data.orderNumber ?? d.id),
        userId: String(data.userId ?? 'guest'),
        customerAccountId: String(data.customerAccountId ?? data.userId ?? 'guest'),
        customerEmail: String(data.customerEmail ?? ''),
        customerName: String(data.customerName ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        phoneVerified: Boolean(data.phoneVerified),
        phoneVerificationChannel:
          data.phoneVerificationChannel === 'whatsapp' ? 'whatsapp' : 'sms',
        phoneVerificationProof: String(data.phoneVerificationProof ?? ''),
        city: String(data.city ?? ''),
        area: String(data.area ?? ''),
        deliveryAddress: String(data.deliveryAddress ?? ''),
        branchName: String(data.branchName ?? ''),
        notes: String(data.notes ?? ''),
        items: Array.isArray(data.items) ? data.items : [],
        subtotal: Number(data.subtotal ?? 0),
        deliveryFee: Number(data.deliveryFee ?? 0),
        discountAmount: Number(data.discountAmount ?? 0),
        promoCode: String(data.promoCode ?? ''),
        totalAmount: Number(data.totalAmount ?? 0),
        serverVerified: Boolean(data.serverVerified),
        status: (data.status as OrderStatus) ?? 'pending',
        channel: data.channel === 'whatsapp' ? 'whatsapp' : 'web',
        createdAtMs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminFetchContactMessages(): Promise<ContactMessage[]> {
  const path = 'contactMessages';
  try {
    const snap = await getDocs(
      query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const createdAtMs =
        data.createdAt && typeof data.createdAt.toMillis === 'function'
          ? data.createdAt.toMillis()
          : Date.now();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        email: String(data.email ?? ''),
        phone: String(data.phone ?? ''),
        subject: String(data.subject ?? ''),
        message: String(data.message ?? ''),
        status: data.status === 'resolved' ? 'resolved' : 'unread',
        createdAtMs,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateMessageStatus(
  messageId: string,
  status: 'unread' | 'resolved',
): Promise<void> {
  const path = `contactMessages/${messageId}`;
  try {
    await updateDoc(doc(db, 'contactMessages', messageId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeOptionList(
  options: CustomizationOption[],
  maxItems: number,
): CustomizationOption[] {
  return (Array.isArray(options) ? options : [])
    .filter((opt) => Boolean(opt && typeof opt.label === 'string' && opt.label.trim().length > 0))
    .slice(0, maxItems)
    .map((opt, idx) => ({
      id: clampString(opt.id || `opt-${idx + 1}`, 64) || `opt-${idx + 1}`,
      label: clampString(opt.label, 80),
      extraPrice: Math.max(
        0,
        Number.isFinite(Number(opt.extraPrice))
          ? Number(Number(opt.extraPrice).toFixed(2))
          : 0,
      ),
      enabled: opt.enabled !== false,
    }));
}

export async function adminSavePizza(
  pizza: Omit<Pizza, 'id'> & { id?: string },
): Promise<string> {
  const id = pizza.id || generateDocId('item');
  const path = `pizzas/${id}`;
  const docRef = doc(db, 'pizzas', id);
  const safePrice = Number.isFinite(Number(pizza.price))
    ? Math.max(1, Number(Number(pizza.price).toFixed(2)))
    : 1;
  const rawDiscount = Number(pizza.discountPrice);
  const safeDiscount =
    Number.isFinite(rawDiscount) && rawDiscount > 0 && rawDiscount < safePrice
      ? Number(rawDiscount.toFixed(2))
      : 0;
  const safePrep = Math.max(
    1,
    Math.min(120, Math.round(Number(pizza.prepTimeMinutes) || 1)),
  );

  const payload = {
    name: clampString(pizza.name, FIELD_LIMITS.pizzaName.max),
    description: clampString(pizza.description, FIELD_LIMITS.pizzaDesc.max),
    price: safePrice,
    discountPrice: safeDiscount,
    itemType: pizza.itemType,
    categoryId: clampString(pizza.categoryId, 64),
    categoryName: clampString(pizza.categoryName, FIELD_LIMITS.categoryName.max),
    imageUrl: clampString(pizza.imageUrl, FIELD_LIMITS.imageUrl.max),
    prepTimeMinutes: safePrep,
    isFeatured: Boolean(pizza.isFeatured),
    isBestSeller: Boolean(pizza.isBestSeller),
    isAvailable: Boolean(pizza.isAvailable),
    customizable: Boolean(pizza.customizable),
    includedItems: (pizza.includedItems ?? [])
      .map((s) => clampString(s, 140))
      .filter(Boolean)
      .slice(0, 15),
    pizzaSlots: Math.max(0, Math.min(6, Math.round(Number(pizza.pizzaSlots) || 0))),
    availableFlavors: (pizza.availableFlavors ?? [])
      .map((s) => clampString(s, 80))
      .filter(Boolean)
      .slice(0, 20),
    sizeOptions: sanitizeOptionList(pizza.sizeOptions, 10),
    crustOptions: sanitizeOptionList(pizza.crustOptions, 10),
    toppingOptions: sanitizeOptionList(pizza.toppingOptions, 20),
    addonOptions: sanitizeOptionList(pizza.addonOptions, 20),
    drinkOptions: (pizza.drinkOptions ?? [])
      .map((s) => clampString(s, 60))
      .filter(Boolean)
      .slice(0, 15),
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeletePizza(pizzaId: string): Promise<void> {
  const path = `pizzas/${pizzaId}`;
  try {
    await deleteDoc(doc(db, 'pizzas', pizzaId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveCategory(
  category: Omit<Category, 'id'> & { id?: string },
): Promise<string> {
  const id = category.id || generateDocId('cat');
  const path = `categories/${id}`;
  const docRef = doc(db, 'categories', id);
  const destinationType: BannerDestinationType =
    category.bannerDestinationType === 'category' ||
    category.bannerDestinationType === 'product' ||
    category.bannerDestinationType === 'deal'
      ? category.bannerDestinationType
      : 'none';
  const payload = {
    name: clampString(category.name, FIELD_LIMITS.categoryName.max),
    slug: clampString(category.slug, FIELD_LIMITS.categoryName.max),
    description: clampString(category.description, FIELD_LIMITS.categoryDesc.max),
    bannerImageUrl: clampString(
      category.bannerImageUrl || '/src/assets/images/hero_artisan_pizza_1797089308436.jpg',
      FIELD_LIMITS.imageUrl.max,
    ),
    bannerHeadline: clampString(
      category.bannerHeadline?.trim() ? category.bannerHeadline : category.name,
      FIELD_LIMITS.bannerTitle.max,
    ),
    bannerSubtext: clampString(
      category.bannerSubtext !== undefined ? category.bannerSubtext : category.description,
      FIELD_LIMITS.bannerDesc.max,
    ),
    bannerVisible: category.bannerVisible !== false,
    bannerDestinationType: destinationType,
    bannerDestinationId:
      destinationType === 'none' ? '' : clampString(category.bannerDestinationId ?? '', 64),
    sortOrder: Number(category.sortOrder),
    updatedAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminSwapCategoryOrder(catA: Category, catB: Category): Promise<void> {
  const path = `categories/${catA.id},${catB.id}`;
  const orderA = catA.sortOrder === catB.sortOrder ? catA.sortOrder + 1 : catB.sortOrder;
  const orderB = catA.sortOrder === catB.sortOrder ? catA.sortOrder : catA.sortOrder;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'categories', catA.id), {
      sortOrder: orderA,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'categories', catB.id), {
      sortOrder: orderB,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveBanner(
  banner: Omit<PromotionalBanner, 'id'> & { id?: string },
): Promise<string> {
  const id = banner.id || generateDocId('banner');
  const path = `banners/${id}`;
  const docRef = doc(db, 'banners', id);
  const destinationType: BannerDestinationType =
    banner.destinationType === 'category' ||
    banner.destinationType === 'product' ||
    banner.destinationType === 'deal'
      ? banner.destinationType
      : 'none';
  const payload = {
    title: clampString(banner.title, FIELD_LIMITS.bannerTitle.max),
    description: clampString(banner.description ?? '', FIELD_LIMITS.bannerDesc.max),
    imageUrl: clampString(banner.imageUrl, FIELD_LIMITS.imageUrl.max),
    categoryId: clampString(banner.categoryId ?? '', 64),
    destinationType,
    destinationId: destinationType === 'none' ? '' : clampString(banner.destinationId ?? '', 64),
    enabled: banner.enabled !== false,
    sortOrder: Number.isFinite(Number(banner.sortOrder)) ? Number(banner.sortOrder) : 0,
    updatedAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminToggleBannerEnabled(
  banner: PromotionalBanner,
  enabled: boolean,
): Promise<void> {
  const path = `banners/${banner.id}`;
  try {
    await updateDoc(doc(db, 'banners', banner.id), {
      enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteBanner(bannerId: string): Promise<void> {
  const path = `banners/${bannerId}`;
  try {
    await deleteDoc(doc(db, 'banners', bannerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveBranch(
  branch: Omit<Branch, 'id'> & { id?: string },
): Promise<string> {
  const id = branch.id || generateDocId('branch');
  const path = `branches/${id}`;
  const docRef = doc(db, 'branches', id);

  const normalizedZones: DeliveryZone[] = resolveBranchZones(branch)
    .map((zone, idx) => ({
      id: clampString(zone.id || `zone-${idx + 1}`, 64),
      name: clampString(zone.name, 60),
      deliveryFee: Math.max(0, Number(Number(zone.deliveryFee || 0).toFixed(2))),
      enabled: zone.enabled !== false,
    }))
    .filter((z) => z.name.length > 0)
    .slice(0, 40);

  const activeZones = normalizedZones.filter((z) => z.enabled !== false);
  const cleanAreaFees: Record<string, number> = {};
  for (const zone of activeZones) {
    cleanAreaFees[zone.name] = zone.deliveryFee;
  }

  const operatingDays = (branch.operatingDays ?? [])
    .filter((d) => (OPERATING_DAYS_OPTIONS as readonly string[]).includes(d))
    .slice(0, 7);
  const cleanDays =
    operatingDays.length > 0 ? operatingDays : [...OPERATING_DAYS_OPTIONS];
  const openingTime = clampString(branch.openingTime || '12:00', 16);
  const closingTime = clampString(branch.closingTime || '01:00', 16);
  const formattedHours =
    clampString(branch.hours, FIELD_LIMITS.hours.max) ||
    formatBranchHoursSummary(openingTime, closingTime, cleanDays);

  const payload: Record<string, unknown> = {
    name: clampString(branch.name, FIELD_LIMITS.branchName.max),
    city: clampString(branch.city, FIELD_LIMITS.branchCity.max),
    address: clampString(branch.address, FIELD_LIMITS.branchAddress.max),
    phone: clampString(branch.phone, FIELD_LIMITS.phone.max),
    email: clampString(branch.email ?? '', FIELD_LIMITS.email.max),
    openingTime,
    closingTime,
    operatingDays: cleanDays,
    hours: formattedHours,
    imageUrl: clampString(branch.imageUrl ?? '', FIELD_LIMITS.imageUrl.max),
    mapsUrl: clampString(branch.mapsUrl, FIELD_LIMITS.mapsUrl.max),
    isPrimary: Boolean(branch.isPrimary),
    isActive: branch.isActive !== false,
    priority: Math.max(1, Math.min(100, Math.round(Number(branch.priority) || 1))),
    deliveryEnabled: Boolean(branch.deliveryEnabled),
    deliveryAreas: activeZones.map((z) => z.name).slice(0, 40),
    areaDeliveryFees: cleanAreaFees,
    deliveryZones: normalizedZones,
    estimatedDeliveryMins: Math.max(
      5,
      Math.min(180, Math.round(branch.estimatedDeliveryMins || 35)),
    ),
    disabledProductIds: Array.isArray(branch.disabledProductIds)
      ? branch.disabledProductIds.map((pid) => clampString(pid, 128)).filter(Boolean).slice(0, 150)
      : [],
    updatedAt: serverTimestamp(),
  };

  if (typeof branch.lat === 'number' && Number.isFinite(branch.lat)) {
    payload.lat = Number(branch.lat.toFixed(6));
  }
  if (typeof branch.lng === 'number' && Number.isFinite(branch.lng)) {
    payload.lng = Number(branch.lng.toFixed(6));
  }

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminToggleBranchActive(
  branchId: string,
  isActive: boolean,
): Promise<void> {
  const path = `branches/${branchId}`;
  try {
    await updateDoc(doc(db, 'branches', branchId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminSaveBranchDisabledProducts(
  branchId: string,
  disabledProductIds: string[],
): Promise<void> {
  const path = `branches/${branchId}`;
  try {
    await updateDoc(doc(db, 'branches', branchId), {
      disabledProductIds: disabledProductIds
        .map((pid) => clampString(pid, 128))
        .filter(Boolean)
        .slice(0, 150),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteBranch(branchId: string): Promise<void> {
  const path = `branches/${branchId}`;
  try {
    await deleteDoc(doc(db, 'branches', branchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveOffer(
  offer: Omit<Offer, 'id'> & { id?: string },
): Promise<string> {
  const id = offer.id || generateDocId('offer');
  const path = `offers/${id}`;
  const docRef = doc(db, 'offers', id);
  const payload = {
    title: clampString(offer.title, FIELD_LIMITS.offerTitle.max),
    subtitle: clampString(offer.subtitle, FIELD_LIMITS.offerSubtitle.max),
    promoCode: clampString(offer.promoCode.toUpperCase(), FIELD_LIMITS.promoCode.max),
    discountText: clampString(offer.discountText, FIELD_LIMITS.discountText.max),
    discountPercent: Math.max(0, Math.min(80, Number(offer.discountPercent ?? 0))),
    isActive: offer.isActive,
    updatedAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, payload);
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminDeleteOffer(offerId: string): Promise<void> {
  const path = `offers/${offerId}`;
  try {
    await deleteDoc(doc(db, 'offers', offerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminSaveSettings(
  settings: StorefrontSettings,
): Promise<void> {
  const path = 'settings/storefront';
  try {
    await setDoc(
      doc(db, 'settings', 'storefront'),
      {
        brandName: clampString(settings.brandName, 60),
        tagline: clampString(settings.tagline, 140),
        logoUrl: clampString(settings.logoUrl ?? '', FIELD_LIMITS.imageUrl.max),
        primaryColor: clampString(settings.primaryColor || '#dc2626', 16),
        accentColor: clampString(settings.accentColor || '#09090b', 16),
        openingHours: clampString(settings.openingHours || DEFAULT_SETTINGS.openingHours, 80),
        whatsappNumber: clampString(settings.whatsappNumber, 24),
        supportEmail: clampString(settings.supportEmail, 120),
        hqAddress: clampString(settings.hqAddress, 200),
        deliveryFee: Number(settings.deliveryFee),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        currencySymbol: clampString(settings.currencySymbol, 8),
        heroSlides: (settings.heroSlides?.length ? settings.heroSlides : DEFAULT_HERO_SLIDES).slice(0, 8),
        seeded: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

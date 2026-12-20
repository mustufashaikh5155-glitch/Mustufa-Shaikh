export type PageRoute =
  | 'home'
  | 'menu'
  | 'about'
  | 'order'
  | 'locations'
  | 'contact'
  | 'admin';

export type OrderStatus =
  | 'pending'
  | 'preparing'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled';

export type MenuItemType = 'pizza' | 'deal' | 'item';

export interface CustomizationOption {
  id: string;
  label: string;
  extraPrice: number;
  enabled?: boolean;
}

export interface HeroSlide {
  id: string;
  kicker: string;
  heading: string;
  description: string;
  offerNote: string;
  leftImage: string;
  leftAlt: string;
  rightImage: string;
  rightAlt: string;
  accentTone: 'crimson' | 'obsidian';
}

export type BannerDestinationType = 'category' | 'product' | 'deal' | 'none';

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  bannerImageUrl: string;
  bannerHeadline: string;
  bannerSubtext: string;
  bannerVisible?: boolean;
  bannerDestinationType?: BannerDestinationType;
  bannerDestinationId?: string;
  sortOrder: number;
}

export interface PromotionalBanner {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  destinationType: BannerDestinationType;
  destinationId: string;
  enabled: boolean;
  sortOrder: number;
}

export interface Pizza {
  id: string;
  name: string;
  description: string;
  price: number;
  discountPrice?: number;
  itemType: MenuItemType;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  prepTimeMinutes: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isAvailable: boolean;
  customizable: boolean;
  includedItems: string[];
  pizzaSlots: number;
  availableFlavors: string[];
  sizeOptions: CustomizationOption[];
  crustOptions: CustomizationOption[];
  toppingOptions: CustomizationOption[];
  addonOptions: CustomizationOption[];
  drinkOptions: string[];
}

export interface SelectedCustomization {
  selectedFlavors: string[];
  size?: CustomizationOption;
  crust?: CustomizationOption;
  toppings: CustomizationOption[];
  addons: CustomizationOption[];
  drink?: string;
}

export interface Offer {
  id: string;
  title: string;
  subtitle: string;
  promoCode: string;
  discountText: string;
  discountPercent?: number;
  isActive: boolean;
}

export interface DeliveryZone {
  id: string;
  name: string;
  deliveryFee: number;
  enabled: boolean;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  openingTime: string;
  closingTime: string;
  operatingDays: string[];
  hours: string;
  imageUrl: string;
  mapsUrl: string;
  isPrimary: boolean;
  isActive: boolean;
  priority: number;
  deliveryEnabled: boolean;
  deliveryAreas: string[];
  areaDeliveryFees: Record<string, number>;
  deliveryZones: DeliveryZone[];
  estimatedDeliveryMins: number;
  lat?: number;
  lng?: number;
  disabledProductIds?: string[];
}

export interface SelectedLocation {
  city: string;
  area: string;
  displayCity: string;
  displayArea: string;
  usedGps?: boolean;
  coords?: { lat: number; lng: number };
  confirmedAtMs: number;
}

export interface DeliveryCoverageResult {
  isCovered: boolean;
  matchingBranches: Branch[];
  cityBranches: Branch[];
  estimatedMinutes: number | null;
}

export interface Review {
  id: string;
  customerName: string;
  city: string;
  rating: number;
  comment: string;
  pizzaOrdered: string;
}

export interface CartItem {
  cartKey: string;
  pizza: Pizza;
  quantity: number;
  customization: SelectedCustomization;
}

export interface OrderItemSnapshot {
  pizzaId: string;
  name: string;
  imageUrl: string;
  basePrice: number;
  discountApplied: number;
  extraCharges: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  customizationSummary: string;
  customizations: SelectedCustomization;
}

export type OtpChannel = 'sms' | 'whatsapp';

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  authMethod: 'google' | 'email';
  emailVerified: boolean;
  phone?: string;
  phoneVerified?: boolean;
  createdAtMs: number;
}

export interface OtpProvidersStatus {
  smsAvailable: boolean;
  whatsappAvailable: boolean;
  emailOtpAvailable: boolean;
}

export interface OtpChallengeResponse {
  challengeId: string;
  maskedTarget: string;
  channel: OtpChannel | 'email';
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}

export interface OtpVerifyResponse {
  verified: boolean;
  phone: string;
  channel: OtpChannel;
  phoneVerificationToken: string;
  expiresAtMs: number;
}

export interface VerifiedOrderQuote {
  verified: boolean;
  items: OrderItemSnapshot[];
  rawItemsTotal: number;
  itemDiscountTotal: number;
  subtotal: number;
  promoDiscount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  promoApplied?: string;
  quoteSignature?: string;
  phoneVerified?: boolean;
  verifiedPhone?: string;
  phoneVerificationChannel?: OtpChannel;
  phoneVerificationProof?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerAccountId: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  phoneVerified: boolean;
  phoneVerificationChannel: OtpChannel;
  phoneVerificationProof: string;
  city: string;
  area: string;
  deliveryAddress: string;
  branchName: string;
  notes: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  promoCode: string;
  totalAmount: number;
  serverVerified: boolean;
  status: OrderStatus;
  channel: 'web' | 'whatsapp';
  createdAtMs: number;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'unread' | 'resolved';
  createdAtMs: number;
}

export interface StorefrontSettings {
  brandName: string;
  tagline: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
  openingHours: string;
  whatsappNumber: string;
  supportEmail: string;
  hqAddress: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  currencySymbol: string;
  heroSlides: HeroSlide[];
  seeded: boolean;
}

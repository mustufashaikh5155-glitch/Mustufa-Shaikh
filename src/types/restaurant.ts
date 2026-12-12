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

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface Pizza {
  id: string;
  name: string;
  description: string;
  price: number;
  categoryId: string;
  categoryName: string;
  imageUrl: string;
  prepTimeMinutes: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isAvailable: boolean;
}

export interface Offer {
  id: string;
  title: string;
  subtitle: string;
  promoCode: string;
  discountText: string;
  isActive: boolean;
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  hours: string;
  mapsUrl: string;
  isPrimary: boolean;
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
  pizza: Pizza;
  quantity: number;
}

export interface OrderItemSnapshot {
  pizzaId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  branchName: string;
  notes: string;
  items: OrderItemSnapshot[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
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
  whatsappNumber: string;
  supportEmail: string;
  hqAddress: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  currencySymbol: string;
  seeded: boolean;
}

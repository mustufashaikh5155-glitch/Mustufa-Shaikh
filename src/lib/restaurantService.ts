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
  DEFAULT_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PIZZAS,
  INITIAL_REVIEWS,
} from '../data/seedCatalog';
import type {
  Branch,
  CartItem,
  Category,
  ContactMessage,
  Offer,
  Order,
  OrderStatus,
  Pizza,
  Review,
  StorefrontSettings,
} from '../types/restaurant';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { clampString, FIELD_LIMITS, generateDocId } from './validation';

const BOOTSTRAP_ADMIN_EMAIL = 'mustufashaikh5155@gmail.com';

export interface StorefrontSnapshot {
  categories: Category[];
  pizzas: Pizza[];
  offers: Offer[];
  branches: Branch[];
  reviews: Review[];
  settings: StorefrontSettings;
  isLiveSeeded: boolean;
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
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function loadStorefrontData(): Promise<StorefrontSnapshot> {
  let categories: Category[] = [];
  let pizzas: Pizza[] = [];
  let offers: Offer[] = [];
  let branches: Branch[] = [];
  let reviews: Review[] = [];
  let settings: StorefrontSettings = { ...DEFAULT_SETTINGS };
  let isLiveSeeded = false;

  try {
    const [catSnap, pizzaSnap, offerSnap, branchSnap, reviewSnap, settingsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(50))),
        getDocs(query(collection(db, 'pizzas'), limit(50))),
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
        whatsappNumber: String(data.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber),
        supportEmail: String(data.supportEmail ?? DEFAULT_SETTINGS.supportEmail),
        hqAddress: String(data.hqAddress ?? DEFAULT_SETTINGS.hqAddress),
        deliveryFee: Number(data.deliveryFee ?? DEFAULT_SETTINGS.deliveryFee),
        freeDeliveryThreshold: Number(
          data.freeDeliveryThreshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold,
        ),
        currencySymbol: String(data.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol),
        seeded: Boolean(data.seeded),
      };
      isLiveSeeded = settings.seeded;
    }

    categories = catSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        slug: String(data.slug ?? ''),
        description: String(data.description ?? ''),
        sortOrder: Number(data.sortOrder ?? 0),
      };
    });

    pizzas = pizzaSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        description: String(data.description ?? ''),
        price: Number(data.price ?? 0),
        categoryId: String(data.categoryId ?? ''),
        categoryName: String(data.categoryName ?? ''),
        imageUrl: String(data.imageUrl ?? ''),
        prepTimeMinutes: Number(data.prepTimeMinutes ?? 15),
        isFeatured: Boolean(data.isFeatured),
        isBestSeller: Boolean(data.isBestSeller),
        isAvailable: Boolean(data.isAvailable ?? true),
      };
    });

    offers = offerSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        subtitle: String(data.subtitle ?? ''),
        promoCode: String(data.promoCode ?? ''),
        discountText: String(data.discountText ?? ''),
        isActive: Boolean(data.isActive ?? true),
      };
    });

    branches = branchSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        city: String(data.city ?? ''),
        address: String(data.address ?? ''),
        phone: String(data.phone ?? ''),
        hours: String(data.hours ?? ''),
        mapsUrl: String(data.mapsUrl ?? ''),
        isPrimary: Boolean(data.isPrimary),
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
    pizzas: pizzas.length > 0 ? pizzas : INITIAL_PIZZAS,
    offers: offers.length > 0 ? offers : INITIAL_OFFERS,
    branches: branches.length > 0 ? branches : INITIAL_BRANCHES,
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
      categoryId: pizza.categoryId,
      categoryName: pizza.categoryName,
      imageUrl: pizza.imageUrl,
      prepTimeMinutes: pizza.prepTimeMinutes,
      isFeatured: pizza.isFeatured,
      isBestSeller: pizza.isBestSeller,
      isAvailable: pizza.isAvailable,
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
      hours: branch.hours,
      mapsUrl: branch.mapsUrl,
      isPrimary: branch.isPrimary,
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

export async function placeCustomerOrder(params: {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  branchName: string;
  notes: string;
  cart: CartItem[];
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  channel: 'web' | 'whatsapp';
}): Promise<Order> {
  const orderId = generateDocId('ord');
  const orderNumber = `PH-${Math.floor(100000 + Math.random() * 900000)}`;
  const userId = auth.currentUser?.uid ?? 'guest';

  const items = params.cart.slice(0, 25).map((item) => ({
    pizzaId: item.pizza.id,
    name: clampString(item.pizza.name, FIELD_LIMITS.pizzaName.max),
    unitPrice: Number(item.pizza.price.toFixed(2)),
    quantity: Math.max(1, Math.min(99, Math.round(item.quantity))),
    lineTotal: Number((item.pizza.price * item.quantity).toFixed(2)),
  }));

  const payload = {
    orderNumber,
    userId,
    customerName: clampString(params.customerName, FIELD_LIMITS.customerName.max),
    customerPhone: clampString(params.customerPhone, FIELD_LIMITS.phone.max),
    deliveryAddress: clampString(params.deliveryAddress, FIELD_LIMITS.deliveryAddress.max),
    branchName: clampString(params.branchName, FIELD_LIMITS.branchName.max),
    notes: clampString(params.notes, FIELD_LIMITS.notes.max),
    items,
    subtotal: Number(params.subtotal.toFixed(2)),
    deliveryFee: Number(params.deliveryFee.toFixed(2)),
    totalAmount: Number(params.totalAmount.toFixed(2)),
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
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      deliveryAddress: payload.deliveryAddress,
      branchName: payload.branchName,
      notes: payload.notes,
      items,
      subtotal: payload.subtotal,
      deliveryFee: payload.deliveryFee,
      totalAmount: payload.totalAmount,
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
        customerName: String(data.customerName ?? ''),
        customerPhone: String(data.customerPhone ?? ''),
        deliveryAddress: String(data.deliveryAddress ?? ''),
        branchName: String(data.branchName ?? ''),
        notes: String(data.notes ?? ''),
        items: Array.isArray(data.items) ? data.items : [],
        subtotal: Number(data.subtotal ?? 0),
        deliveryFee: Number(data.deliveryFee ?? 0),
        totalAmount: Number(data.totalAmount ?? 0),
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

export async function adminSavePizza(
  pizza: Omit<Pizza, 'id'> & { id?: string },
): Promise<string> {
  const id = pizza.id || generateDocId('pizza');
  const path = `pizzas/${id}`;
  const docRef = doc(db, 'pizzas', id);
  const payload = {
    name: clampString(pizza.name, FIELD_LIMITS.pizzaName.max),
    description: clampString(pizza.description, FIELD_LIMITS.pizzaDesc.max),
    price: Number(pizza.price.toFixed(2)),
    categoryId: pizza.categoryId,
    categoryName: clampString(pizza.categoryName, FIELD_LIMITS.categoryName.max),
    imageUrl: clampString(pizza.imageUrl, FIELD_LIMITS.imageUrl.max),
    prepTimeMinutes: Math.max(5, Math.min(120, Math.round(pizza.prepTimeMinutes))),
    isFeatured: pizza.isFeatured,
    isBestSeller: pizza.isBestSeller,
    isAvailable: pizza.isAvailable,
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
  const payload = {
    name: clampString(category.name, FIELD_LIMITS.categoryName.max),
    slug: clampString(category.slug, FIELD_LIMITS.categoryName.max),
    description: clampString(category.description, FIELD_LIMITS.categoryDesc.max),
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

export async function adminDeleteCategory(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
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
  const payload = {
    name: clampString(branch.name, FIELD_LIMITS.branchName.max),
    city: clampString(branch.city, FIELD_LIMITS.branchCity.max),
    address: clampString(branch.address, FIELD_LIMITS.branchAddress.max),
    phone: clampString(branch.phone, FIELD_LIMITS.phone.max),
    hours: clampString(branch.hours, FIELD_LIMITS.hours.max),
    mapsUrl: clampString(branch.mapsUrl, FIELD_LIMITS.mapsUrl.max),
    isPrimary: branch.isPrimary,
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
        whatsappNumber: clampString(settings.whatsappNumber, 24),
        supportEmail: clampString(settings.supportEmail, 120),
        hqAddress: clampString(settings.hqAddress, 200),
        deliveryFee: Number(settings.deliveryFee),
        freeDeliveryThreshold: Number(settings.freeDeliveryThreshold),
        currencySymbol: clampString(settings.currencySymbol, 6),
        seeded: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

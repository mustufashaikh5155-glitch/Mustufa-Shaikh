import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Check,
  Database,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  auth,
  logOut,
  signInWithGoogle,
} from '../lib/firebase';
import {
  adminDeleteBranch,
  adminDeleteCategory,
  adminDeleteOffer,
  adminDeletePizza,
  adminFetchContactMessages,
  adminFetchOrders,
  adminSaveBranch,
  adminSaveCategory,
  adminSaveOffer,
  adminSavePizza,
  adminSaveSettings,
  adminUpdateMessageStatus,
  adminUpdateOrderStatus,
  checkIsAdmin,
  initializeStorefrontDatabase,
} from '../lib/restaurantService';
import { isSafeUrl, slugify } from '../lib/validation';
import type {
  Branch,
  Category,
  ContactMessage,
  Offer,
  Order,
  OrderStatus,
  Pizza,
  StorefrontSettings,
} from '../types/restaurant';

type AdminTab =
  | 'orders'
  | 'pizzas'
  | 'categories'
  | 'branches'
  | 'offers'
  | 'settings';

interface AdminPageProps {
  categories: Category[];
  pizzas: Pizza[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
  isLiveSeeded: boolean;
  onRefreshStorefront: () => Promise<void>;
}

const STUDIO_IMAGE_PRESETS = [
  {
    label: 'Margherita Classica',
    url: '/src/assets/images/pizza_margherita_classica_1797089310633.jpg',
  },
  {
    label: 'Diavola Pepperoni',
    url: '/src/assets/images/pizza_truffle_diavola_1797089311738.jpg',
  },
  {
    label: 'Burrata & Pesto',
    url: '/src/assets/images/pizza_burrata_pesto_1797089311504.jpg',
  },
  {
    label: 'Smoked Brisket',
    url: '/src/assets/images/pizza_wagyu_bbq_1797089309429.jpg',
  },
  {
    label: 'Artisan Hearth Pie',
    url: '/src/assets/images/hero_artisan_pizza_1797089308436.jpg',
  },
];

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function AdminPage({
  categories,
  pizzas,
  branches,
  offers,
  settings,
  isLiveSeeded,
  onRefreshStorefront,
}: AdminPageProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Order filters
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Pizza form state
  const [editingPizzaId, setEditingPizzaId] = useState<string | null>(null);
  const [pizzaName, setPizzaName] = useState('');
  const [pizzaDesc, setPizzaDesc] = useState('');
  const [pizzaPrice, setPizzaPrice] = useState('18.50');
  const [pizzaCategoryId, setPizzaCategoryId] = useState(categories[0]?.id ?? '');
  const [pizzaPrep, setPizzaPrep] = useState('15');
  const [pizzaImageUrl, setPizzaImageUrl] = useState(STUDIO_IMAGE_PRESETS[0].url);
  const [pizzaFeatured, setPizzaFeatured] = useState(false);
  const [pizzaBestSeller, setPizzaBestSeller] = useState(false);
  const [pizzaAvailable, setPizzaAvailable] = useState(true);

  // Category form state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSort, setCatSort] = useState('1');

  // Branch form state
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('');
  const [branchMapsUrl, setBranchMapsUrl] = useState('');
  const [branchPrimary, setBranchPrimary] = useState(false);

  // Offer form state
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerSubtitle, setOfferSubtitle] = useState('');
  const [offerPromo, setOfferPromo] = useState('');
  const [offerDiscount, setOfferDiscount] = useState('');
  const [offerActive, setOfferActive] = useState(true);

  // Settings form state
  const [settingsDraft, setSettingsDraft] = useState<StorefrontSettings>(settings);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!pizzaCategoryId && categories[0]) {
      setPizzaCategoryId(categories[0].id);
    }
  }, [categories, pizzaCategoryId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCheckingRole(true);
        const ok = await checkIsAdmin(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified,
        );
        setIsAdmin(ok);
        setCheckingRole(false);
      } else {
        setIsAdmin(false);
      }
    });
    return unsub;
  }, []);

  const loadProtectedAdminData = async () => {
    setLoadingAdminData(true);
    setErrorBanner('');
    try {
      const [fetchedOrders, fetchedMessages] = await Promise.all([
        adminFetchOrders(),
        adminFetchContactMessages(),
      ]);
      setOrders(fetchedOrders);
      setMessages(fetchedMessages);
    } catch {
      setErrorBanner('Unable to load protected orders or inquiries.');
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadProtectedAdminData();
    }
  }, [authReady, isAdmin]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setErrorBanner('');
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleSignIn = async () => {
    setErrorBanner('');
    try {
      await signInWithGoogle();
    } catch {
      setErrorBanner('Sign-in popup was closed or blocked.');
    }
  };

  const handleSeedDatabase = async () => {
    setSeeding(true);
    setErrorBanner('');
    try {
      await initializeStorefrontDatabase();
      await onRefreshStorefront();
      notify('Live database initialized with Pizza House catalog.');
    } catch {
      setErrorBanner('Failed to initialize database.');
    } finally {
      setSeeding(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus =
        orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const matchQuery =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await adminUpdateOrderStatus(orderId, status);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
      );
      notify('Order status updated.');
    } catch {
      setErrorBanner('Could not update order status.');
    }
  };

  const resetPizzaForm = () => {
    setEditingPizzaId(null);
    setPizzaName('');
    setPizzaDesc('');
    setPizzaPrice('18.50');
    setPizzaCategoryId(categories[0]?.id ?? '');
    setPizzaPrep('15');
    setPizzaImageUrl(STUDIO_IMAGE_PRESETS[0].url);
    setPizzaFeatured(false);
    setPizzaBestSeller(false);
    setPizzaAvailable(true);
  };

  const handleEditPizza = (p: Pizza) => {
    setEditingPizzaId(p.id);
    setPizzaName(p.name);
    setPizzaDesc(p.description);
    setPizzaPrice(p.price.toFixed(2));
    setPizzaCategoryId(p.categoryId);
    setPizzaPrep(String(p.prepTimeMinutes));
    setPizzaImageUrl(p.imageUrl);
    setPizzaFeatured(p.isFeatured);
    setPizzaBestSeller(p.isBestSeller);
    setPizzaAvailable(p.isAvailable);
  };

  const handleSavePizza = async (e: FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(pizzaPrice);
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setErrorBanner('Enter a valid positive price.');
      return;
    }
    if (!isSafeUrl(pizzaImageUrl)) {
      setErrorBanner('Image URL must be a valid http(s) URL or studio asset path.');
      return;
    }
    const category = categories.find((c) => c.id === pizzaCategoryId) ?? categories[0];
    if (!category) {
      setErrorBanner('Create at least one category before adding a pizza.');
      return;
    }
    try {
      await adminSavePizza({
        id: editingPizzaId ?? undefined,
        name: pizzaName,
        description: pizzaDesc,
        price: numericPrice,
        categoryId: category.id,
        categoryName: category.name,
        imageUrl: pizzaImageUrl,
        prepTimeMinutes: Number(pizzaPrep) || 15,
        isFeatured: pizzaFeatured,
        isBestSeller: pizzaBestSeller,
        isAvailable: pizzaAvailable,
      });
      await onRefreshStorefront();
      resetPizzaForm();
      notify(editingPizzaId ? 'Pizza updated.' : 'Pizza added to menu.');
    } catch {
      setErrorBanner('Failed to save pizza. Check all required fields.');
    }
  };

  const handleDeletePizza = async (id: string) => {
    try {
      await adminDeletePizza(id);
      await onRefreshStorefront();
      notify('Pizza removed from menu.');
    } catch {
      setErrorBanner('Could not delete pizza.');
    }
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveCategory({
        id: editingCatId ?? undefined,
        name: catName,
        slug: slugify(catName) || 'category',
        description: catDesc,
        sortOrder: Number(catSort) || 1,
      });
      await onRefreshStorefront();
      setEditingCatId(null);
      setCatName('');
      setCatDesc('');
      setCatSort('1');
      notify(editingCatId ? 'Category updated.' : 'Category created.');
    } catch {
      setErrorBanner('Could not save category.');
    }
  };

  const handleSaveBranch = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSafeUrl(branchMapsUrl)) {
      setErrorBanner('Maps URL must start with https:// or http://.');
      return;
    }
    try {
      await adminSaveBranch({
        id: editingBranchId ?? undefined,
        name: branchName,
        city: branchCity,
        address: branchAddress,
        phone: branchPhone,
        hours: branchHours,
        mapsUrl: branchMapsUrl,
        isPrimary: branchPrimary,
      });
      await onRefreshStorefront();
      setEditingBranchId(null);
      setBranchName('');
      setBranchCity('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchHours('');
      setBranchMapsUrl('');
      setBranchPrimary(false);
      notify(editingBranchId ? 'Branch updated.' : 'Branch added.');
    } catch {
      setErrorBanner('Could not save branch.');
    }
  };

  const handleSaveOffer = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveOffer({
        id: editingOfferId ?? undefined,
        title: offerTitle,
        subtitle: offerSubtitle,
        promoCode: offerPromo.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        discountText: offerDiscount,
        isActive: offerActive,
      });
      await onRefreshStorefront();
      setEditingOfferId(null);
      setOfferTitle('');
      setOfferSubtitle('');
      setOfferPromo('');
      setOfferDiscount('');
      setOfferActive(true);
      notify(editingOfferId ? 'Offer updated.' : 'Offer created.');
    } catch {
      setErrorBanner('Could not save offer.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveSettings(settingsDraft);
      await onRefreshStorefront();
      notify('Brand customization settings saved.');
    } catch {
      setErrorBanner('Failed to save brand settings.');
    }
  };

  if (!authReady || checkingRole) {
    return (
      <div className="min-h-[70vh] bg-zinc-50 flex items-center justify-center px-6">
        <p className="text-sm text-zinc-600">Verifying administrator session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[75vh] bg-zinc-950 text-white flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-8 space-y-6">
          <div className="w-11 h-11 rounded-lg bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-500">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
              Protected Console
            </p>
            <h1 className="font-display text-3xl font-semibold text-white">
              Admin Sign In
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Sign in with your authorized administrator Google account to
              manage menu items, prices, branches, offers, and live orders.
            </p>
          </div>

          {errorBanner && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
              {errorBanner}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-3 px-5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[75vh] bg-zinc-950 text-white flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-lg bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-500">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-white">
              Admin Access Restricted
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Signed in as <span className="text-white font-medium">{user.email}</span>.
              This account does not have administrator privileges for{' '}
              {settings.brandName}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logOut()}
            className="inline-flex items-center gap-2 px-5 py-2.5 border border-zinc-700 hover:border-white text-sm font-semibold rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-50 min-h-screen">
      {/* Top Admin Header */}
      <div className="bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-400">
              Operations / {settings.brandName} Management
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1">
              Restaurant Admin Console
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-zinc-400">{user.email}</span>
            <button
              type="button"
              onClick={() => void loadProtectedAdminData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-700 hover:border-zinc-500 text-xs font-semibold rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-800 hover:bg-red-700 text-xs font-semibold rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {!isLiveSeeded && (
          <div className="bg-white border border-zinc-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-zinc-950">
                  Initialize Live Storefront Catalog
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Save the initial sample categories, 8 pizzas, 3 branches,
                  and offers into your cloud database so edits persist live.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDatabase()}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Initializing...' : 'Initialize Database'}
            </button>
          </div>
        )}

        {feedback && (
          <div className="p-3.5 bg-zinc-950 text-white rounded-lg text-sm flex items-center gap-2">
            <Check className="w-4 h-4 text-red-400" aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm"
          >
            {errorBanner}
          </div>
        )}

        {/* Admin Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-5">
            <p className="text-xs text-zinc-500">Total Orders</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {orders.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5">
            <p className="text-xs text-zinc-500">Menu Pizzas</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {pizzas.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5">
            <p className="text-xs text-zinc-500">Active Branches</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {branches.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5">
            <p className="text-xs text-zinc-500">Unread Inquiries</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-red-700 mt-1">
              {messages.filter((m) => m.status === 'unread').length}
            </p>
          </div>
        </div>

        {/* Workspace Layout: Sidebar + Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-3 bg-white border border-zinc-200 rounded-xl p-3 space-y-1">
            {(
              [
                ['orders', 'Customer Orders'],
                ['pizzas', 'Pizzas & Prices'],
                ['categories', 'Menu Categories'],
                ['branches', 'Branch Locations'],
                ['offers', 'Offers & Inquiries'],
                ['settings', 'Brand Customization'],
              ] as [AdminTab, string][]
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                }`}
              >
                {label}
              </button>
            ))}
          </aside>

          <div className="lg:col-span-9 space-y-6">
            {/* ORDERS TAB */}
            {activeTab === 'orders' && (
              <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    Customer Orders
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order # or customer..."
                      className="px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                      className="px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                    >
                      <option value="all">All Statuses</option>
                      {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {loadingAdminData ? (
                  <p className="text-sm text-zinc-500 py-8">Loading orders...</p>
                ) : filteredOrders.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-zinc-300 rounded-lg">
                    <p className="text-sm text-zinc-600">
                      No customer orders match your current filter yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-200">
                    {filteredOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-5 flex flex-col md:flex-row md:items-start justify-between gap-4"
                      >
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                            <span className="font-mono font-semibold text-zinc-950">
                              {order.orderNumber}
                            </span>
                            <span>&middot;</span>
                            <span>{order.branchName}</span>
                            <span>&middot;</span>
                            <span className="uppercase">{order.channel}</span>
                          </div>
                          <p className="text-sm font-semibold text-zinc-950">
                            {order.customerName} &middot;{' '}
                            <span className="font-mono tabular-nums font-normal text-zinc-600">
                              {order.customerPhone}
                            </span>
                          </p>
                          <p className="text-xs text-zinc-600">
                            {order.deliveryAddress}
                          </p>
                          <p className="text-xs text-zinc-700 pt-1">
                            {order.items
                              .map((i) => `${i.quantity}x ${i.name}`)
                              .join(', ')}
                          </p>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <span className="font-mono tabular-nums text-base font-semibold text-zinc-950">
                            {settings.currencySymbol}
                            {order.totalAmount.toFixed(2)}
                          </span>
                          <select
                            aria-label={`Status for order ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                order.id,
                                e.target.value as OrderStatus,
                              )
                            }
                            className="px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                          >
                            {Object.entries(ORDER_STATUS_LABELS).map(
                              ([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* PIZZAS TAB */}
            {activeTab === 'pizzas' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSavePizza}
                  className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-semibold text-zinc-950">
                      {editingPizzaId ? 'Edit Pizza' : 'Add New Pizza'}
                    </h2>
                    {editingPizzaId && (
                      <button
                        type="button"
                        onClick={resetPizzaForm}
                        className="text-xs font-semibold text-zinc-600 hover:text-zinc-950"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Pizza Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={pizzaName}
                        onChange={(e) => setPizzaName(e.target.value)}
                        placeholder="e.g. Quattro Formaggi"
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Category *
                      </label>
                      <select
                        value={pizzaCategoryId}
                        onChange={(e) => setPizzaCategoryId(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Description *
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={pizzaDesc}
                      onChange={(e) => setPizzaDesc(e.target.value)}
                      placeholder="Ingredients, dough style, and culinary finish..."
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Price ({settings.currencySymbol}) *
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="1"
                        required
                        value={pizzaPrice}
                        onChange={(e) => setPizzaPrice(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Prep Time (min)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="90"
                        value={pizzaPrep}
                        onChange={(e) => setPizzaPrep(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Studio Image Preset
                      </label>
                      <select
                        value={
                          STUDIO_IMAGE_PRESETS.some((p) => p.url === pizzaImageUrl)
                            ? pizzaImageUrl
                            : ''
                        }
                        onChange={(e) => {
                          if (e.target.value) setPizzaImageUrl(e.target.value);
                        }}
                        className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white"
                      >
                        <option value="">Custom Image URL</option>
                        {STUDIO_IMAGE_PRESETS.map((preset) => (
                          <option key={preset.url} value={preset.url}>
                            {preset.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Image URL *
                    </label>
                    <input
                      type="text"
                      required
                      value={pizzaImageUrl}
                      onChange={(e) => setPizzaImageUrl(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap gap-6 text-sm text-zinc-700">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pizzaFeatured}
                        onChange={(e) => setPizzaFeatured(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Featured on Home</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pizzaBestSeller}
                        onChange={(e) => setPizzaBestSeller(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Best Seller</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pizzaAvailable}
                        onChange={(e) => setPizzaAvailable(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Available for Order</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>{editingPizzaId ? 'Update Pizza' : 'Add Pizza'}</span>
                  </button>
                </form>

                <div className="bg-white border border-zinc-200 rounded-xl p-6">
                  <h3 className="font-display text-xl font-semibold text-zinc-950 mb-4">
                    Current Menu ({pizzas.length})
                  </h3>
                  <div className="divide-y divide-zinc-200">
                    {pizzas.map((pizza) => (
                      <div
                        key={pizza.id}
                        className="py-3.5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-zinc-950 truncate">
                            {pizza.name}
                          </p>
                          <p className="text-xs text-zinc-500">
                            {pizza.categoryName} &middot;{' '}
                            {pizza.isAvailable ? 'Available' : 'Sold Out'}
                            {pizza.isFeatured ? ' · Featured' : ''}
                            {pizza.isBestSeller ? ' · Best Seller' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950">
                            {settings.currencySymbol}
                            {pizza.price.toFixed(2)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleEditPizza(pizza)}
                            aria-label={`Edit ${pizza.name}`}
                            className="p-2 text-zinc-500 hover:text-zinc-950"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePizza(pizza.id)}
                            aria-label={`Delete ${pizza.name}`}
                            className="p-2 text-zinc-400 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORIES TAB */}
            {activeTab === 'categories' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveCategory}
                  className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    {editingCatId ? 'Edit Category' : 'Add Menu Category'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <input
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Category name"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Short description"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="number"
                      min="1"
                      value={catSort}
                      onChange={(e) => setCatSort(e.target.value)}
                      placeholder="Sort order"
                      className="px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                    >
                      {editingCatId ? 'Update Category' : 'Save Category'}
                    </button>
                    {editingCatId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(null);
                          setCatName('');
                          setCatDesc('');
                        }}
                        className="px-4 py-2 text-sm text-zinc-600"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                  {categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-zinc-950">
                          {cat.name}{' '}
                          <span className="font-mono text-xs text-zinc-400 font-normal">
                            #{cat.sortOrder}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500">{cat.description}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setCatName(cat.name);
                            setCatDesc(cat.description);
                            setCatSort(String(cat.sortOrder));
                          }}
                          aria-label={`Edit ${cat.name}`}
                          className="p-2 text-zinc-500 hover:text-zinc-950"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteCategory(cat.id);
                            await onRefreshStorefront();
                            notify('Category deleted.');
                          }}
                          aria-label={`Delete ${cat.name}`}
                          className="p-2 text-zinc-400 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* BRANCHES TAB */}
            {activeTab === 'branches' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveBranch}
                  className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    {editingBranchId ? 'Edit Branch' : 'Add Restaurant Branch'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      required
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="Branch Name"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={branchCity}
                      onChange={(e) => setBranchCity(e.target.value)}
                      placeholder="City"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={branchAddress}
                      onChange={(e) => setBranchAddress(e.target.value)}
                      placeholder="Complete Street Address"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg sm:col-span-2"
                    />
                    <input
                      type="text"
                      required
                      value={branchPhone}
                      onChange={(e) => setBranchPhone(e.target.value)}
                      placeholder="Phone Number"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={branchHours}
                      onChange={(e) => setBranchHours(e.target.value)}
                      placeholder="Hours (e.g. Mon–Sun 11:30–23:30)"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="url"
                      required
                      value={branchMapsUrl}
                      onChange={(e) => setBranchMapsUrl(e.target.value)}
                      placeholder="https://maps.google.com/?q=..."
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg sm:col-span-2"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-zinc-700">
                    <input
                      type="checkbox"
                      checked={branchPrimary}
                      onChange={(e) => setBranchPrimary(e.target.checked)}
                      className="accent-red-600"
                    />
                    <span>Flagship Kitchen</span>
                  </label>
                  <div>
                    <button
                      type="submit"
                      className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                    >
                      {editingBranchId ? 'Update Branch' : 'Add Branch'}
                    </button>
                  </div>
                </form>

                <div className="bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                  {branches.map((branch) => (
                    <div
                      key={branch.id}
                      className="py-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-zinc-950">
                          {branch.name}
                        </p>
                        <p className="text-xs text-zinc-600">{branch.address}</p>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          {branch.phone} &middot; {branch.hours}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBranchId(branch.id);
                            setBranchName(branch.name);
                            setBranchCity(branch.city);
                            setBranchAddress(branch.address);
                            setBranchPhone(branch.phone);
                            setBranchHours(branch.hours);
                            setBranchMapsUrl(branch.mapsUrl);
                            setBranchPrimary(branch.isPrimary);
                          }}
                          aria-label={`Edit ${branch.name}`}
                          className="p-2 text-zinc-500 hover:text-zinc-950"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteBranch(branch.id);
                            await onRefreshStorefront();
                            notify('Branch deleted.');
                          }}
                          aria-label={`Delete ${branch.name}`}
                          className="p-2 text-zinc-400 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* OFFERS & INQUIRIES TAB */}
            {activeTab === 'offers' && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveOffer}
                  className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    {editingOfferId ? 'Edit Offer' : 'Create Website Offer'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      required
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      placeholder="Offer Title"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={offerDiscount}
                      onChange={(e) => setOfferDiscount(e.target.value)}
                      placeholder="Discount Label (e.g. Save 15%)"
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={offerPromo}
                      onChange={(e) => setOfferPromo(e.target.value)}
                      placeholder="PROMOCODE"
                      className="px-3 py-2 text-sm font-mono uppercase border border-zinc-300 rounded-lg"
                    />
                    <label className="inline-flex items-center gap-2 text-sm text-zinc-700">
                      <input
                        type="checkbox"
                        checked={offerActive}
                        onChange={(e) => setOfferActive(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Active on Storefront</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={offerSubtitle}
                      onChange={(e) => setOfferSubtitle(e.target.value)}
                      placeholder="Offer description..."
                      className="px-3 py-2 text-sm border border-zinc-300 rounded-lg sm:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                  >
                    {editingOfferId ? 'Update Offer' : 'Save Offer'}
                  </button>
                </form>

                <div className="bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-zinc-950">
                          {offer.title} &middot;{' '}
                          <span className="font-mono text-xs text-red-700">
                            {offer.promoCode}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500">
                          {offer.discountText} &middot;{' '}
                          {offer.isActive ? 'Active' : 'Paused'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOfferId(offer.id);
                            setOfferTitle(offer.title);
                            setOfferSubtitle(offer.subtitle);
                            setOfferPromo(offer.promoCode);
                            setOfferDiscount(offer.discountText);
                            setOfferActive(offer.isActive);
                          }}
                          aria-label={`Edit ${offer.title}`}
                          className="p-2 text-zinc-500 hover:text-zinc-950"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteOffer(offer.id);
                            await onRefreshStorefront();
                            notify('Offer deleted.');
                          }}
                          aria-label={`Delete ${offer.title}`}
                          className="p-2 text-zinc-400 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Customer Contact Messages */}
                <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-xl font-semibold text-zinc-950">
                    Customer Contact Inquiries ({messages.length})
                  </h3>
                  {messages.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      No contact messages received yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-200">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-zinc-950">
                              {msg.subject} &middot;{' '}
                              <span className="font-normal text-zinc-600">
                                {msg.name} ({msg.email})
                              </span>
                            </p>
                            <p className="text-sm text-zinc-700">{msg.message}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const next =
                                msg.status === 'unread' ? 'resolved' : 'unread';
                              await adminUpdateMessageStatus(msg.id, next);
                              setMessages((prev) =>
                                prev.map((m) =>
                                  m.id === msg.id ? { ...m, status: next } : m,
                                ),
                              );
                            }}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 ${
                              msg.status === 'unread'
                                ? 'border-red-300 bg-red-50 text-red-800'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                            }`}
                          >
                            {msg.status === 'unread' ? 'Mark Resolved' : 'Resolved'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BRAND SETTINGS TAB */}
            {activeTab === 'settings' && (
              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5"
              >
                <div>
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    Client Brand Customization
                  </h2>
                  <p className="text-xs text-zinc-500 mt-1">
                    Update brand name, tagline, WhatsApp ordering number, and
                    delivery thresholds for this restaurant client.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Restaurant Brand Name
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsDraft.brandName}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, brandName: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Tagline
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsDraft.tagline}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, tagline: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      WhatsApp Number (Digits Only)
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsDraft.whatsappNumber}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          whatsappNumber: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Support Email
                    </label>
                    <input
                      type="email"
                      required
                      value={settingsDraft.supportEmail}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          supportEmail: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Headquarters Address
                    </label>
                    <input
                      type="text"
                      required
                      value={settingsDraft.hqAddress}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, hqAddress: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Delivery Fee
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={settingsDraft.deliveryFee}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          deliveryFee: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                      Free Delivery Threshold
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={settingsDraft.freeDeliveryThreshold}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          freeDeliveryThreshold: Number(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                >
                  Save Brand Settings
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

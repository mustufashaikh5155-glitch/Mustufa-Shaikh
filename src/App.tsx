/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AboutPage } from './components/AboutPage';
import { AdminPage } from './components/AdminPage';
import { CartDrawer } from './components/CartDrawer';
import { ContactPage } from './components/ContactPage';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { LocationModal } from './components/LocationModal';
import { LocationsPage } from './components/LocationsPage';
import { MenuPage } from './components/MenuPage';
import { Navbar } from './components/Navbar';
import { OrderPage } from './components/OrderPage';
import {
  ProductDetailModal,
  type BuilderOrderEntry,
} from './components/ProductDetailModal';
import {
  DEFAULT_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PIZZAS,
  INITIAL_REVIEWS,
} from './data/seedCatalog';
import { auth, logOut } from './lib/firebase';
import {
  checkDeliveryCoverage,
  getAreasForCity,
  isDisallowedLocationLabel,
  isValidLocationSelection,
  normalizeAreaKey,
} from './lib/locationCoverage';
import { buildCartKey, getDefaultCustomization } from './lib/pricing';
import {
  fetchCustomerSession,
  loadStorefrontData,
  logoutCustomerSession,
} from './lib/restaurantService';
import { isValidHexColor } from './lib/validation';
import type {
  Branch,
  CartItem,
  Category,
  CustomerAccount,
  Offer,
  PageRoute,
  Pizza,
  PromotionalBanner,
  Review,
  SelectedCustomization,
  SelectedLocation,
  StorefrontSettings,
} from './types/restaurant';

const CART_STORAGE_KEY = 'pizza_house_cart_v2';
const LOCATION_STORAGE_KEY = 'pizza_house_location_v1';

function readSavedLocation(): SelectedLocation | null {
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SelectedLocation> & {
      customCity?: string;
      customArea?: string;
    };
    const displayCity = typeof parsed?.displayCity === 'string' ? parsed.displayCity.trim() : '';
    const displayArea = typeof parsed?.displayArea === 'string' ? parsed.displayArea.trim() : '';
    if (
      !displayCity ||
      !displayArea ||
      parsed.customCity ||
      parsed.customArea ||
      isDisallowedLocationLabel(displayCity) ||
      isDisallowedLocationLabel(displayArea)
    ) {
      return null;
    }
    return {
      city: displayCity,
      area: displayArea,
      displayCity,
      displayArea,
      usedGps: Boolean(parsed.usedGps),
      coords:
        parsed.coords &&
        typeof parsed.coords.lat === 'number' &&
        typeof parsed.coords.lng === 'number'
          ? parsed.coords
          : undefined,
      confirmedAtMs: Number(parsed.confirmedAtMs) || Date.now(),
    };
  } catch {
    return null;
  }
}

function readSavedCart(): CartItem[] {
  try {
    const saved = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((entry) => {
        const rawPizza = entry.pizza as Pizza;
        const normalizedPizza: Pizza = {
          ...rawPizza,
          itemType: rawPizza.itemType ?? 'pizza',
          includedItems: Array.isArray(rawPizza.includedItems) ? rawPizza.includedItems : [],
          pizzaSlots: Number(rawPizza.pizzaSlots ?? 0),
          availableFlavors: Array.isArray(rawPizza.availableFlavors) ? rawPizza.availableFlavors : [],
          sizeOptions: Array.isArray(rawPizza.sizeOptions) ? rawPizza.sizeOptions : [],
          crustOptions: Array.isArray(rawPizza.crustOptions) ? rawPizza.crustOptions : [],
          toppingOptions: Array.isArray(rawPizza.toppingOptions) ? rawPizza.toppingOptions : [],
          addonOptions: Array.isArray(rawPizza.addonOptions) ? rawPizza.addonOptions : [],
          drinkOptions: Array.isArray(rawPizza.drinkOptions) ? rawPizza.drinkOptions : [],
          customizable: rawPizza.customizable ?? true,
        };
        const customization = (entry.customization as SelectedCustomization) ?? getDefaultCustomization(normalizedPizza);
        return {
          cartKey: String(entry.cartKey ?? buildCartKey(normalizedPizza.id, customization)),
          pizza: normalizedPizza,
          quantity: Math.max(1, Number(entry.quantity ?? 1)),
          customization,
        };
      });
  } catch {
    return [];
  }
}

function parseRouteFromHash(): PageRoute {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (
    hash === 'menu' ||
    hash === 'about' ||
    hash === 'order' ||
    hash === 'locations' ||
    hash === 'contact' ||
    hash === 'admin'
  ) {
    return hash;
  }
  return 'home';
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(parseRouteFromHash);
  const [cartOpen, setCartOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [detailModalPizza, setDetailModalPizza] = useState<Pizza | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<CartItem | null>(null);
  const [targetCategorySlug, setTargetCategorySlug] = useState<string | null>(null);

  const [googleCustomer, setGoogleCustomer] = useState<CustomerAccount | null>(null);
  const [emailCustomer, setEmailCustomer] = useState<CustomerAccount | null>(null);

  const [selectedLocation, setSelectedLocation] =
    useState<SelectedLocation | null>(readSavedLocation);
  const [locationModalOpen, setLocationModalOpen] = useState<boolean>(
    () => !readSavedLocation() && parseRouteFromHash() !== 'admin',
  );

  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [pizzas, setPizzas] = useState<Pizza[]>(INITIAL_PIZZAS);
  const [offers, setOffers] = useState<Offer[]>(INITIAL_OFFERS);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [reviews, setReviews] = useState<Review[]>(INITIAL_REVIEWS);
  const [settings, setSettings] = useState<StorefrontSettings>(DEFAULT_SETTINGS);
  const [isLiveSeeded, setIsLiveSeeded] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(readSavedCart);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        setGoogleCustomer({
          id: user.uid,
          name: user.displayName || user.email?.split('@')[0] || 'Customer',
          email: user.email || '',
          authMethod: 'google',
          emailVerified: Boolean(user.emailVerified),
          createdAtMs: Date.now(),
        });
      } else {
        setGoogleCustomer(null);
      }
    });
    void fetchCustomerSession().then(setEmailCustomer);
    return unsub;
  }, []);

  const currentCustomer = googleCustomer ?? emailCustomer;

  const handleCustomerSignOut = async () => {
    try {
      if (auth.currentUser) await logOut();
    } catch {
      // ignore firebase signout error
    }
    try {
      await logoutCustomerSession();
    } catch {
      // ignore server logout error
    }
    setGoogleCustomer(null);
    setEmailCustomer(null);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage failure
    }
  }, [cart]);

  useEffect(() => {
    try {
      if (selectedLocation) {
        window.localStorage.setItem(
          LOCATION_STORAGE_KEY,
          JSON.stringify(selectedLocation),
        );
      } else {
        window.localStorage.removeItem(LOCATION_STORAGE_KEY);
      }
    } catch {
      // ignore storage failure
    }
  }, [selectedLocation]);

  // Apply Admin-editable brand primary & accent colors live
  useEffect(() => {
    if (isValidHexColor(settings.primaryColor)) {
      document.documentElement.style.setProperty('--color-red-600', settings.primaryColor);
    }
    if (isValidHexColor(settings.accentColor) && settings.accentColor.toLowerCase() !== '#09090b') {
      document.documentElement.style.setProperty('--color-zinc-950', settings.accentColor);
    } else {
      document.documentElement.style.removeProperty('--color-zinc-950');
    }
  }, [settings.primaryColor, settings.accentColor]);

  const refreshStorefront = useCallback(async () => {
    const snapshot = await loadStorefrontData();
    setCategories(snapshot.categories);
    setBanners(snapshot.banners);
    setPizzas(snapshot.pizzas);
    setOffers(snapshot.offers);
    setBranches(snapshot.branches);
    setReviews(snapshot.reviews);
    setSettings(snapshot.settings);
    setIsLiveSeeded(snapshot.isLiveSeeded);
    setSelectedLocation((prev) => {
      if (!prev) return prev;
      if (!isValidLocationSelection(prev.displayCity, prev.displayArea, snapshot.branches)) {
        return null;
      }
      const savedAreaKey = normalizeAreaKey(prev.displayArea);
      const canonicalArea = getAreasForCity(prev.displayCity, snapshot.branches).find(
        (a) => normalizeAreaKey(a) === savedAreaKey,
      );
      if (canonicalArea && canonicalArea !== prev.displayArea) {
        return {
          ...prev,
          area: canonicalArea,
          displayArea: canonicalArea,
        };
      }
      return prev;
    });
  }, []);

  const openLocationModal = useCallback(() => {
    setLocationModalOpen(true);
    void refreshStorefront();
  }, [refreshStorefront]);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseRouteFromHash();
      setRoute(next);
      if (next === 'order' || next === 'locations') {
        void refreshStorefront();
      }
      if (!selectedLocation && next !== 'admin') {
        setLocationModalOpen(true);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [selectedLocation, refreshStorefront]);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  const deliveryCoverage = useMemo(() => {
    if (!selectedLocation) return null;
    return checkDeliveryCoverage(
      selectedLocation.displayCity,
      selectedLocation.displayArea,
      branches,
      selectedLocation.coords,
    );
  }, [selectedLocation, branches]);

  const navigate = (nextRoute: PageRoute) => {
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'home' ? '' : `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (nextRoute === 'order' || nextRoute === 'locations') {
      void refreshStorefront();
    }
    if (!selectedLocation && nextRoute !== 'admin') {
      setLocationModalOpen(true);
    }
  };

  const handleJumpToCategory = (slug: string) => {
    setTargetCategorySlug(slug);
    setRoute('menu');
    window.location.hash = '#/menu';
    if (!selectedLocation) {
      setLocationModalOpen(true);
    }
  };

  const handleConfirmLocation = (location: SelectedLocation) => {
    setSelectedLocation(location);
    setLocationModalOpen(false);
  };

  const handleCommitBuilderOrderAndCheckout = (
    entries: BuilderOrderEntry[],
    replaceCartKey?: string,
  ) => {
    setCart((prev) => {
      let next = replaceCartKey
        ? prev.filter((item) => item.cartKey !== replaceCartKey)
        : [...prev];
      for (const entry of entries) {
        const cartKey = buildCartKey(entry.pizza.id, entry.customization);
        const existingIdx = next.findIndex((item) => item.cartKey === cartKey);
        if (existingIdx >= 0) {
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: Math.min(99, next[existingIdx].quantity + entry.quantity),
          };
        } else {
          next.push({
            cartKey,
            pizza: entry.pizza,
            quantity: entry.quantity,
            customization: entry.customization,
          });
        }
      }
      return next;
    });
    setEditingCartItem(null);
    setDetailModalPizza(null);
    navigate('order');
  };

  const handleUpdateQuantity = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartKey === cartKey
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const activeBranch = deliveryCoverage?.matchingBranches[0];

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-white text-zinc-950">
        <Navbar
          settings={settings}
          categories={categories}
          currentRoute={route}
          cartCount={cartCount}
          selectedLocation={selectedLocation}
          currentCustomer={currentCustomer}
          onNavigate={navigate}
          onJumpToCategory={handleJumpToCategory}
          onOpenCart={() => setCartOpen(true)}
          onOpenLocationModal={openLocationModal}
          onOpenAuthModal={() => setAuthModalOpen(true)}
        />

        <main className="flex-1">
          {route === 'home' && (
            <HomePage
              categories={categories}
              pizzas={pizzas}
              offers={offers}
              reviews={reviews}
              cart={cart}
              settings={settings}
              activeBranch={activeBranch}
              selectedLocation={selectedLocation}
              deliveryCoverage={deliveryCoverage}
              onNavigate={navigate}
              onJumpToCategory={handleJumpToCategory}
              onSelectProduct={(pizza) => {
                setEditingCartItem(null);
                setDetailModalPizza(pizza);
              }}
              onOpenLocationModal={openLocationModal}
            />
          )}

          {route === 'menu' && (
            <MenuPage
              categories={categories}
              banners={banners}
              pizzas={pizzas}
              cart={cart}
              settings={settings}
              activeBranch={activeBranch}
              selectedLocation={selectedLocation}
              deliveryCoverage={deliveryCoverage}
              targetCategorySlug={targetCategorySlug}
              onClearTargetCategory={() => setTargetCategorySlug(null)}
              onSelectProduct={(pizza) => {
                setEditingCartItem(null);
                setDetailModalPizza(pizza);
              }}
              onOpenLocationModal={openLocationModal}
            />
          )}

          {route === 'about' && (
            <AboutPage settings={settings} onNavigate={navigate} />
          )}

          {route === 'order' && (
            <OrderPage
              cart={cart}
              branches={branches}
              offers={offers}
              settings={settings}
              selectedLocation={selectedLocation}
              deliveryCoverage={deliveryCoverage}
              currentCustomer={currentCustomer}
              onOpenAuthModal={() => setAuthModalOpen(true)}
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onEditCartItem={(item) => {
                setEditingCartItem(item);
                setDetailModalPizza(item.pizza);
              }}
              onClearCart={handleClearCart}
              onNavigate={navigate}
              onOpenLocationModal={openLocationModal}
              onUpdateLocation={handleConfirmLocation}
            />
          )}

          {route === 'locations' && (
            <LocationsPage
              branches={branches}
              settings={settings}
              selectedLocation={selectedLocation}
              onNavigate={navigate}
            />
          )}

          {route === 'contact' && <ContactPage settings={settings} />}

          {route === 'admin' && (
            <AdminPage
              categories={categories}
              banners={banners}
              pizzas={pizzas}
              branches={branches}
              offers={offers}
              settings={settings}
              isLiveSeeded={isLiveSeeded}
              onRefreshStorefront={refreshStorefront}
            />
          )}
        </main>

        <Footer
          settings={settings}
          branches={branches}
          selectedBranchId={activeBranch?.id ?? deliveryCoverage?.cityBranches[0]?.id}
          onNavigate={navigate}
        />

        <ProductDetailModal
          key={editingCartItem ? `edit:${editingCartItem.cartKey}` : detailModalPizza?.id ?? 'closed'}
          pizza={detailModalPizza}
          editingCartItem={editingCartItem}
          allPizzas={pizzas}
          categories={categories}
          existingCart={cart}
          settings={settings}
          activeBranch={activeBranch}
          selectedLocation={selectedLocation}
          isDeliveryCovered={Boolean(deliveryCoverage?.isCovered)}
          onClose={() => {
            setDetailModalPizza(null);
            setEditingCartItem(null);
          }}
          onContinueToCheckout={handleCommitBuilderOrderAndCheckout}
        />

        <CartDrawer
          open={cartOpen}
          cart={cart}
          settings={settings}
          activeBranch={activeBranch}
          selectedLocation={selectedLocation}
          isDeliveryCovered={Boolean(deliveryCoverage?.isCovered)}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onProceedToCheckout={() => navigate('order')}
          onExploreMenu={() => navigate('menu')}
        />

        <LocationModal
          key={locationModalOpen ? 'location-open' : 'location-closed'}
          open={locationModalOpen}
          canDismiss={Boolean(selectedLocation) || route === 'admin'}
          brandName={settings.brandName}
          currencySymbol={settings.currencySymbol}
          branches={branches}
          currentLocation={selectedLocation}
          onConfirm={handleConfirmLocation}
          onClose={() => setLocationModalOpen(false)}
        />

        <CustomerAuthModal
          open={authModalOpen}
          brandName={settings.brandName}
          customer={currentCustomer}
          onClose={() => setAuthModalOpen(false)}
          onCustomerAuthenticated={(acct) => {
            if (acct.authMethod === 'google') {
              setGoogleCustomer(acct);
            } else {
              setEmailCustomer(acct);
            }
          }}
          onSignOut={handleCustomerSignOut}
        />
      </div>
    </ErrorBoundary>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useState } from 'react';
import { AboutPage } from './components/AboutPage';
import { AdminPage } from './components/AdminPage';
import { CartDrawer } from './components/CartDrawer';
import { ContactPage } from './components/ContactPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { LocationsPage } from './components/LocationsPage';
import { MenuPage } from './components/MenuPage';
import { Navbar } from './components/Navbar';
import { OrderPage } from './components/OrderPage';
import {
  DEFAULT_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_CATEGORIES,
  INITIAL_OFFERS,
  INITIAL_PIZZAS,
  INITIAL_REVIEWS,
} from './data/seedCatalog';
import { loadStorefrontData } from './lib/restaurantService';
import type {
  Branch,
  CartItem,
  Category,
  Offer,
  PageRoute,
  Pizza,
  Review,
  StorefrontSettings,
} from './types/restaurant';

const CART_STORAGE_KEY = 'pizza_house_cart_v1';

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

  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [pizzas, setPizzas] = useState<Pizza[]>(INITIAL_PIZZAS);
  const [offers, setOffers] = useState<Offer[]>(INITIAL_OFFERS);
  const [branches, setBranches] = useState<Branch[]>(INITIAL_BRANCHES);
  const [reviews, setReviews] = useState<Review[]>(INITIAL_REVIEWS);
  const [settings, setSettings] = useState<StorefrontSettings>(DEFAULT_SETTINGS);
  const [isLiveSeeded, setIsLiveSeeded] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage failure
    }
    return [];
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage failure
    }
  }, [cart]);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRouteFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const refreshStorefront = useCallback(async () => {
    const snapshot = await loadStorefrontData();
    setCategories(snapshot.categories);
    setPizzas(snapshot.pizzas);
    setOffers(snapshot.offers);
    setBranches(snapshot.branches);
    setReviews(snapshot.reviews);
    setSettings(snapshot.settings);
    setIsLiveSeeded(snapshot.isLiveSeeded);
  }, []);

  useEffect(() => {
    void refreshStorefront();
  }, [refreshStorefront]);

  const navigate = (nextRoute: PageRoute) => {
    setRoute(nextRoute);
    window.location.hash = nextRoute === 'home' ? '' : `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (pizza: Pizza) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.pizza.id === pizza.id);
      if (existing) {
        return prev.map((item) =>
          item.pizza.id === pizza.id
            ? { ...item, quantity: Math.min(99, item.quantity + 1) }
            : item,
        );
      }
      return [...prev, { pizza, quantity: 1 }];
    });
  };

  const handleUpdateQuantity = (pizzaId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.pizza.id === pizzaId
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (pizzaId: string) => {
    setCart((prev) => prev.filter((item) => item.pizza.id !== pizzaId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-white text-zinc-950">
        <Navbar
          brandName={settings.brandName}
          currentRoute={route}
          cartCount={cartCount}
          onNavigate={navigate}
          onOpenCart={() => setCartOpen(true)}
        />

        <main className="flex-1">
          {route === 'home' && (
            <HomePage
              pizzas={pizzas}
              offers={offers}
              reviews={reviews}
              cart={cart}
              settings={settings}
              onNavigate={navigate}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={handleUpdateQuantity}
            />
          )}

          {route === 'menu' && (
            <MenuPage
              categories={categories}
              pizzas={pizzas}
              cart={cart}
              settings={settings}
              onAddToCart={handleAddToCart}
              onUpdateQuantity={handleUpdateQuantity}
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
              onUpdateQuantity={handleUpdateQuantity}
              onRemoveItem={handleRemoveItem}
              onClearCart={handleClearCart}
              onNavigate={navigate}
            />
          )}

          {route === 'locations' && (
            <LocationsPage branches={branches} onNavigate={navigate} />
          )}

          {route === 'contact' && <ContactPage settings={settings} />}

          {route === 'admin' && (
            <AdminPage
              categories={categories}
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
          onNavigate={navigate}
        />

        <CartDrawer
          open={cartOpen}
          cart={cart}
          settings={settings}
          onClose={() => setCartOpen(false)}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onProceedToCheckout={() => navigate('order')}
          onExploreMenu={() => navigate('menu')}
        />
      </div>
    </ErrorBoundary>
  );
}

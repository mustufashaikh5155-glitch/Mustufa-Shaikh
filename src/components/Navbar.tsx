import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';
import type { PageRoute } from '../types/restaurant';

interface NavbarProps {
  brandName: string;
  currentRoute: PageRoute;
  cartCount: number;
  onNavigate: (route: PageRoute) => void;
  onOpenCart: () => void;
}

const NAV_ITEMS: { route: PageRoute; label: string }[] = [
  { route: 'menu', label: 'Menu' },
  { route: 'about', label: 'About' },
  { route: 'locations', label: 'Locations' },
  { route: 'contact', label: 'Contact' },
  { route: 'admin', label: 'Admin' },
];

export function Navbar({
  brandName,
  currentRoute,
  cartCount,
  onNavigate,
  onOpenCart,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: PageRoute) => {
    onNavigate(route);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800/80 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('home')}
          aria-label={`${brandName} Home`}
          className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white hover:text-red-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-sm"
        >
          {brandName}
        </button>

        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                  active
                    ? 'text-white border-red-600'
                    : 'text-zinc-300 border-transparent hover:text-white hover:border-zinc-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Order</span>
            {cartCount > 0 && (
              <span className="font-mono tabular-nums text-xs bg-zinc-950/70 px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 text-zinc-200 hover:text-white rounded-lg border border-zinc-800 hover:border-zinc-700 transition-colors"
          >
            {mobileOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-zinc-800 bg-zinc-950 px-4 py-4 space-y-1"
        >
          <button
            type="button"
            onClick={() => handleNav('home')}
            className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
              currentRoute === 'home'
                ? 'bg-zinc-900 text-white'
                : 'text-zinc-300 hover:bg-zinc-900/60 hover:text-white'
            }`}
          >
            Home
          </button>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleNav(item.route)}
              className={`w-full text-left px-3 py-3 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                currentRoute === item.route
                  ? 'bg-zinc-900 text-white'
                  : 'text-zinc-300 hover:bg-zinc-900/60 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav('order')}
            className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-red-400 hover:bg-zinc-900/60 min-h-[44px]"
          >
            Checkout & Cart
          </button>
        </nav>
      )}
    </header>
  );
}

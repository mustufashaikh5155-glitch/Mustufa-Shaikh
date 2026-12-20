import { useState } from 'react';
import { ChevronDown, MapPin, Menu, ShoppingBag, User, X } from 'lucide-react';
import type {
  Category,
  CustomerAccount,
  PageRoute,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';

interface NavbarProps {
  settings: StorefrontSettings;
  categories: Category[];
  currentRoute: PageRoute;
  cartCount: number;
  selectedLocation: SelectedLocation | null;
  currentCustomer: CustomerAccount | null;
  onNavigate: (route: PageRoute) => void;
  onJumpToCategory: (slug: string) => void;
  onOpenCart: () => void;
  onOpenLocationModal: () => void;
  onOpenAuthModal: () => void;
}

const NAV_ITEMS: { route: PageRoute; label: string }[] = [
  { route: 'menu', label: 'Menu' },
  { route: 'about', label: 'About' },
  { route: 'locations', label: 'Locations' },
  { route: 'contact', label: 'Contact' },
  { route: 'admin', label: 'Admin' },
];

export function Navbar({
  settings,
  categories,
  currentRoute,
  cartCount,
  selectedLocation,
  currentCustomer,
  onNavigate,
  onJumpToCategory,
  onOpenCart,
  onOpenLocationModal,
  onOpenAuthModal,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuDropdownOpen, setMenuDropdownOpen] = useState(false);

  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const handleNav = (route: PageRoute) => {
    onNavigate(route);
    setMobileOpen(false);
    setMenuDropdownOpen(false);
  };

  const handleCategoryClick = (slug: string) => {
    onJumpToCategory(slug);
    setMobileOpen(false);
    setMenuDropdownOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-800/80 text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={() => handleNav('home')}
          aria-label={`${settings.brandName} Home`}
          className="inline-flex items-center gap-2.5 font-display text-xl sm:text-2xl font-semibold tracking-tight text-white hover:text-red-500 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 rounded-sm"
        >
          {settings.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={`${settings.brandName} logo`}
              className="w-8 h-8 rounded-md object-cover border border-white/15"
            />
          ) : null}
          <span>{settings.brandName}</span>
        </button>

        <nav
          aria-label="Main navigation"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            if (item.route === 'menu') {
              return (
                <div
                  key={item.route}
                  className="relative"
                  onMouseEnter={() => setMenuDropdownOpen(true)}
                  onMouseLeave={() => setMenuDropdownOpen(false)}
                >
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleNav('menu')}
                      className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                        active
                          ? 'text-white border-red-600'
                          : 'text-zinc-300 border-transparent hover:text-white hover:border-zinc-600'
                      }`}
                    >
                      Menu
                    </button>
                    <button
                      type="button"
                      aria-label="Browse menu categories"
                      aria-expanded={menuDropdownOpen}
                      onClick={() => setMenuDropdownOpen((o) => !o)}
                      className="p-1 text-zinc-400 hover:text-white transition-colors"
                    >
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {menuDropdownOpen && sortedCategories.length > 0 && (
                    <div className="absolute left-0 top-full pt-2 w-72 z-50">
                      <div className="bg-zinc-950 border border-zinc-800 rounded-xl shadow-2xl p-2 grid grid-cols-2 gap-1">
                        {sortedCategories.map((cat) => (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => handleCategoryClick(cat.slug)}
                            className="text-left px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-red-600 hover:text-white rounded-lg transition-colors truncate"
                          >
                            {cat.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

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

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLocationModal}
            aria-label="Change delivery location"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 border border-zinc-700 hover:border-zinc-500 bg-zinc-900/80 text-zinc-200 hover:text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] max-w-[165px]"
          >
            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {selectedLocation ? selectedLocation.displayArea : 'Set Location'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            aria-label={currentCustomer ? 'View customer account' : 'Sign in to customer account'}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 border border-zinc-700 hover:border-zinc-500 bg-zinc-900/80 text-zinc-200 hover:text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] max-w-[140px]"
          >
            <User className="w-3.5 h-3.5 text-red-500 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {currentCustomer ? currentCustomer.name.split(' ')[0] : 'Sign In'}
            </span>
          </button>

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
          className="md:hidden border-t border-zinc-800 bg-zinc-950 px-4 py-4 space-y-2 max-h-[82vh] overflow-y-auto"
        >
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenLocationModal();
            }}
            className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-white bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2 min-h-[44px] mb-2"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <MapPin className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {selectedLocation
                  ? `${selectedLocation.displayArea}, ${selectedLocation.displayCity}`
                  : 'Select Delivery Location'}
              </span>
            </span>
            <span className="text-xs text-red-400 shrink-0">Change</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenAuthModal();
            }}
            className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-white bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2 min-h-[44px] mb-2"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <User className="w-4 h-4 text-red-500 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {currentCustomer
                  ? `${currentCustomer.name} (${currentCustomer.email})`
                  : 'Customer Sign In (No Password)'}
              </span>
            </span>
            <span className="text-xs text-red-400 shrink-0">
              {currentCustomer ? 'Account' : 'Sign In'}
            </span>
          </button>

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

          {sortedCategories.length > 0 && (
            <div className="pt-2 border-t border-zinc-800">
              <p className="px-3 pb-2 text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">
                Menu Categories
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {sortedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryClick(cat.slug)}
                    className="text-left px-3 py-2 text-xs text-zinc-300 bg-zinc-900/70 hover:bg-red-600 hover:text-white rounded-lg transition-colors"
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleNav('order')}
            className="w-full text-left px-3 py-3 rounded-lg text-sm font-medium text-red-400 hover:bg-zinc-900/60 min-h-[44px]"
          >
            Checkout &amp; Cart
          </button>
        </nav>
      )}
    </header>
  );
}

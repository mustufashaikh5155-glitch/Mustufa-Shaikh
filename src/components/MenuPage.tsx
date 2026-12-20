import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { INITIAL_CATEGORIES } from '../data/seedCatalog';
import {
  formatCurrency,
  isProductAvailableAtBranch,
  resolveAreaDeliveryFee,
} from '../lib/pricing';
import type {
  BannerDestinationType,
  Branch,
  CartItem,
  Category,
  DeliveryCoverageResult,
  Pizza,
  PromotionalBanner,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';
import { PizzaCard } from './PizzaCard';
import { SafeImage } from './SafeImage';

interface MenuPageProps {
  categories: Category[];
  banners?: PromotionalBanner[];
  pizzas: Pizza[];
  cart: CartItem[];
  settings: StorefrontSettings;
  activeBranch?: Branch;
  selectedLocation: SelectedLocation | null;
  deliveryCoverage: DeliveryCoverageResult | null;
  targetCategorySlug: string | null;
  onClearTargetCategory: () => void;
  onSelectProduct: (pizza: Pizza) => void;
  onOpenLocationModal: () => void;
}

export function MenuPage({
  categories,
  banners = [],
  pizzas,
  cart,
  settings,
  activeBranch,
  selectedLocation,
  deliveryCoverage,
  targetCategorySlug,
  onClearTargetCategory,
  onSelectProduct,
  onOpenLocationModal,
}: MenuPageProps) {
  const [activeCategorySlug, setActiveCategorySlug] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);
  const stickyNavRef = useRef<HTMLDivElement | null>(null);
  const categoryNavRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const menuContentRef = useRef<HTMLElement | null>(null);
  const lastSearchScrollAtRef = useRef<number>(0);
  const manualExpandScrollYRef = useRef<number | null>(null);
  const manualCollapseRef = useRef<boolean>(false);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const programmaticScrollTimerRef = useRef<number | null>(null);

  const COLLAPSE_SCROLL_Y = 220;
  const EXPAND_SCROLL_Y = 80;
  const MANUAL_EXPAND_HOLD_DISTANCE = 180;

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.sortOrder - b.sortOrder),
    [categories],
  );

  const getHeaderHeight = () => {
    const headerEl = document.querySelector('header');
    return headerEl ? headerEl.getBoundingClientRect().height : 64;
  };

  const getStickyStackHeight = () => {
    const stickyHeight = stickyNavRef.current
      ? stickyNavRef.current.getBoundingClientRect().height
      : 0;
    return getHeaderHeight() + stickyHeight;
  };

  const getCollapsedStickyStackHeight = () => {
    const navRowHeight = categoryNavRef.current
      ? categoryNavRef.current.getBoundingClientRect().height
      : 36;
    // py-1.5 (12px) + 1px bottom border
    return getHeaderHeight() + navRowHeight + 13;
  };

  const markProgrammaticScroll = () => {
    isProgrammaticScrollRef.current = true;
    if (programmaticScrollTimerRef.current !== null) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }
    programmaticScrollTimerRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      programmaticScrollTimerRef.current = null;
    }, 800);
  };

  const scrollToElementBelowSticky = (
    el: HTMLElement,
    extraGap = 16,
    useCollapsedOffset = false,
  ) => {
    const offset =
      (useCollapsedOffset ? getCollapsedStickyStackHeight() : getStickyStackHeight()) +
      extraGap;
    const targetTop = Math.max(
      0,
      window.scrollY + el.getBoundingClientRect().top - offset,
    );
    markProgrammaticScroll();
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  };

  const centerCategoryButtonHorizontally = (slug: string) => {
    const navEl = categoryNavRef.current;
    if (!navEl || navEl.scrollWidth <= navEl.clientWidth) return;
    const btnEl = navEl.querySelector<HTMLButtonElement>(`[data-category-slug="${slug}"]`);
    if (!btnEl) return;
    const targetLeft =
      btnEl.offsetLeft - navEl.clientWidth / 2 + btnEl.offsetWidth / 2;
    navEl.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  };

  const handleToggleCollapse = () => {
    if (isCollapsed) {
      manualCollapseRef.current = false;
      manualExpandScrollYRef.current = window.scrollY;
      setIsCollapsed(false);
    } else {
      manualExpandScrollYRef.current = null;
      manualCollapseRef.current = window.scrollY <= EXPAND_SCROLL_Y;
      setIsCollapsed(true);
    }
  };

  useEffect(() => {
    if (!selectedLocation) return;

    const handleScroll = () => {
      if (isProgrammaticScrollRef.current) return;
      const y = window.scrollY;

      if (y <= EXPAND_SCROLL_Y) {
        manualExpandScrollYRef.current = null;
        if (!manualCollapseRef.current) {
          setIsCollapsed((prev) => (prev ? false : prev));
        }
        return;
      }

      manualCollapseRef.current = false;

      if (document.activeElement === searchInputRef.current) {
        return;
      }

      if (manualExpandScrollYRef.current !== null) {
        if (Math.abs(y - manualExpandScrollYRef.current) > MANUAL_EXPAND_HOLD_DISTANCE && y > manualExpandScrollYRef.current) {
          manualExpandScrollYRef.current = null;
          setIsCollapsed(true);
        }
        return;
      }

      if (y >= COLLAPSE_SCROLL_Y) {
        setIsCollapsed((prev) => (prev ? prev : true));
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (programmaticScrollTimerRef.current !== null) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, [selectedLocation]);

  const scrollToCategorySection = (slug: string) => {
    setActiveCategorySlug(slug);
    centerCategoryButtonHorizontally(slug);

    if (slug === 'all') {
      manualExpandScrollYRef.current = null;
      manualCollapseRef.current = false;
      setIsCollapsed(false);
      markProgrammaticScroll();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const scrollTarget = () => {
      const el = document.getElementById(`category-${slug}`);
      if (el) {
        const elDocTop = window.scrollY + el.getBoundingClientRect().top;
        const shouldCollapse =
          elDocTop > COLLAPSE_SCROLL_Y &&
          document.activeElement !== searchInputRef.current;
        if (shouldCollapse) {
          manualExpandScrollYRef.current = null;
          manualCollapseRef.current = false;
          setIsCollapsed(true);
        }
        scrollToElementBelowSticky(el, 16, shouldCollapse || isCollapsed);
        return true;
      }
      return false;
    };

    const existing = document.getElementById(`category-${slug}`);
    if (existing) {
      window.requestAnimationFrame(() => {
        scrollTarget();
      });
      return;
    }

    if (searchQuery.trim()) {
      setSearchQuery('');
      window.setTimeout(() => {
        scrollTarget();
      }, 60);
    }
  };

  const handleSearchChange = (nextValue: string) => {
    setSearchQuery(nextValue);
    if (
      nextValue.trim() &&
      menuContentRef.current &&
      Date.now() - lastSearchScrollAtRef.current > 600
    ) {
      const stickyStackHeight = getStickyStackHeight();
      const contentTop = menuContentRef.current.getBoundingClientRect().top;
      if (contentTop < stickyStackHeight - 24) {
        lastSearchScrollAtRef.current = Date.now();
        window.requestAnimationFrame(() => {
          if (menuContentRef.current) {
            scrollToElementBelowSticky(menuContentRef.current, 12, false);
          }
        });
      }
    }
  };

  useEffect(() => {
    if (!targetCategorySlug || !selectedLocation) return;
    const timer = window.setTimeout(() => {
      scrollToCategorySection(targetCategorySlug);
      onClearTargetCategory();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [targetCategorySlug, selectedLocation, onClearTargetCategory]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const sectionsWithItems = useMemo(() => {
    return sortedCategories
      .map((cat) => {
        const items = pizzas.filter((p) => {
          const matchesCat =
            p.categoryId === cat.id ||
            p.categoryName.toLowerCase() === cat.name.toLowerCase();
          if (!matchesCat) return false;
          if (!normalizedQuery) return true;
          return (
            p.name.toLowerCase().includes(normalizedQuery) ||
            p.description.toLowerCase().includes(normalizedQuery) ||
            p.categoryName.toLowerCase().includes(normalizedQuery) ||
            p.includedItems.some((inc) => inc.toLowerCase().includes(normalizedQuery))
          );
        });
        return { category: cat, items };
      })
      .filter((section) => (normalizedQuery ? section.items.length > 0 : true));
  }, [sortedCategories, pizzas, normalizedQuery]);

  const resolveBannerAction = (
    destinationType?: BannerDestinationType,
    destinationId?: string,
  ): { onClick: () => void; ariaLabel: string } | null => {
    if (!destinationType || destinationType === 'none' || !destinationId) {
      return null;
    }
    if (destinationType === 'category') {
      const targetCat = sortedCategories.find(
        (c) => c.id === destinationId || c.slug === destinationId,
      );
      if (!targetCat) return null;
      return {
        onClick: () => scrollToCategorySection(targetCat.slug),
        ariaLabel: `Go to ${targetCat.name}`,
      };
    }
    const targetItem = pizzas.find((p) => p.id === destinationId);
    if (!targetItem) return null;
    return {
      onClick: () => onSelectProduct(targetItem),
      ariaLabel: `View ${targetItem.name}`,
    };
  };

  const enabledBannersByCategory = useMemo(() => {
    const map = new Map<string, PromotionalBanner[]>();
    const sorted = [...banners]
      .filter((b) => b.enabled !== false && b.imageUrl)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    for (const banner of sorted) {
      const key = banner.categoryId || '';
      const list = map.get(key) ?? [];
      list.push(banner);
      map.set(key, list);
    }
    return map;
  }, [banners]);

  const activeCategoryObj = useMemo(
    () => sortedCategories.find((c) => c.slug === activeCategorySlug) ?? null,
    [sortedCategories, activeCategorySlug],
  );

  const totalDisplayedItems = useMemo(
    () => sectionsWithItems.reduce((sum, s) => sum + s.items.length, 0),
    [sectionsWithItems],
  );

  const getQtyInCart = (pizzaId: string) =>
    cart
      .filter((c) => c.pizza.id === pizzaId)
      .reduce((sum, c) => sum + c.quantity, 0);

  const activeAreaFee = resolveAreaDeliveryFee({
    branch: deliveryCoverage?.matchingBranches[0],
    area: selectedLocation?.displayArea,
    settings,
    fulfillmentMode: deliveryCoverage?.isCovered ? 'delivery' : 'pickup',
    discountedSubtotal: 1,
  });

  return (
    <div className="bg-white min-h-screen">
      <section className="bg-zinc-950 text-white py-14 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Complete Restaurant Menu
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white mb-4">
            Deals, Hearth Pizzas &amp; Kitchen Craft
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Click any deal or dish to explore included items, select pizza
            flavors, upgrade crusts, add extra toppings, and see live pricing.
          </p>
        </div>
      </section>

      {!selectedLocation ? (
        <section className="py-20">
          <div className="max-w-xl mx-auto px-4 sm:px-6 text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
              <MapPin className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2 className="font-display text-3xl font-semibold text-zinc-950">
              Where are you ordering from?
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Please confirm your city and delivery area before browsing the
              ordering menu so we can calculate exact kitchen coverage and area
              delivery charges.
            </p>
            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>Select Your Location</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Sticky Combined Search & Category Navigation Bar (Below Main Header) */}
          <div
            ref={stickyNavRef}
            className="sticky top-16 z-30 bg-white border-b border-zinc-200 shadow-sm"
          >
            <div
              className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 transition-[padding] duration-200 ${
                isCollapsed ? 'py-1.5' : 'py-2 sm:py-2.5'
              }`}
            >
              {/* Row 1 (Collapsible): Search Bar on Its Own Row (Left) & Active Filter Info + Reset + Collapse Toggle (Right) */}
              <div
                aria-hidden={isCollapsed}
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                  isCollapsed
                    ? 'grid-rows-[0fr] opacity-0 pointer-events-none'
                    : 'grid-rows-[1fr] opacity-100'
                }`}
              >
                <div className="overflow-hidden min-h-0">
                  <div className="pb-1.5 sm:pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-4">
                    <div className="relative w-full sm:max-w-md lg:max-w-lg">
                      <Search
                        className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        tabIndex={isCollapsed ? -1 : undefined}
                        value={searchQuery}
                        onChange={(e) => handleSearchChange(e.target.value)}
                        placeholder="Search deals, pizzas, pastas, drinks..."
                        aria-label="Search menu"
                        className="w-full h-9 sm:h-10 pl-10 pr-10 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950 transition-colors"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          tabIndex={isCollapsed ? -1 : undefined}
                          onClick={() => setSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-950 p-1 rounded-lg transition-colors"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-x-2.5 gap-y-1 text-xs text-zinc-600 min-h-[24px]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-zinc-900 truncate">
                          {activeCategoryObj ? activeCategoryObj.name : 'All Categories'}
                        </span>
                        <span aria-hidden="true" className="text-zinc-300">
                          &middot;
                        </span>
                        <span className="font-mono tabular-nums text-zinc-600 whitespace-nowrap">
                          {totalDisplayedItems}{' '}
                          {totalDisplayedItems === 1 ? 'selection' : 'selections'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {(activeCategorySlug !== 'all' || normalizedQuery) && (
                          <button
                            type="button"
                            tabIndex={isCollapsed ? -1 : undefined}
                            onClick={() => {
                              setActiveCategorySlug('all');
                              setSearchQuery('');
                            }}
                            className="px-2.5 py-1 text-xs font-semibold text-red-700 hover:text-white bg-red-50 hover:bg-red-600 border border-red-200 hover:border-red-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            Reset Filters
                          </button>
                        )}
                        <button
                          type="button"
                          tabIndex={isCollapsed ? -1 : undefined}
                          onClick={handleToggleCollapse}
                          aria-label="Collapse search and category navigation"
                          aria-expanded={!isCollapsed}
                          title="Collapse menu bar"
                          className="w-8 h-8 rounded-lg border border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-950 hover:border-zinc-950 hover:text-white inline-flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                        >
                          <ChevronDown
                            className="w-4 h-4 rotate-180 transition-transform duration-200"
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Single Horizontal Scrollable Row of Category Buttons (+ Expand Toggle when Collapsed) */}
              <div className="flex items-center gap-2">
                <nav
                  ref={categoryNavRef}
                  aria-label="Menu categories"
                  className={`flex flex-nowrap items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar touch-pan-x ${
                    isCollapsed
                      ? 'flex-1 min-w-0'
                      : 'w-full -mx-4 px-4 scroll-px-4 sm:-mx-6 sm:px-6 sm:scroll-px-6 lg:mx-0 lg:px-0 lg:scroll-px-0'
                  }`}
                >
                  <button
                    type="button"
                    data-category-slug="all"
                    onClick={() => scrollToCategorySection('all')}
                    aria-pressed={activeCategorySlug === 'all'}
                    className={`${
                      isCollapsed
                        ? 'min-h-[32px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 text-xs'
                        : 'min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm'
                    } font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 ${
                      activeCategorySlug === 'all'
                        ? 'bg-red-600 border-red-600 text-white shadow-sm'
                        : 'bg-zinc-50 border-zinc-300 text-zinc-900 hover:bg-zinc-950 hover:border-zinc-950 hover:text-white'
                    }`}
                  >
                    All Categories
                  </button>
                  {sortedCategories.map((cat) => {
                    const isSelected = activeCategorySlug === cat.slug;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-category-slug={cat.slug}
                        onClick={() => scrollToCategorySection(cat.slug)}
                        aria-pressed={isSelected}
                        className={`${
                          isCollapsed
                            ? 'min-h-[32px] sm:min-h-[34px] px-3 sm:px-3.5 py-1 text-xs'
                            : 'min-h-[36px] sm:min-h-[38px] px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm'
                        } font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 ${
                          isSelected
                            ? 'bg-red-600 border-red-600 text-white shadow-sm'
                            : 'bg-zinc-50 border-zinc-300 text-zinc-900 hover:bg-zinc-950 hover:border-zinc-950 hover:text-white'
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </nav>

                {isCollapsed && (
                  <button
                    type="button"
                    onClick={handleToggleCollapse}
                    aria-label="Expand search and category navigation"
                    aria-expanded={!isCollapsed}
                    title="Expand search and menu bar"
                    className="h-[32px] sm:h-[34px] px-2.5 rounded-lg border border-zinc-300 bg-zinc-50 text-zinc-800 hover:bg-zinc-950 hover:border-zinc-950 hover:text-white inline-flex items-center gap-1 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <ChevronDown
                      className="w-3.5 h-3.5 transition-transform duration-200"
                      aria-hidden="true"
                    />
                  </button>
                )}
              </div>
            </div>
          </div>

          <section
            ref={menuContentRef}
            className={`py-6 sm:py-9 ${
              isCollapsed ? 'scroll-mt-32' : 'scroll-mt-44 sm:scroll-mt-48'
            }`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12">
              {/* Delivery Coverage & Area Fee Bar */}
              <div
                className={`px-4 py-3.5 sm:px-5 sm:py-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                  deliveryCoverage?.isCovered
                    ? 'bg-zinc-50/80 border-zinc-200 text-zinc-900'
                    : 'bg-red-50/80 border-red-200 text-red-950'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                      deliveryCoverage?.isCovered
                        ? 'bg-white border-zinc-200 text-red-600'
                        : 'bg-white border-red-200 text-red-700'
                    }`}
                  >
                    {deliveryCoverage?.isCovered ? (
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-zinc-950 truncate">
                      {selectedLocation.displayArea}, {selectedLocation.displayCity}
                    </p>
                    {deliveryCoverage?.isCovered ? (
                      <p className="text-xs sm:text-[13px] text-zinc-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>
                          Delivering from{' '}
                          <strong className="font-semibold text-zinc-900">
                            {deliveryCoverage.matchingBranches[0]?.name}
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-zinc-300">
                          &middot;
                        </span>
                        <span className="font-mono tabular-nums text-zinc-700">
                          ~{deliveryCoverage.estimatedMinutes} min
                        </span>
                        <span aria-hidden="true" className="text-zinc-300">
                          &middot;
                        </span>
                        <span>
                          Delivery{' '}
                          <strong className="font-mono tabular-nums font-semibold text-zinc-950">
                            {activeAreaFee === 0
                              ? 'Free'
                              : formatCurrency(activeAreaFee, settings.currencySymbol)}
                          </strong>
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs sm:text-[13px] text-red-800">
                        Delivery is currently unavailable for this area. Branch pickup and
                        WhatsApp concierge orders remain open.
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenLocationModal}
                  className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-semibold text-zinc-800 hover:text-red-700 bg-white hover:bg-red-50/70 border border-zinc-200 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center min-h-[36px]"
                >
                  Change Location
                </button>
              </div>

              {sectionsWithItems.length === 0 ? (
                <div className="py-16 px-6 text-center border border-zinc-200 rounded-xl bg-zinc-50 space-y-4">
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    No matching dishes or deals found
                  </h2>
                  <p className="text-sm text-zinc-600 max-w-md mx-auto">
                    Try another keyword or reset your search to view all{' '}
                    {sortedCategories.length} categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategorySlug('all');
                    }}
                    className="px-5 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
                  >
                    Show Full Menu
                  </button>
                </div>
              ) : (
                <div className="space-y-16">
                  {sectionsWithItems.map(({ category, items }) => (
                    <section
                      key={category.id}
                      id={`category-${category.slug}`}
                      className={`space-y-7 ${
                        isCollapsed ? 'scroll-mt-32' : 'scroll-mt-44 sm:scroll-mt-48'
                      }`}
                    >
                      {/* Promotional Category Banner */}
                      {(() => {
                        const categoryBannerAction = resolveBannerAction(
                          category.bannerDestinationType,
                          category.bannerDestinationId,
                        );
                        const extraBanners = enabledBannersByCategory.get(category.id) ?? [];

                        const matchedSeedCategory = INITIAL_CATEGORIES.find(
                          (c) => c.id === category.id || c.slug === category.slug,
                        );
                        const firstProductPhoto = items.find((p) =>
                          p.imageUrl?.startsWith('/src/assets/images/'),
                        )?.imageUrl;
                        const categoryPhotoUrl = matchedSeedCategory
                          ? matchedSeedCategory.bannerImageUrl
                          : category.bannerImageUrl?.startsWith('/src/assets/images/')
                            ? category.bannerImageUrl
                            : firstProductPhoto ||
                              '/src/assets/images/hero_artisan_pizza_1797089308436.jpg';

                        return (
                          <>
                            {category.bannerVisible !== false ? (
                              <div
                                role={categoryBannerAction ? 'button' : undefined}
                                tabIndex={categoryBannerAction ? 0 : undefined}
                                aria-label={categoryBannerAction?.ariaLabel}
                                onClick={categoryBannerAction?.onClick}
                                onKeyDown={
                                  categoryBannerAction
                                    ? (e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          categoryBannerAction.onClick();
                                        }
                                      }
                                    : undefined
                                }
                                className={`relative overflow-hidden rounded-2xl bg-zinc-950 text-white border border-zinc-800 ${
                                  categoryBannerAction ? 'cursor-pointer' : ''
                                }`}
                              >
                                <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
                                  <div className="lg:col-span-8 p-7 sm:p-10 space-y-2.5 z-10">
                                    <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold font-sans">
                                      {category.name} &middot;{' '}
                                      <span className="tabular-nums">{items.length}</span>{' '}
                                      {items.length === 1 ? 'Selection' : 'Selections'}
                                    </p>
                                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                                      {category.bannerHeadline || category.name}
                                    </h2>
                                    {(category.bannerSubtext ?? category.description) && (
                                      <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
                                        {category.bannerSubtext ?? category.description}
                                      </p>
                                    )}
                                  </div>
                                  <div className="lg:col-span-4 h-44 sm:h-52 lg:h-full relative overflow-hidden bg-zinc-900">
                                    <SafeImage
                                      src={categoryPhotoUrl}
                                      alt={`${category.name} banner`}
                                      className="w-full h-full object-cover object-center"
                                    />
                                    <div className="hidden lg:block absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-zinc-950 to-transparent" />
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-baseline justify-between gap-4 border-b border-zinc-200 pb-3">
                                <h2 className="font-display text-2xl font-semibold text-zinc-950 tracking-tight">
                                  {category.name}
                                </h2>
                                <span className="text-xs text-zinc-500 font-mono tabular-nums">
                                  {items.length} {items.length === 1 ? 'Selection' : 'Selections'}
                                </span>
                              </div>
                            )}

                            {extraBanners.map((banner) => {
                              const action = resolveBannerAction(
                                banner.destinationType,
                                banner.destinationId,
                              );
                              return (
                                <div
                                  key={banner.id}
                                  role={action ? 'button' : undefined}
                                  tabIndex={action ? 0 : undefined}
                                  aria-label={action?.ariaLabel}
                                  onClick={action?.onClick}
                                  onKeyDown={
                                    action
                                      ? (e) => {
                                          if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            action.onClick();
                                          }
                                        }
                                      : undefined
                                  }
                                  className={`relative overflow-hidden rounded-2xl bg-zinc-950 text-white border border-zinc-800 ${
                                    action ? 'cursor-pointer' : ''
                                  }`}
                                >
                                  <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
                                    <div className="lg:col-span-8 p-7 sm:p-10 space-y-2.5 z-10">
                                      <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold font-sans">
                                        {category.name}
                                      </p>
                                      <h3 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                                        {banner.title}
                                      </h3>
                                      {banner.description && (
                                        <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
                                          {banner.description}
                                        </p>
                                      )}
                                    </div>
                                    <div className="lg:col-span-4 h-44 sm:h-52 lg:h-full relative overflow-hidden bg-zinc-900">
                                      <SafeImage
                                        src={banner.imageUrl}
                                        alt={banner.title}
                                        className="w-full h-full object-cover object-center"
                                      />
                                      <div className="hidden lg:block absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-zinc-950 to-transparent" />
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        );
                      })()}

                      {/* Category Product Cards */}
                      {items.length === 0 ? (
                        <p className="text-sm text-zinc-500 py-6 border border-dashed border-zinc-200 rounded-xl text-center">
                          New seasonal items coming soon to {category.name}.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                          {items.map((pizza) => (
                            <PizzaCard
                              key={pizza.id}
                              pizza={pizza}
                              currencySymbol={settings.currencySymbol}
                              quantityInCart={getQtyInCart(pizza.id)}
                              branchAvailable={isProductAvailableAtBranch(pizza, activeBranch)}
                              onSelect={onSelectProduct}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  MapPin,
  Star,
} from 'lucide-react';
import { isProductAvailableAtBranch } from '../lib/pricing';
import type {
  Branch,
  CartItem,
  Category,
  DeliveryCoverageResult,
  Offer,
  PageRoute,
  Pizza,
  Review,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';
import { HeroSlider } from './HeroSlider';
import { PizzaCard } from './PizzaCard';
import { SafeImage } from './SafeImage';

interface HomePageProps {
  categories: Category[];
  pizzas: Pizza[];
  offers: Offer[];
  reviews: Review[];
  cart: CartItem[];
  settings: StorefrontSettings;
  activeBranch?: Branch;
  selectedLocation: SelectedLocation | null;
  deliveryCoverage: DeliveryCoverageResult | null;
  onNavigate: (route: PageRoute) => void;
  onJumpToCategory: (slug: string) => void;
  onSelectProduct: (pizza: Pizza) => void;
  onOpenLocationModal: () => void;
}

export function HomePage({
  categories,
  pizzas,
  offers,
  reviews,
  cart,
  settings,
  activeBranch,
  selectedLocation,
  deliveryCoverage,
  onNavigate,
  onJumpToCategory,
  onSelectProduct,
  onOpenLocationModal,
}: HomePageProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const featuredPizzas = pizzas.filter((p) => p.isFeatured && p.isAvailable).slice(0, 3);
  const bestSellers = pizzas.filter((p) => p.isBestSeller && p.isAvailable).slice(0, 3);
  const activeOffers = offers.filter((o) => o.isActive).slice(0, 3);
  const sortedCategories = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);

  const getQtyInCart = (pizzaId: string) =>
    cart
      .filter((c) => c.pizza.id === pizzaId)
      .reduce((sum, c) => sum + c.quantity, 0);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      setCopiedCode(code);
    }
  };

  return (
    <div>
      {/* Full-Width Hero Banner Slider */}
      <HeroSlider
        slides={settings.heroSlides}
        hasCartItems={cart.length > 0}
        onNavigate={onNavigate}
      />

      {/* Delivery Status & Culinary Standards Strip */}
      <section className="bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {selectedLocation ? (
            <div className="pb-6 mb-6 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                {deliveryCoverage?.isCovered ? (
                  <CheckCircle2
                    className="w-5 h-5 text-red-500 shrink-0 mt-0.5 sm:mt-0"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-5 h-5 text-red-400 shrink-0 mt-0.5 sm:mt-0"
                    aria-hidden="true"
                  />
                )}
                <div className="text-sm">
                  <span className="font-semibold text-white">
                    {selectedLocation.displayArea}, {selectedLocation.displayCity}
                  </span>
                  <span className="text-zinc-400 mx-2">&middot;</span>
                  {deliveryCoverage?.isCovered ? (
                    <span className="text-zinc-200">
                      Delivery available ({deliveryCoverage.matchingBranches[0]?.name} &middot;{' '}
                      <span className="font-mono tabular-nums">
                        ~{deliveryCoverage.estimatedMinutes} min
                      </span>
                      )
                    </span>
                  ) : (
                    <span className="text-red-300">
                      Delivery unavailable in this area &middot; Branch pickup available
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenLocationModal}
                className="text-xs font-semibold text-white hover:text-red-400 underline self-start sm:self-auto whitespace-nowrap"
              >
                Change Location
              </button>
            </div>
          ) : null}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                485&deg;C
              </p>
              <p className="text-xs text-zinc-400 mt-1">Oak-Fired Brick Hearth</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                72 hrs
              </p>
              <p className="text-xs text-zinc-400 mt-1">Cold Dough Fermentation</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                {sortedCategories.length} Categories
              </p>
              <p className="text-xs text-zinc-400 mt-1">Deals, Pizzas, Pasta &amp; More</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                4.9 / 5
              </p>
              <p className="text-xs text-zinc-400 mt-1">Verified Guest Rating</p>
            </div>
          </div>
        </div>
      </section>

      {!selectedLocation ? (
        <section className="py-20 bg-white">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
              Confirm Your Location to Unlock the Menu
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 max-w-xl mx-auto leading-relaxed">
              Select your city and neighborhood area first so we can verify
              kitchen delivery coverage and exact delivery fees before showing our ordering menu.
            </p>
            <button
              type="button"
              onClick={onOpenLocationModal}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              <span>Select Delivery Location</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Browse Menu Categories */}
          <section className="py-16 bg-zinc-50 border-b border-zinc-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div className="space-y-1.5">
                  <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
                    Full Kitchen Menu
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 tracking-tight">
                    Jump to Any Category
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 hover:text-red-700 transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <span>Explore Complete Menu</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {sortedCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => onJumpToCategory(cat.slug)}
                    className="group relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 text-left aspect-[16/10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <SafeImage
                      src={cat.bannerImageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 opacity-80"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                    <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                      <p className="font-display text-lg font-semibold leading-tight">
                        {cat.name}
                      </p>
                      <p className="text-[11px] text-zinc-300 line-clamp-1 mt-0.5">
                        {cat.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Featured Deals & Pizzas */}
          <section className="py-20 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
                    Chef&apos;s Selection &amp; Signature Deals
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
                    Featured Feasts &amp; Pizzas
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950 hover:text-red-700 transition-colors whitespace-nowrap self-start sm:self-auto"
                >
                  <span>View Full Menu</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {featuredPizzas.map((pizza) => (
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
            </div>
          </section>

          {/* Best Sellers */}
          <section className="py-20 bg-zinc-50 border-y border-zinc-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
                <div className="space-y-2 max-w-xl">
                  <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
                    Guest Favorites
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
                    Best Sellers
                  </h2>
                </div>
                <p className="text-sm text-zinc-600 max-w-sm">
                  Click any deal or item to customize pizza flavors, crusts,
                  extra toppings, and sides.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {bestSellers.map((pizza) => (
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
            </div>
          </section>
        </>
      )}

      {/* Special Offers */}
      <section className="py-20 bg-zinc-950 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
                Seasonal Privileges
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-white tracking-tight">
                Special Offers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('order')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-red-400 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <span>Apply at Checkout</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {activeOffers.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-col justify-between p-7 bg-zinc-900/70 border border-zinc-800 rounded-xl space-y-6"
              >
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.16em] text-red-400 font-semibold">
                    {offer.discountText}
                  </p>
                  <h3 className="font-display text-2xl font-semibold text-white">
                    {offer.title}
                  </h3>
                  <p className="text-sm text-zinc-300 leading-relaxed">
                    {offer.subtitle}
                  </p>
                </div>

                <div className="pt-5 border-t border-zinc-800 flex items-center justify-between gap-4">
                  <div>
                    <span className="block text-[11px] uppercase tracking-wider text-zinc-400">
                      Promo Code
                    </span>
                    <span className="font-mono text-sm font-semibold text-white tracking-wider">
                      {offer.promoCode}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(offer.promoCode)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-700 hover:border-red-500 text-xs font-semibold text-white rounded-lg transition-colors min-h-[36px]"
                  >
                    {copiedCode === offer.promoCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-red-400" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Customer Reviews */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="space-y-2 max-w-xl mb-12">
            <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
              Guest Notes
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
              Loved Across Every Table
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {reviews.map((review) => (
              <blockquote
                key={review.id}
                className="flex flex-col justify-between p-7 bg-zinc-50 border border-zinc-200 rounded-xl space-y-6"
              >
                <div className="space-y-4">
                  <div
                    className="flex items-center gap-1 text-red-600"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    {Array.from({ length: review.rating }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-4 h-4 fill-current"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <p className="text-sm text-zinc-700 leading-relaxed">
                    &ldquo;{review.comment}&rdquo;
                  </p>
                </div>

                <footer className="pt-4 border-t border-zinc-200">
                  <p className="text-sm font-semibold text-zinc-950">
                    {review.customerName}
                  </p>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {review.city} &middot; Ordered {review.pizzaOrdered}
                  </p>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

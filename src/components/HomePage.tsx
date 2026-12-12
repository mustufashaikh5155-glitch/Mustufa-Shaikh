import { useState } from 'react';
import { ArrowRight, Check, Copy, Star } from 'lucide-react';
import { HERO_IMAGE_URL } from '../data/seedCatalog';
import type {
  CartItem,
  Offer,
  PageRoute,
  Pizza,
  Review,
  StorefrontSettings,
} from '../types/restaurant';
import { PizzaCard } from './PizzaCard';
import { SafeImage } from './SafeImage';

interface HomePageProps {
  pizzas: Pizza[];
  offers: Offer[];
  reviews: Review[];
  cart: CartItem[];
  settings: StorefrontSettings;
  onNavigate: (route: PageRoute) => void;
  onAddToCart: (pizza: Pizza) => void;
  onUpdateQuantity: (pizzaId: string, delta: number) => void;
}

export function HomePage({
  pizzas,
  offers,
  reviews,
  cart,
  settings,
  onNavigate,
  onAddToCart,
  onUpdateQuantity,
}: HomePageProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const featuredPizzas = pizzas.filter((p) => p.isFeatured && p.isAvailable).slice(0, 3);
  const bestSellers = pizzas.filter((p) => p.isBestSeller && p.isAvailable).slice(0, 3);
  const activeOffers = offers.filter((o) => o.isActive).slice(0, 3);

  const getQty = (pizzaId: string) =>
    cart.find((c) => c.pizza.id === pizzaId)?.quantity ?? 0;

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
      {/* Hero Section */}
      <section className="relative bg-zinc-950 text-white overflow-hidden">
        <div className="absolute inset-0">
          <SafeImage
            src={HERO_IMAGE_URL}
            alt="Freshly baked wood-fired artisan pizza on dark slate"
            className="w-full h-full object-cover object-center opacity-60"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-zinc-950/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-transparent to-zinc-950/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-24 sm:py-32 lg:py-40">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs uppercase tracking-[0.22em] text-red-400 font-semibold font-sans">
              Wood-Fired Neapolitan Kitchen &middot; Est. 2018
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white leading-[1.08] text-balance">
              Freshly Baked. Always Delicious.
            </h1>
            <p className="text-base sm:text-lg text-zinc-200 leading-relaxed max-w-xl">
              Crafted with 72-hour cold-fermented sourdough, crushed DOP San
              Marzano tomatoes, and fior di latte mozzarella—blistered in our
              485&deg;C brick oven to order.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('order')}
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
              >
                <span>Order Now</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="inline-flex items-center gap-2 px-6 py-3.5 border border-white/30 hover:border-white bg-black/30 hover:bg-black/50 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px] whitespace-nowrap"
              >
                <span>Explore Menu</span>
              </button>
            </div>
          </div>

          <div className="mt-14 pt-8 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-6 max-w-3xl">
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                485&deg;C
              </p>
              <p className="text-xs text-zinc-300 mt-1">Oak-Fired Brick Hearth</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                72 hrs
              </p>
              <p className="text-xs text-zinc-300 mt-1">Cold Dough Fermentation</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                90 sec
              </p>
              <p className="text-xs text-zinc-300 mt-1">Artisan Bake Time</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-semibold text-white">
                4.9 / 5
              </p>
              <p className="text-xs text-zinc-300 mt-1">Verified Guest Rating</p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Pizzas */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div className="space-y-2 max-w-xl">
              <p className="text-xs uppercase tracking-[0.2em] text-red-700 font-semibold font-sans">
                Chef&apos;s Selection
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-zinc-950 tracking-tight">
                Featured Pizzas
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
                quantityInCart={getQty(pizza.id)}
                onAdd={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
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
              Our highest-ordered wood-fired pies across dine-in tables and
              express city delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {bestSellers.map((pizza) => (
              <PizzaCard
                key={pizza.id}
                pizza={pizza}
                currencySymbol={settings.currencySymbol}
                quantityInCart={getQty(pizza.id)}
                onAdd={onAddToCart}
                onUpdateQuantity={onUpdateQuantity}
              />
            ))}
          </div>
        </div>
      </section>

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

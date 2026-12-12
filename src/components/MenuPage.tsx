import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type {
  CartItem,
  Category,
  Pizza,
  StorefrontSettings,
} from '../types/restaurant';
import { PizzaCard } from './PizzaCard';

interface MenuPageProps {
  categories: Category[];
  pizzas: Pizza[];
  cart: CartItem[];
  settings: StorefrontSettings;
  onAddToCart: (pizza: Pizza) => void;
  onUpdateQuantity: (pizzaId: string, delta: number) => void;
}

export function MenuPage({
  categories,
  pizzas,
  cart,
  settings,
  onAddToCart,
  onUpdateQuantity,
}: MenuPageProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const filteredPizzas = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return pizzas.filter((pizza) => {
      const matchesCategory =
        selectedCategory === 'all' || pizza.categoryId === selectedCategory;
      const matchesQuery =
        !query ||
        pizza.name.toLowerCase().includes(query) ||
        pizza.description.toLowerCase().includes(query) ||
        pizza.categoryName.toLowerCase().includes(query);
      return matchesCategory && matchesQuery;
    });
  }, [pizzas, selectedCategory, searchQuery]);

  const getQty = (pizzaId: string) =>
    cart.find((c) => c.pizza.id === pizzaId)?.quantity ?? 0;

  return (
    <div className="bg-white min-h-screen">
      <section className="bg-zinc-950 text-white py-16 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-3">
            Artisan Selection
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white mb-4">
            The Wood-Fired Menu
          </h1>
          <p className="text-sm sm:text-base text-zinc-300 max-w-2xl leading-relaxed">
            Every dough ball is cold-fermented for 72 hours, hand-stretched to
            order, and baked on volcanic stone at 485&deg;C.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {/* Filter & Search Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-zinc-200">
            <div
              role="tablist"
              aria-label="Filter pizzas by category"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                  selectedCategory === 'all'
                    ? 'bg-zinc-950 text-white'
                    : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950'
                }`}
              >
                All Pizzas
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                    selectedCategory === cat.id
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-950'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72 shrink-0">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ingredients or pizza..."
                aria-label="Search pizzas"
                className="w-full pl-10 pr-9 py-2.5 text-sm bg-zinc-50 border border-zinc-200 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-zinc-950"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 p-1"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {filteredPizzas.length === 0 ? (
            <div className="py-16 text-center border border-zinc-200 rounded-xl bg-zinc-50 space-y-4">
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                No matching pizzas found
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                No menu items matched your current category or search query.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredPizzas.map((pizza) => (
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
          )}
        </div>
      </section>
    </div>
  );
}

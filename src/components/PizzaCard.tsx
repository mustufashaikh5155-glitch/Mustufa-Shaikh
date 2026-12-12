import { Minus, Plus } from 'lucide-react';
import type { Pizza } from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface PizzaCardProps {
  pizza: Pizza;
  currencySymbol: string;
  quantityInCart: number;
  onAdd: (pizza: Pizza) => void;
  onUpdateQuantity: (pizzaId: string, delta: number) => void;
}

export function PizzaCard({
  pizza,
  currencySymbol,
  quantityInCart,
  onAdd,
  onUpdateQuantity,
}: PizzaCardProps) {
  return (
    <article className="group flex flex-col bg-white border border-zinc-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-zinc-950/5">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
        <SafeImage
          src={pizza.imageUrl}
          alt={pizza.name}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        {!pizza.isAvailable && (
          <div className="absolute inset-0 bg-zinc-950/75 flex items-center justify-center">
            <span className="text-xs uppercase tracking-[0.18em] text-white font-semibold">
              Sold Out Today
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col p-6">
        <div className="flex items-center gap-2 text-xs text-zinc-500 font-medium mb-2">
          <span>{pizza.categoryName}</span>
          <span aria-hidden="true">&middot;</span>
          <span className="tabular-nums">{pizza.prepTimeMinutes} min</span>
          {pizza.isBestSeller && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="text-red-700 font-semibold">Best Seller</span>
            </>
          )}
        </div>

        <h3 className="font-display text-xl font-semibold text-zinc-950 leading-snug mb-2">
          {pizza.name}
        </h3>

        <p className="text-sm text-zinc-600 leading-relaxed line-clamp-2 mb-6 flex-1">
          {pizza.description}
        </p>

        <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-4">
          <span className="font-mono tabular-nums text-lg font-semibold text-zinc-950">
            {currencySymbol}
            {pizza.price.toFixed(2)}
          </span>

          {!pizza.isAvailable ? (
            <span className="text-xs font-medium text-zinc-400">
              Unavailable
            </span>
          ) : quantityInCart > 0 ? (
            <div className="inline-flex items-center border border-zinc-300 rounded-lg bg-zinc-50">
              <button
                type="button"
                onClick={() => onUpdateQuantity(pizza.id, -1)}
                aria-label={`Decrease quantity of ${pizza.name}`}
                className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 rounded-l-lg transition-colors"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="w-8 text-center font-mono tabular-nums text-sm font-semibold text-zinc-950">
                {quantityInCart}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQuantity(pizza.id, 1)}
                aria-label={`Increase quantity of ${pizza.name}`}
                className="w-10 h-10 flex items-center justify-center text-zinc-700 hover:text-zinc-950 hover:bg-zinc-100 rounded-r-lg transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(pizza)}
              className="px-4 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              Add to Cart
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

import { Plus } from 'lucide-react';
import { formatCurrency, getEffectiveBasePrice } from '../lib/pricing';
import type { Pizza } from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface PizzaCardProps {
  pizza: Pizza;
  currencySymbol: string;
  quantityInCart: number;
  branchAvailable?: boolean;
  onSelect: (pizza: Pizza) => void;
}

export function PizzaCard({
  pizza,
  currencySymbol,
  quantityInCart,
  branchAvailable = true,
  onSelect,
}: PizzaCardProps) {
  const { listPrice, effectivePrice, itemDiscount } = getEffectiveBasePrice(pizza);
  const available = pizza.isAvailable && branchAvailable;

  return (
    <article className="group flex flex-col bg-white border border-zinc-200 rounded-xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-zinc-950/5">
      <button
        type="button"
        onClick={() => onSelect(pizza)}
        className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        aria-label={`Order and customize ${pizza.name}`}
      >
        <SafeImage
          src={pizza.imageUrl}
          alt={pizza.name}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        {!available && (
          <div className="absolute inset-0 bg-zinc-950/75 flex items-center justify-center px-4 text-center">
            <span className="text-xs uppercase tracking-[0.18em] text-white font-semibold">
              {!pizza.isAvailable ? 'Sold Out Today' : 'Unavailable at Branch'}
            </span>
          </div>
        )}
      </button>

      <div className="flex-1 flex flex-col p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 font-medium mb-2">
          <span>{pizza.categoryName}</span>
          <span aria-hidden="true">&middot;</span>
          <span className="tabular-nums">{pizza.prepTimeMinutes} min</span>
          {pizza.isBestSeller && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="text-red-700 font-semibold">Best Seller</span>
            </>
          )}
          {itemDiscount > 0 && (
            <>
              <span aria-hidden="true">&middot;</span>
              <span className="text-red-700 font-semibold">
                Save {formatCurrency(itemDiscount, currencySymbol)}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(pizza)}
          className="text-left focus-visible:outline-none"
        >
          <h3 className="font-display text-xl font-semibold text-zinc-950 group-hover:text-red-700 transition-colors leading-snug mb-2">
            {pizza.name}
          </h3>
        </button>

        <p className="text-sm text-zinc-600 leading-relaxed line-clamp-2 mb-3 flex-1">
          {pizza.description}
        </p>

        {pizza.includedItems.length > 0 && (
          <p className="text-xs text-zinc-500 line-clamp-1 mb-4">
            Includes: {pizza.includedItems.slice(0, 2).join(' · ')}
            {pizza.includedItems.length > 2 ? ` +${pizza.includedItems.length - 2} more` : ''}
          </p>
        )}

        <div className="pt-4 border-t border-zinc-100 flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-2">
            <span className="font-mono tabular-nums text-lg font-semibold text-zinc-950">
              {formatCurrency(effectivePrice, currencySymbol)}
            </span>
            {itemDiscount > 0 && (
              <span className="font-mono tabular-nums text-xs text-zinc-400 line-through">
                {formatCurrency(listPrice, currencySymbol)}
              </span>
            )}
          </div>

          {!available ? (
            <span className="text-xs font-medium text-zinc-400">
              Unavailable
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onSelect(pizza)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>
                {quantityInCart > 0
                  ? `In Order (${quantityInCart})`
                  : pizza.itemType === 'deal'
                    ? 'Order Deal'
                    : 'Order Now'}
              </span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

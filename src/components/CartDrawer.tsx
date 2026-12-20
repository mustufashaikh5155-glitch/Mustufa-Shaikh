import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  computeCartItemUnitPrice,
  formatCurrency,
  formatCustomizationSummary,
  resolveAreaDeliveryFee,
} from '../lib/pricing';
import type {
  Branch,
  CartItem,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  cart: CartItem[];
  settings: StorefrontSettings;
  activeBranch?: Branch;
  selectedLocation: SelectedLocation | null;
  isDeliveryCovered: boolean;
  onClose: () => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onProceedToCheckout: () => void;
  onExploreMenu: () => void;
}

export function CartDrawer({
  open,
  cart,
  settings,
  activeBranch,
  selectedLocation,
  isDeliveryCovered,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
  onExploreMenu,
}: CartDrawerProps) {
  if (!open) return null;

  let subtotal = 0;
  let itemDiscountTotal = 0;
  for (const item of cart) {
    const pricing = computeCartItemUnitPrice(item.pizza, item.customization);
    subtotal += pricing.unitPrice * item.quantity;
    itemDiscountTotal += pricing.itemDiscount * item.quantity;
  }
  subtotal = Number(subtotal.toFixed(2));
  itemDiscountTotal = Number(itemDiscountTotal.toFixed(2));

  const freeDeliveryRemaining = Math.max(
    0,
    settings.freeDeliveryThreshold - subtotal,
  );
  const deliveryFee = resolveAreaDeliveryFee({
    branch: activeBranch,
    area: selectedLocation?.displayArea,
    settings,
    fulfillmentMode: isDeliveryCovered ? 'delivery' : 'pickup',
    discountedSubtotal: subtotal,
  });
  const total = Number((subtotal + deliveryFee).toFixed(2));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Your pizza order bag"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={onClose}
      />

      <aside className="relative z-10 w-full max-w-md bg-white text-zinc-950 h-full flex flex-col border-l border-zinc-200 shadow-2xl">
        <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-zinc-950">
              Your Order
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Freshly baked upon confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order drawer"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-12 h-12 rounded-full bg-zinc-100 flex items-center justify-center mb-4">
                <ShoppingBag className="w-5 h-5 text-zinc-500" aria-hidden="true" />
              </div>
              <h3 className="font-display text-lg font-semibold text-zinc-950 mb-1">
                Your cart is empty
              </h3>
              <p className="text-sm text-zinc-500 max-w-xs mb-6">
                Explore deals, wood-fired pizzas, pastas, and sides to build your order.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onExploreMenu();
                }}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Explore Menu
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {settings.freeDeliveryThreshold > 0 && isDeliveryCovered && (
                freeDeliveryRemaining > 0 ? (
                  <p className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-lg px-3.5 py-2.5">
                    Add{' '}
                    <span className="font-mono tabular-nums font-semibold text-zinc-950">
                      {formatCurrency(freeDeliveryRemaining, settings.currencySymbol)}
                    </span>{' '}
                    more for complimentary express delivery.
                  </p>
                ) : (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 font-medium">
                    Complimentary express delivery unlocked.
                  </p>
                )
              )}

              <ul className="divide-y divide-zinc-200">
                {cart.map((item) => {
                  const unitPricing = computeCartItemUnitPrice(item.pizza, item.customization);
                  const customText = formatCustomizationSummary(item.customization);
                  return (
                    <li key={item.cartKey} className="py-4 flex gap-4">
                      <div className="w-20 h-16 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                        <SafeImage
                          src={item.pizza.imageUrl}
                          alt={item.pizza.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-zinc-950 truncate">
                            {item.pizza.name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.cartKey)}
                            aria-label={`Remove ${item.pizza.name}`}
                            className="text-zinc-400 hover:text-red-700 transition-colors p-1 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>

                        {customText && (
                          <p className="text-[11px] text-zinc-600 mt-1 leading-relaxed">
                            {customText}
                          </p>
                        )}

                        <p className="text-[11px] text-zinc-500 mt-1 font-mono tabular-nums">
                          Base {formatCurrency(unitPricing.effectiveBasePrice, settings.currencySymbol)}
                          {unitPricing.extraCharges > 0
                            ? ` + Extras ${formatCurrency(unitPricing.extraCharges, settings.currencySymbol)}`
                            : ''}
                        </p>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="inline-flex items-center border border-zinc-200 rounded-md">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartKey, -1)}
                              aria-label={`Decrease ${item.pizza.name}`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartKey, 1)}
                              aria-label={`Increase ${item.pizza.name}`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                          <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950">
                            {formatCurrency(unitPricing.unitPrice * item.quantity, settings.currencySymbol)}
                          </span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {cart.length > 0 && (
          <div className="p-6 border-t border-zinc-200 bg-zinc-50 space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(subtotal, settings.currencySymbol)}
                </span>
              </div>
              {itemDiscountTotal > 0 && (
                <div className="flex justify-between text-red-700 text-xs">
                  <span>Deal Discounts Included</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(itemDiscountTotal, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>
                  {isDeliveryCovered
                    ? `Delivery (${selectedLocation?.displayArea || 'Standard'})`
                    : 'Branch Pickup'}
                </span>
                <span className="font-mono tabular-nums">
                  {deliveryFee === 0
                    ? 'Free'
                    : formatCurrency(deliveryFee, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold text-zinc-950 pt-2 border-t border-zinc-200">
                <span>Final Total</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(total, settings.currencySymbol)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onProceedToCheckout();
              }}
              className="w-full py-3 px-5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}

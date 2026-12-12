import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { placeCustomerOrder } from '../lib/restaurantService';
import { FIELD_LIMITS } from '../lib/validation';
import type {
  Branch,
  CartItem,
  Offer,
  Order,
  PageRoute,
  StorefrontSettings,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface OrderPageProps {
  cart: CartItem[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
  onUpdateQuantity: (pizzaId: string, delta: number) => void;
  onRemoveItem: (pizzaId: string) => void;
  onClearCart: () => void;
  onNavigate: (route: PageRoute) => void;
}

export function OrderPage({
  cart,
  branches,
  offers,
  settings,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onNavigate,
}: OrderPageProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [branchName, setBranchName] = useState(
    branches[0]?.name ?? 'Pizza House Flagship — Mercer',
  );
  const [notes, setNotes] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<Offer | null>(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const subtotal = cart.reduce(
    (sum, item) => sum + item.pizza.price * item.quantity,
    0,
  );
  const promoDiscount =
    appliedPromo && appliedPromo.promoCode === 'HOUSEDUO'
      ? Number((subtotal * 0.15).toFixed(2))
      : 0;
  const discountedSubtotal = Math.max(0, subtotal - promoDiscount);
  const freeDeliveryByCode = appliedPromo?.promoCode === 'FREEDELIVER';
  const deliveryFee =
    subtotal === 0 ||
    freeDeliveryByCode ||
    discountedSubtotal >= settings.freeDeliveryThreshold
      ? 0
      : settings.deliveryFee;
  const totalAmount = Number((discountedSubtotal + deliveryFee).toFixed(2));

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      setPromoMessage('');
      return;
    }
    const found = offers.find(
      (o) => o.isActive && o.promoCode.toUpperCase() === code,
    );
    if (!found) {
      setAppliedPromo(null);
      setPromoMessage('Promo code is invalid or expired.');
      return;
    }
    setAppliedPromo(found);
    setPromoMessage(`Applied: ${found.discountText}`);
  };

  const buildWhatsAppMessage = () => {
    const lines = [
      `Hello ${settings.brandName}, I would like to place an order:`,
      '',
      ...cart.map(
        (item) =>
          `- ${item.quantity}x ${item.pizza.name} (${settings.currencySymbol}${(
            item.pizza.price * item.quantity
          ).toFixed(2)})`,
      ),
      '',
      `Subtotal: ${settings.currencySymbol}${discountedSubtotal.toFixed(2)}`,
      `Delivery: ${
        deliveryFee === 0
          ? 'Free'
          : `${settings.currencySymbol}${deliveryFee.toFixed(2)}`
      }`,
      `Total: ${settings.currencySymbol}${totalAmount.toFixed(2)}`,
      '',
      `Name: ${customerName || 'To be provided'}`,
      `Phone: ${customerPhone || 'To be provided'}`,
      `Address: ${deliveryAddress || 'To be provided'}`,
      `Branch: ${branchName}`,
      notes ? `Notes: ${notes}` : '',
    ].filter(Boolean);

    const digits = settings.whatsappNumber.replace(/\D/g, '');
    return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  const validateForm = (): string | null => {
    if (cart.length === 0) return 'Your cart is empty.';
    if (customerName.trim().length < FIELD_LIMITS.customerName.min) {
      return 'Please enter your full name (at least 2 characters).';
    }
    if (customerPhone.trim().length < FIELD_LIMITS.phone.min) {
      return 'Please enter a valid contact phone number.';
    }
    if (deliveryAddress.trim().length < FIELD_LIMITS.deliveryAddress.min) {
      return 'Please enter your complete delivery address.';
    }
    return null;
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setSubmitting(true);
    try {
      const order = await placeCustomerOrder({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        deliveryAddress: deliveryAddress.trim(),
        branchName,
        notes: notes.trim(),
        cart,
        subtotal: discountedSubtotal,
        deliveryFee,
        totalAmount,
        channel: 'web',
      });
      setConfirmedOrder(order);
      onClearCart();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? 'Could not complete your order right now. Please verify your details and try again.'
          : 'Order submission failed.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="bg-zinc-50 min-h-screen py-16">
        <div className="max-w-2xl mx-auto px-4 sm:px-6">
          <div className="bg-white border border-zinc-200 rounded-xl p-8 sm:p-10 space-y-6">
            <div className="flex items-center gap-3 text-red-700">
              <CheckCircle2 className="w-7 h-7 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs uppercase tracking-[0.18em] font-semibold">
                  Order Confirmed
                </p>
                <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
                  Thank you, {confirmedOrder.customerName}
                </h1>
              </div>
            </div>

            <div className="bg-zinc-950 text-white rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="block text-xs text-zinc-400">Order Reference</span>
                <span className="font-mono text-lg font-semibold">
                  {confirmedOrder.orderNumber}
                </span>
              </div>
              <div>
                <span className="block text-xs text-zinc-400">Kitchen Status</span>
                <span className="text-sm font-semibold text-red-400">
                  Received &mdash; Preparing Dough
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm text-zinc-600">
              <p>
                <span className="font-semibold text-zinc-950">Branch:</span>{' '}
                {confirmedOrder.branchName}
              </p>
              <p>
                <span className="font-semibold text-zinc-950">Deliver to:</span>{' '}
                {confirmedOrder.deliveryAddress}
              </p>
              <p>
                <span className="font-semibold text-zinc-950">Phone:</span>{' '}
                <span className="tabular-nums">{confirmedOrder.customerPhone}</span>
              </p>
            </div>

            <div className="border-t border-zinc-200 pt-5 space-y-2.5">
              <h2 className="text-xs uppercase tracking-[0.16em] text-zinc-500 font-semibold font-sans">
                Order Summary
              </h2>
              {confirmedOrder.items.map((item) => (
                <div
                  key={item.pizzaId}
                  className="flex justify-between text-sm text-zinc-800"
                >
                  <span>
                    {item.quantity}x {item.name}
                  </span>
                  <span className="font-mono tabular-nums">
                    {settings.currencySymbol}
                    {item.lineTotal.toFixed(2)}
                  </span>
                </div>
              ))}
              <div className="pt-3 border-t border-zinc-200 flex justify-between font-semibold text-zinc-950">
                <span>Total Paid / Due on Delivery</span>
                <span className="font-mono tabular-nums">
                  {settings.currencySymbol}
                  {confirmedOrder.totalAmount.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="pt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onNavigate('menu');
                }}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Order More Pizzas
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onNavigate('home');
                }}
                className="px-5 py-2.5 border border-zinc-300 hover:border-zinc-950 text-zinc-900 text-sm font-semibold rounded-lg transition-colors"
              >
                Return Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-50 min-h-screen">
      <section className="bg-zinc-950 text-white py-14 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-2">
            Direct Express Delivery
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white">
            Online Ordering & Checkout
          </h1>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {cart.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-zinc-100 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6 text-zinc-500" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                Your order bag is empty
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                Browse our wood-fired pizzas and add your favorites to begin
                checkout.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Browse Pizza Menu
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left: Cart Items & Delivery Form */}
              <div className="lg:col-span-7 space-y-8">
                <div className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="font-display text-2xl font-semibold text-zinc-950">
                      Selected Pizzas
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('menu')}
                      className="text-xs font-semibold text-red-700 hover:text-red-800"
                    >
                      + Add More Items
                    </button>
                  </div>

                  <ul className="divide-y divide-zinc-200">
                    {cart.map((item) => (
                      <li
                        key={item.pizza.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center gap-4"
                      >
                        <div className="flex items-center gap-4 flex-1 min-w-0">
                          <div className="w-20 h-16 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                            <SafeImage
                              src={item.pizza.imageUrl}
                              alt={item.pizza.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-zinc-950 truncate">
                              {item.pizza.name}
                            </h3>
                            <p className="text-xs text-zinc-500">
                              {item.pizza.categoryName} &middot;{' '}
                              <span className="font-mono tabular-nums">
                                {settings.currencySymbol}
                                {item.pizza.price.toFixed(2)}
                              </span>{' '}
                              each
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4">
                          <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.pizza.id, -1)}
                              aria-label={`Decrease ${item.pizza.name}`}
                              className="w-10 h-10 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Minus className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <span className="w-8 text-center font-mono tabular-nums text-sm font-semibold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.pizza.id, 1)}
                              aria-label={`Increase ${item.pizza.name}`}
                              className="w-10 h-10 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Plus className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>

                          <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 w-20 text-right">
                            {settings.currencySymbol}
                            {(item.pizza.price * item.quantity).toFixed(2)}
                          </span>

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.pizza.id)}
                            aria-label={`Remove ${item.pizza.name}`}
                            className="p-2 text-zinc-400 hover:text-red-700 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Delivery Form */}
                <form
                  id="checkout-form"
                  onSubmit={handleSubmitOrder}
                  className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-5"
                >
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    Delivery Details
                  </h2>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                    >
                      {errorMessage}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Full Name *
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.customerName.max}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Marco Bellini"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="customer-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Contact Number *
                      </label>
                      <input
                        id="customer-phone"
                        type="tel"
                        required
                        maxLength={FIELD_LIMITS.phone.max}
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+1 (212) 555-0199"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="delivery-address"
                      className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                    >
                      Delivery Address *
                    </label>
                    <input
                      id="delivery-address"
                      type="text"
                      required
                      maxLength={FIELD_LIMITS.deliveryAddress.max}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Street address, apartment/suite, city"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="branch-select"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Kitchen Branch
                      </label>
                      <select
                        id="branch-select"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                      >
                        {branches.map((branch) => (
                          <option key={branch.id} value={branch.name}>
                            {branch.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="order-notes"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Delivery Notes
                      </label>
                      <input
                        id="order-notes"
                        type="text"
                        maxLength={FIELD_LIMITS.notes.max}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Gate code, extra chili oil, etc."
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                  </div>
                </form>
              </div>

              {/* Right: Order Summary & Actions */}
              <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
                <h2 className="font-display text-2xl font-semibold text-zinc-950">
                  Order Summary
                </h2>

                <div className="space-y-2">
                  <label
                    htmlFor="promo-code"
                    className="block text-xs font-semibold uppercase tracking-wider text-zinc-600"
                  >
                    Promo Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-code"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="e.g. HOUSEDUO or FREEDELIVER"
                      className="flex-1 px-3.5 py-2 text-sm border border-zinc-300 rounded-lg uppercase font-mono focus:outline-none focus:border-zinc-950"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="px-4 py-2 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                    >
                      Apply
                    </button>
                  </div>
                  {promoMessage && (
                    <p
                      className={`text-xs ${
                        appliedPromo ? 'text-red-700 font-medium' : 'text-zinc-500'
                      }`}
                    >
                      {promoMessage}
                    </p>
                  )}
                </div>

                <div className="border-t border-zinc-200 pt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between text-zinc-600">
                    <span>Items Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {settings.currencySymbol}
                      {subtotal.toFixed(2)}
                    </span>
                  </div>
                  {promoDiscount > 0 && (
                    <div className="flex justify-between text-red-700">
                      <span>Promo Discount ({appliedPromo?.promoCode})</span>
                      <span className="font-mono tabular-nums">
                        -{settings.currencySymbol}
                        {promoDiscount.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-600">
                    <span>Express Delivery</span>
                    <span className="font-mono tabular-nums">
                      {deliveryFee === 0
                        ? 'Free'
                        : `${settings.currencySymbol}${deliveryFee.toFixed(2)}`}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg font-semibold text-zinc-950 pt-3 border-t border-zinc-200">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">
                      {settings.currencySymbol}
                      {totalAmount.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={submitting}
                    className="w-full py-3.5 px-5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    {submitting ? 'Placing Order...' : 'Place Order'}
                  </button>

                  <a
                    href={buildWhatsAppMessage()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 border border-zinc-950 text-zinc-950 hover:bg-zinc-950 hover:text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Order via WhatsApp</span>
                  </a>
                </div>

                <p className="text-xs text-zinc-500 leading-relaxed">
                  Payment is collected securely upon delivery or pickup. All
                  orders are baked fresh in 14&ndash;18 minutes.
                </p>
              </aside>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

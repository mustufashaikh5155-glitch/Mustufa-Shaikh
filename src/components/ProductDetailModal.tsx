import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildCartKey,
  computeCartItemUnitPrice,
  formatCurrency,
  getDefaultCustomization,
  getEffectiveBasePrice,
  isProductAvailableAtBranch,
  resolveAreaDeliveryFee,
} from '../lib/pricing';
import type {
  Branch,
  CartItem,
  Category,
  CustomizationOption,
  Pizza,
  SelectedCustomization,
  SelectedLocation,
  StorefrontSettings,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

export interface BuilderOrderEntry {
  pizza: Pizza;
  customization: SelectedCustomization;
  quantity: number;
}

interface BundleLineItem {
  bundleKey: string;
  pizza: Pizza;
  customization: SelectedCustomization;
  quantity: number;
}

interface ProductDetailModalProps {
  pizza: Pizza | null;
  editingCartItem?: CartItem | null;
  allPizzas: Pizza[];
  categories: Category[];
  existingCart: CartItem[];
  settings: StorefrontSettings;
  activeBranch?: Branch;
  selectedLocation: SelectedLocation | null;
  isDeliveryCovered: boolean;
  onClose: () => void;
  onContinueToCheckout: (items: BuilderOrderEntry[], replaceCartKey?: string) => void;
}

type FoodDealTab =
  | 'all'
  | 'small-deals'
  | 'medium-deals'
  | 'large-deals'
  | 'pasta'
  | 'burgers'
  | 'fries'
  | 'sandwiches'
  | 'pizzas'
  | 'other-deals';

const FOOD_DEAL_TABS: { key: FoodDealTab; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'small-deals', label: 'Small Deals' },
  { key: 'medium-deals', label: 'Medium Deals' },
  { key: 'large-deals', label: 'Large Deals' },
  { key: 'pasta', label: 'Pasta' },
  { key: 'burgers', label: 'Burgers' },
  { key: 'fries', label: 'Fries' },
  { key: 'sandwiches', label: 'Sandwiches' },
  { key: 'pizzas', label: 'Additional Pizzas' },
  { key: 'other-deals', label: 'Family & Mix Deals' },
];

function classifyMoreItemTab(item: Pizza): FoodDealTab {
  const catId = item.categoryId.toLowerCase();
  const catName = item.categoryName.trim().toLowerCase();
  if (catId === 'cat-small-deals' || catName.includes('small deal')) return 'small-deals';
  if (catId === 'cat-medium-deals' || catName.includes('medium deal')) return 'medium-deals';
  if (catId === 'cat-large-deals' || catName.includes('large deal')) return 'large-deals';
  if (catId === 'cat-pasta' || catName.includes('pasta')) return 'pasta';
  if (catId === 'cat-burgers' || catName.includes('burger')) return 'burgers';
  if (catId === 'cat-fries' || catName.includes('fries')) return 'fries';
  if (catId === 'cat-sandwiches' || catName.includes('sandwich')) return 'sandwiches';
  if (item.itemType === 'pizza' || catId === 'cat-pizza' || catName === 'pizza') return 'pizzas';
  return 'other-deals';
}

export function ProductDetailModal({
  pizza,
  editingCartItem = null,
  allPizzas,
  existingCart,
  settings,
  activeBranch,
  selectedLocation,
  isDeliveryCovered,
  onClose,
  onContinueToCheckout,
}: ProductDetailModalProps) {
  const initialCustom = useMemo(() => {
    if (!pizza) return null;
    if (editingCartItem && editingCartItem.pizza.id === pizza.id) {
      return editingCartItem.customization;
    }
    return getDefaultCustomization(pizza);
  }, [pizza, editingCartItem]);

  const [selectedFlavors, setSelectedFlavors] = useState<string[]>(
    () => initialCustom?.selectedFlavors ?? [],
  );
  const [selectedSize, setSelectedSize] = useState<CustomizationOption | undefined>(
    () => initialCustom?.size,
  );
  const [selectedCrust, setSelectedCrust] = useState<CustomizationOption | undefined>(
    () => initialCustom?.crust,
  );
  const [selectedToppings, setSelectedToppings] = useState<CustomizationOption[]>(
    () => initialCustom?.toppings ?? [],
  );
  const [selectedAddons, setSelectedAddons] = useState<CustomizationOption[]>(
    () => initialCustom?.addons ?? [],
  );
  const [selectedDrink, setSelectedDrink] = useState<string | undefined>(
    () => initialCustom?.drink,
  );
  const [quantity, setQuantity] = useState(() =>
    editingCartItem && editingCartItem.pizza.id === pizza?.id
      ? Math.max(1, editingCartItem.quantity)
      : 1,
  );
  const [bundleItems, setBundleItems] = useState<BundleLineItem[]>([]);
  const [activeMoreTab, setActiveMoreTab] = useState<FoodDealTab>('all');
  const [cardSizeChoice, setCardSizeChoice] = useState<Record<string, string>>({});

  if (!pizza) return null;

  const isPrimaryAvailable = isProductAvailableAtBranch(pizza, activeBranch);
  const allowPrimaryCustomization = pizza.customizable !== false;
  const enabledSizes = allowPrimaryCustomization
    ? pizza.sizeOptions.filter((o) => o.enabled !== false)
    : [];
  const enabledCrusts = allowPrimaryCustomization
    ? pizza.crustOptions.filter((o) => o.enabled !== false)
    : [];
  const enabledToppings = allowPrimaryCustomization
    ? pizza.toppingOptions.filter((o) => o.enabled !== false)
    : [];
  const enabledAddons = allowPrimaryCustomization
    ? pizza.addonOptions.filter((o) => o.enabled !== false)
    : [];
  const primaryBasePricing = getEffectiveBasePrice(pizza);

  const flavorChoices =
    pizza.availableFlavors.length > 0
      ? pizza.availableFlavors
      : allPizzas
          .filter(
            (p) =>
              p.itemType === 'pizza' && isProductAvailableAtBranch(p, activeBranch),
          )
          .map((p) => p.name);

  const primaryCustomization: SelectedCustomization = {
    selectedFlavors: allowPrimaryCustomization ? selectedFlavors : [],
    size: enabledSizes.some((s) => s.id === selectedSize?.id)
      ? selectedSize
      : enabledSizes[0],
    crust: enabledCrusts.some((c) => c.id === selectedCrust?.id)
      ? selectedCrust
      : enabledCrusts[0],
    toppings: selectedToppings.filter((t) =>
      enabledToppings.some((et) => et.id === t.id),
    ),
    addons: selectedAddons.filter((a) => enabledAddons.some((ea) => ea.id === a.id)),
    drink:
      allowPrimaryCustomization && pizza.drinkOptions.length > 0
        ? selectedDrink ?? pizza.drinkOptions[0]
        : undefined,
  };

  const primaryPriceBreakdown = computeCartItemUnitPrice(pizza, primaryCustomization);
  const primaryLineTotal = Number((primaryPriceBreakdown.unitPrice * quantity).toFixed(2));

  // Database-driven standalone drinks list
  const drinkCatalogItems = allPizzas.filter((item) => {
    if (item.id === pizza.id) return false;
    if (!isProductAvailableAtBranch(item, activeBranch)) return false;
    const catLower = item.categoryName.trim().toLowerCase();
    return item.categoryId === 'cat-drinks' || catLower === 'drinks' || catLower === 'drink';
  });

  // Database-driven More Food & Deals (Pasta, Burgers, Fries, Sandwiches, Additional Pizzas, Small/Medium/Large/Family Deals)
  const moreCatalogItems = allPizzas.filter((item) => {
    if (item.id === pizza.id) return false;
    if (!isProductAvailableAtBranch(item, activeBranch)) return false;
    const catLower = item.categoryName.trim().toLowerCase();
    const isDrink =
      item.categoryId === 'cat-drinks' || catLower === 'drinks' || catLower === 'drink';
    if (isDrink) return false;
    return true;
  });

  const visibleTabs = FOOD_DEAL_TABS.filter((tab) => {
    if (tab.key === 'all') return moreCatalogItems.length > 0;
    return moreCatalogItems.some((item) => classifyMoreItemTab(item) === tab.key);
  });

  const filteredMoreItems =
    activeMoreTab === 'all'
      ? moreCatalogItems
      : moreCatalogItems.filter((item) => classifyMoreItemTab(item) === activeMoreTab);

  const toggleMultiOption = (
    list: CustomizationOption[],
    setList: (next: CustomizationOption[]) => void,
    option: CustomizationOption,
  ) => {
    const exists = list.some((item) => item.id === option.id);
    if (exists) {
      setList(list.filter((item) => item.id !== option.id));
    } else {
      setList([...list, option]);
    }
  };

  const getCustomForCatalogItem = (item: Pizza): SelectedCustomization => {
    const baseCustom = getDefaultCustomization(item);
    if (item.customizable === false) return baseCustom;
    const activeSizes = item.sizeOptions.filter((s) => s.enabled !== false);
    const chosenSizeId = cardSizeChoice[item.id];
    const pickedSize =
      activeSizes.find((s) => s.id === chosenSizeId) ?? baseCustom.size;
    return {
      ...baseCustom,
      size: pickedSize,
    };
  };

  const handleAddBundleItem = (item: Pizza) => {
    const custom = getCustomForCatalogItem(item);
    const bundleKey = buildCartKey(item.id, custom);
    setBundleItems((prev) => {
      const existing = prev.find((b) => b.bundleKey === bundleKey);
      if (existing) {
        return prev.map((b) =>
          b.bundleKey === bundleKey
            ? { ...b, quantity: Math.min(25, b.quantity + 1) }
            : b,
        );
      }
      return [...prev, { bundleKey, pizza: item, customization: custom, quantity: 1 }];
    });
  };

  const handleUpdateBundleQty = (bundleKey: string, delta: number) => {
    setBundleItems((prev) =>
      prev
        .map((b) =>
          b.bundleKey === bundleKey ? { ...b, quantity: b.quantity + delta } : b,
        )
        .filter((b) => b.quantity > 0),
    );
  };

  const handleRemoveBundleItem = (bundleKey: string) => {
    setBundleItems((prev) => prev.filter((b) => b.bundleKey !== bundleKey));
  };

  const getBundleQuantityForItem = (item: Pizza): number => {
    const custom = getCustomForCatalogItem(item);
    const bundleKey = buildCartKey(item.id, custom);
    return bundleItems.find((b) => b.bundleKey === bundleKey)?.quantity ?? 0;
  };

  const bundleSubtotal = Number(
    bundleItems
      .reduce((sum, entry) => {
        const unit = computeCartItemUnitPrice(entry.pizza, entry.customization).unitPrice;
        return sum + unit * entry.quantity;
      }, 0)
      .toFixed(2),
  );
  const bundleCount = bundleItems.reduce((sum, entry) => sum + entry.quantity, 0);

  const otherExistingCart = editingCartItem
    ? existingCart.filter((c) => c.cartKey !== editingCartItem.cartKey)
    : existingCart;

  const existingBagSubtotal = Number(
    otherExistingCart
      .reduce((sum, c) => {
        const unit = computeCartItemUnitPrice(c.pizza, c.customization).unitPrice;
        return sum + unit * c.quantity;
      }, 0)
      .toFixed(2),
  );
  const existingBagCount = otherExistingCart.reduce((sum, c) => sum + c.quantity, 0);

  const combinedItemsSubtotal = Number(
    (primaryLineTotal + bundleSubtotal + existingBagSubtotal).toFixed(2),
  );

  const areaDeliveryFee = resolveAreaDeliveryFee({
    branch: activeBranch,
    area: selectedLocation?.displayArea,
    settings,
    fulfillmentMode: isDeliveryCovered ? 'delivery' : 'pickup',
    discountedSubtotal: combinedItemsSubtotal,
  });

  const combinedTotalWithDelivery = Number(
    (combinedItemsSubtotal + areaDeliveryFee).toFixed(2),
  );

  const totalSelectionCount = quantity + bundleCount;
  const totalOrderItemCount = totalSelectionCount + existingBagCount;

  const renderCustomizationDetails = (
    itemPizza: Pizza,
    custom: SelectedCustomization,
  ) => {
    const sizeLabel =
      custom.size?.label ??
      (itemPizza.customizable === false ? itemPizza.sizeOptions[0]?.label : undefined);
    const primaryDetail = [
      sizeLabel ? `Size: ${sizeLabel}` : '',
      custom.crust ? custom.crust.label : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <>
        <p className="text-xs text-zinc-600 mt-0.5">
          {primaryDetail || itemPizza.categoryName}
        </p>
        {custom.selectedFlavors.length > 0 && (
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Flavors: {custom.selectedFlavors.join(', ')}
          </p>
        )}
        {custom.toppings.length > 0 && (
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Toppings:{' '}
            {custom.toppings
              .map((t) =>
                t.extraPrice > 0
                  ? `${t.label} (+${formatCurrency(t.extraPrice, settings.currencySymbol)})`
                  : t.label,
              )
              .join(', ')}
          </p>
        )}
        {custom.addons.length > 0 && (
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Add-ons:{' '}
            {custom.addons
              .map((a) =>
                a.extraPrice > 0
                  ? `${a.label} (+${formatCurrency(a.extraPrice, settings.currencySymbol)})`
                  : a.label,
              )
              .join(', ')}
          </p>
        )}
        {custom.drink && (
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Included Drink: {custom.drink}
          </p>
        )}
      </>
    );
  };

  const handleContinue = () => {
    if (!isPrimaryAvailable) return;
    const committedItems: BuilderOrderEntry[] = [
      {
        pizza,
        customization: primaryCustomization,
        quantity,
      },
      ...bundleItems.map((b) => ({
        pizza: b.pizza,
        customization: b.customization,
        quantity: b.quantity,
      })),
    ];
    onContinueToCheckout(committedItems, editingCartItem?.cartKey);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        className="fixed inset-0 bg-zinc-950/85 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-6xl bg-white text-zinc-950 rounded-2xl border border-zinc-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Top Modal Bar */}
        <div className="bg-zinc-950 text-white px-5 sm:px-7 py-4 flex items-center justify-between gap-4 border-b border-zinc-800 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.2em] text-red-400 font-semibold">
              {pizza.categoryName} &middot; {editingCartItem ? 'Edit Selected Product' : 'Order Builder'}
            </p>
            <h2
              id="product-modal-title"
              className="font-display text-xl sm:text-2xl font-semibold text-white truncate"
            >
              {editingCartItem
                ? `Edit Your Order \u2014 ${pizza.name}`
                : `Customize Your Order \u2014 ${pizza.name}`}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close order builder"
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg bg-zinc-900 hover:bg-red-600 text-white border border-zinc-700 transition-colors shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Two-Column Body: Left = Builder, Right = Live Order Summary */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* LEFT PANEL: Scrollable Pizza Selection + Add-Ons + Drinks + More Food & Deals */}
          <div className="lg:col-span-7 xl:col-span-8 lg:overflow-y-auto p-5 sm:p-7 space-y-8 border-b lg:border-b-0 lg:border-r border-zinc-200">
            {/* PART 1: Selected Pizza / Dish / Deal Overview & Quantity */}
            <section className="space-y-5">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="w-full sm:w-44 aspect-[4/3] rounded-xl overflow-hidden bg-zinc-950 shrink-0 border border-zinc-200">
                  <SafeImage
                    src={pizza.imageUrl}
                    alt={pizza.name}
                    className="w-full h-full object-cover object-center"
                  />
                </div>
                <div className="flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 font-medium">
                    <span className="text-red-700 font-semibold uppercase tracking-wider">
                      {pizza.categoryName}
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {pizza.prepTimeMinutes} min prep
                    </span>
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-zinc-950 leading-tight">
                    {pizza.name}
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    {pizza.description}
                  </p>

                  <div className="pt-1 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono tabular-nums text-xl font-semibold text-zinc-950">
                        {formatCurrency(
                          primaryPriceBreakdown.unitPrice,
                          settings.currencySymbol,
                        )}
                      </span>
                      {primaryCustomization.size && (
                        <span className="text-xs font-medium text-zinc-500">
                          ({primaryCustomization.size.label})
                        </span>
                      )}
                    </div>

                    {/* Quantity + and - Buttons */}
                    <div className="inline-flex items-center border border-zinc-300 bg-white rounded-lg p-1">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        aria-label="Decrease pizza quantity"
                        className="w-9 h-9 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-md"
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span className="w-9 text-center font-mono tabular-nums text-sm font-semibold">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(25, q + 1))}
                        aria-label="Increase pizza quantity"
                        className="w-9 h-9 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-md"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {!isPrimaryAvailable && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-800"
                >
                  This item is currently unavailable at{' '}
                  <strong>{activeBranch?.name ?? 'the selected branch'}</strong>.
                </div>
              )}

              {/* Included Items Box (For Deals) */}
              {pizza.includedItems.length > 0 && (
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                    What&apos;s Included in This Deal
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {pizza.includedItems.map((inc, idx) => (
                      <li
                        key={`${inc}-${idx}`}
                        className="flex items-start gap-2 text-sm text-zinc-800"
                      >
                        <CheckCircle2
                          className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{inc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Pizza Flavor Selection Slots (For Deals) */}
              {allowPrimaryCustomization && pizza.pizzaSlots > 0 && flavorChoices.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-zinc-950">
                      Choose Your Pizza Flavors ({pizza.pizzaSlots}{' '}
                      {pizza.pizzaSlots === 1 ? 'Pizza' : 'Pizzas'})
                    </h4>
                    <span className="text-xs text-red-700 font-medium">Required</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Array.from({ length: pizza.pizzaSlots }).map((_, slotIdx) => (
                      <div key={slotIdx}>
                        <label
                          htmlFor={`flavor-slot-${slotIdx}`}
                          className="block text-xs font-medium text-zinc-600 mb-1"
                        >
                          Pizza {slotIdx + 1} Flavor
                        </label>
                        <select
                          id={`flavor-slot-${slotIdx}`}
                          value={selectedFlavors[slotIdx] ?? flavorChoices[0]}
                          onChange={(e) => {
                            const next = [...selectedFlavors];
                            next[slotIdx] = e.target.value;
                            setSelectedFlavors(next);
                          }}
                          className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white text-zinc-950 focus:outline-none focus:border-zinc-950 min-h-[44px]"
                        >
                          {flavorChoices.map((fl) => (
                            <option key={fl} value={fl}>
                              {fl}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Size Selection (Small / Medium / Large with live DB price) */}
              {enabledSizes.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-zinc-950">Select Size</h4>
                    <span className="text-xs text-red-700 font-medium">Required</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {enabledSizes.map((size) => {
                      const active = primaryCustomization.size?.id === size.id;
                      const sizeTotalPrice =
                        primaryBasePricing.effectivePrice + size.extraPrice;
                      return (
                        <button
                          key={size.id}
                          type="button"
                          onClick={() => setSelectedSize(size)}
                          className={`p-3.5 rounded-xl border text-left flex flex-col justify-between gap-1 transition-colors min-h-[60px] ${
                            active
                              ? 'border-red-600 bg-red-50/80 text-zinc-950'
                              : 'border-zinc-200 hover:border-zinc-400 text-zinc-800'
                          }`}
                        >
                          <span className="text-sm font-semibold">{size.label}</span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-red-700">
                            {formatCurrency(sizeTotalPrice, settings.currencySymbol)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Crust Selection */}
              {enabledCrusts.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-zinc-950">
                      Crust Selection
                    </h4>
                    <span className="text-xs text-zinc-500">Choose 1</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {enabledCrusts.map((crust) => {
                      const active = primaryCustomization.crust?.id === crust.id;
                      return (
                        <button
                          key={crust.id}
                          type="button"
                          onClick={() => setSelectedCrust(crust)}
                          className={`p-3 rounded-xl border text-left flex flex-col justify-between gap-1 transition-colors min-h-[54px] ${
                            active
                              ? 'border-red-600 bg-red-50/80 text-zinc-950'
                              : 'border-zinc-200 hover:border-zinc-400 text-zinc-800'
                          }`}
                        >
                          <span className="text-sm font-medium leading-snug">
                            {crust.label}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-zinc-600">
                            {crust.extraPrice > 0
                              ? `+${formatCurrency(crust.extraPrice, settings.currencySymbol)}`
                              : 'Included'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Deal Included Beverage Choice (when deal includes a drink) */}
              {allowPrimaryCustomization && pizza.drinkOptions.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold text-zinc-950">
                    Included Deal Beverage
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {pizza.drinkOptions.map((drink) => {
                      const active = selectedDrink === drink;
                      return (
                        <button
                          key={drink}
                          type="button"
                          onClick={() => setSelectedDrink(drink)}
                          className={`px-3.5 py-2.5 rounded-lg border text-left text-sm font-medium transition-colors min-h-[42px] ${
                            active
                              ? 'border-red-600 bg-red-600 text-white'
                              : 'border-zinc-200 hover:border-zinc-400 text-zinc-800'
                          }`}
                        >
                          {drink}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* PART 2A: Extra Toppings & Add-Ons (Multi-Select) */}
            {(enabledToppings.length > 0 || enabledAddons.length > 0) && (
              <section className="pt-6 border-t border-zinc-200 space-y-5">
                {enabledToppings.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-zinc-950">
                        Extra Toppings
                      </h4>
                      <span className="text-xs text-zinc-500">Select multiple</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {enabledToppings.map((topping) => {
                        const checked = selectedToppings.some((t) => t.id === topping.id);
                        return (
                          <button
                            key={topping.id}
                            type="button"
                            onClick={() =>
                              toggleMultiOption(
                                selectedToppings,
                                setSelectedToppings,
                                topping,
                              )
                            }
                            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors min-h-[46px] ${
                              checked
                                ? 'border-zinc-950 bg-zinc-950 text-white'
                                : 'border-zinc-200 hover:border-zinc-400 text-zinc-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 text-sm font-medium">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? 'bg-red-600 border-red-600 text-white'
                                    : 'border-zinc-300'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                              </span>
                              <span>{topping.label}</span>
                            </span>
                            <span
                              className={`font-mono tabular-nums text-xs font-semibold ${
                                checked ? 'text-red-300' : 'text-zinc-600'
                              }`}
                            >
                              +{formatCurrency(topping.extraPrice, settings.currencySymbol)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {enabledAddons.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-semibold text-zinc-950">
                        Quick Dips &amp; Sides Add-Ons
                      </h4>
                      <span className="text-xs text-zinc-500">Select multiple</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {enabledAddons.map((addon) => {
                        const checked = selectedAddons.some((a) => a.id === addon.id);
                        return (
                          <button
                            key={addon.id}
                            type="button"
                            onClick={() =>
                              toggleMultiOption(selectedAddons, setSelectedAddons, addon)
                            }
                            className={`p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors min-h-[46px] ${
                              checked
                                ? 'border-zinc-950 bg-zinc-950 text-white'
                                : 'border-zinc-200 hover:border-zinc-400 text-zinc-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 text-sm font-medium">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                  checked
                                    ? 'bg-red-600 border-red-600 text-white'
                                    : 'border-zinc-300'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                              </span>
                              <span>{addon.label}</span>
                            </span>
                            <span
                              className={`font-mono tabular-nums text-xs font-semibold ${
                                checked ? 'text-red-300' : 'text-zinc-600'
                              }`}
                            >
                              +{formatCurrency(addon.extraPrice, settings.currencySymbol)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* PART 2B: Drinks Prompt ("Would you like to add a drink?") */}
            {drinkCatalogItems.length > 0 && (
              <section className="pt-6 border-t border-zinc-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.18em] text-red-700 font-semibold">
                      Add-Ons &amp; Beverages
                    </p>
                    <h4 className="font-display text-xl font-semibold text-zinc-950">
                      Would you like to add a drink?
                    </h4>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Selected:{' '}
                    <span className="font-medium text-zinc-900">
                      {pizza.name}
                      {primaryCustomization.size ? ` (${primaryCustomization.size.label})` : ''}
                    </span>
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {drinkCatalogItems.map((drinkItem) => {
                    const { effectivePrice } = getEffectiveBasePrice(drinkItem);
                    const qtyAdded = getBundleQuantityForItem(drinkItem);
                    const drinkBundleKey = buildCartKey(
                      drinkItem.id,
                      getCustomForCatalogItem(drinkItem),
                    );
                    return (
                      <div
                        key={drinkItem.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                          qtyAdded > 0
                            ? 'border-red-600 bg-red-50/40'
                            : 'border-zinc-200 bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                            <SafeImage
                              src={drinkItem.imageUrl}
                              alt={drinkItem.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-950 truncate">
                              {drinkItem.name}
                            </p>
                            <p className="font-mono tabular-nums text-xs font-semibold text-zinc-600">
                              {formatCurrency(effectivePrice, settings.currencySymbol)}
                            </p>
                          </div>
                        </div>

                        {qtyAdded > 0 ? (
                          <div className="inline-flex items-center border border-zinc-300 bg-white rounded-lg shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUpdateBundleQty(drinkBundleKey, -1)}
                              aria-label={`Decrease ${drinkItem.name} quantity`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-l-lg"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                              {qtyAdded}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateBundleQty(drinkBundleKey, 1)}
                              aria-label={`Increase ${drinkItem.name} quantity`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-r-lg"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAddBundleItem(drinkItem)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 bg-zinc-950 hover:bg-red-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* PART 3: More Food and Deals */}
            {moreCatalogItems.length > 0 && (
              <section className="pt-6 border-t border-zinc-200 space-y-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.18em] text-red-700 font-semibold">
                    Complete Your Feast
                  </p>
                  <h4 className="font-display text-xl font-semibold text-zinc-950">
                    More Food &amp; Deals
                  </h4>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Add Pasta, Burgers, Fries, Sandwiches, Additional Pizzas, or Small, Medium &amp; Large Deals directly to this order.
                  </p>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {visibleTabs.map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveMoreTab(tab.key)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                        activeMoreTab === tab.key
                          ? 'bg-zinc-950 text-white border-zinc-950'
                          : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {filteredMoreItems.map((item) => {
                    const customForCard = getCustomForCatalogItem(item);
                    const cardPricing = computeCartItemUnitPrice(item, customForCard);
                    const activeSizes = item.sizeOptions.filter((s) => s.enabled !== false);
                    const qtyAdded = getBundleQuantityForItem(item);
                    const itemBundleKey = buildCartKey(item.id, customForCard);

                    return (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                          qtyAdded > 0
                            ? 'border-red-600 bg-red-50/30'
                            : 'border-zinc-200 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-14 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                            <SafeImage
                              src={item.imageUrl}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] uppercase tracking-wider text-red-700 font-semibold">
                              {item.categoryName}
                            </p>
                            <h5 className="text-sm font-semibold text-zinc-950 leading-snug">
                              {item.name}
                            </h5>
                            {item.includedItems.length > 0 ? (
                              <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">
                                {item.includedItems.join(' · ')}
                              </p>
                            ) : (
                              <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">
                                {item.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {item.customizable !== false && activeSizes.length > 1 && (
                          <div className="flex flex-wrap gap-1.5">
                            {activeSizes.map((sz) => {
                              const selected = customForCard.size?.id === sz.id;
                              return (
                                <button
                                  key={sz.id}
                                  type="button"
                                  onClick={() =>
                                    setCardSizeChoice((prev) => ({
                                      ...prev,
                                      [item.id]: sz.id,
                                    }))
                                  }
                                  className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors ${
                                    selected
                                      ? 'bg-zinc-950 text-white border-zinc-950'
                                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:border-zinc-400'
                                  }`}
                                >
                                  {sz.label}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2">
                          <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950">
                            {formatCurrency(cardPricing.unitPrice, settings.currencySymbol)}
                          </span>

                          {qtyAdded > 0 ? (
                            <div className="inline-flex items-center border border-zinc-300 bg-white rounded-lg">
                              <button
                                type="button"
                                onClick={() => handleUpdateBundleQty(itemBundleKey, -1)}
                                aria-label={`Decrease ${item.name} quantity`}
                                className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-l-lg"
                              >
                                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                                {qtyAdded}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateBundleQty(itemBundleKey, 1)}
                                aria-label={`Increase ${item.name} quantity`}
                                className="w-8 h-8 flex items-center justify-center text-zinc-700 hover:bg-zinc-100 rounded-r-lg"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAddBundleItem(item)}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 bg-zinc-950 hover:bg-red-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[34px]"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT PANEL: PART 4 (Live Order Summary) & PART 5 (Continue to Checkout) */}
          <aside className="lg:col-span-5 xl:col-span-4 bg-zinc-50 flex flex-col min-h-0">
            <div className="p-5 sm:p-6 border-b border-zinc-200 bg-white shrink-0">
              <p className="text-[11px] uppercase tracking-[0.18em] text-red-700 font-semibold">
                Live Order Summary
              </p>
              <h3 className="font-display text-xl font-semibold text-zinc-950 mt-0.5">
                Order Items ({totalOrderItemCount})
              </h3>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3">
              {/* Primary Item Currently Being Customized */}
              <div className="p-3.5 bg-white border border-zinc-200 rounded-xl space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-950 leading-snug">
                      {pizza.name}
                    </p>
                    {renderCustomizationDetails(pizza, primaryCustomization)}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 block">
                      {formatCurrency(primaryLineTotal, settings.currencySymbol)}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                      {quantity} x{' '}
                      {formatCurrency(
                        primaryPriceBreakdown.unitPrice,
                        settings.currencySymbol,
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                  <div className="inline-flex items-center border border-zinc-200 rounded-md bg-zinc-50">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease main item quantity"
                      className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-200 rounded-l-md"
                    >
                      <Minus className="w-3 h-3" aria-hidden="true" />
                    </button>
                    <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(25, q + 1))}
                      aria-label="Increase main item quantity"
                      className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-200 rounded-r-md"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                  <span className="text-[11px] font-medium text-red-700">
                    Current Selection
                  </span>
                </div>
              </div>

              {/* Additional Drinks, Sides, Pasta, Burgers, Fries, Sandwiches & Deals */}
              {bundleItems.map((entry) => {
                const unitPrice = computeCartItemUnitPrice(
                  entry.pizza,
                  entry.customization,
                ).unitPrice;
                const lineTotal = Number((unitPrice * entry.quantity).toFixed(2));
                return (
                  <div
                    key={entry.bundleKey}
                    className="p-3.5 bg-white border border-zinc-200 rounded-xl space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-950 leading-snug">
                          {entry.pizza.name}
                        </p>
                        {renderCustomizationDetails(entry.pizza, entry.customization)}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 block">
                          {formatCurrency(lineTotal, settings.currencySymbol)}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                          {entry.quantity} x{' '}
                          {formatCurrency(unitPrice, settings.currencySymbol)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                      <div className="inline-flex items-center border border-zinc-200 rounded-md bg-zinc-50">
                        <button
                          type="button"
                          onClick={() => handleUpdateBundleQty(entry.bundleKey, -1)}
                          aria-label={`Decrease ${entry.pizza.name} quantity`}
                          className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-200 rounded-l-md"
                        >
                          <Minus className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <span className="w-7 text-center font-mono tabular-nums text-xs font-semibold">
                          {entry.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateBundleQty(entry.bundleKey, 1)}
                          aria-label={`Increase ${entry.pizza.name} quantity`}
                          className="w-7 h-7 flex items-center justify-center text-zinc-700 hover:bg-zinc-200 rounded-r-md"
                        >
                          <Plus className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveBundleItem(entry.bundleKey)}
                        aria-label={`Remove ${entry.pizza.name}`}
                        className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Actual Products Previously Added to Cart */}
              {otherExistingCart.length > 0 && (
                <div className="pt-2 space-y-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold px-0.5">
                    Already in Your Order ({existingBagCount})
                  </p>
                  {otherExistingCart.map((cartEntry) => {
                    const unitPrice = computeCartItemUnitPrice(
                      cartEntry.pizza,
                      cartEntry.customization,
                    ).unitPrice;
                    const lineTotal = Number((unitPrice * cartEntry.quantity).toFixed(2));
                    return (
                      <div
                        key={cartEntry.cartKey}
                        className="p-3.5 bg-white border border-zinc-200 rounded-xl space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-zinc-950 leading-snug">
                              {cartEntry.pizza.name}
                            </p>
                            {renderCustomizationDetails(
                              cartEntry.pizza,
                              cartEntry.customization,
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 block">
                              {formatCurrency(lineTotal, settings.currencySymbol)}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                              {cartEntry.quantity} x{' '}
                              {formatCurrency(unitPrice, settings.currencySymbol)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between pt-1.5 border-t border-zinc-100 text-[11px] text-zinc-500">
                          <span className="font-mono tabular-nums font-medium">
                            Qty: {cartEntry.quantity}
                          </span>
                          <span>In Cart</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Price Breakdown */}
            <div className="p-5 sm:p-6 bg-white border-t border-zinc-200 space-y-1.5 text-xs shrink-0">
              <div className="flex justify-between text-zinc-600">
                <span>
                  Current Selection ({quantity}{' '}
                  {quantity === 1 ? 'item' : 'items'})
                </span>
                <span className="font-mono tabular-nums font-semibold text-zinc-950">
                  {formatCurrency(primaryLineTotal, settings.currencySymbol)}
                </span>
              </div>
              {bundleItems.length > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>Added Drinks &amp; Extras ({bundleCount})</span>
                  <span className="font-mono tabular-nums font-semibold text-zinc-950">
                    {formatCurrency(bundleSubtotal, settings.currencySymbol)}
                  </span>
                </div>
              )}
              {otherExistingCart.length > 0 && (
                <div className="flex justify-between text-zinc-600">
                  <span>Already in Order ({existingBagCount})</span>
                  <span className="font-mono tabular-nums font-semibold text-zinc-950">
                    {formatCurrency(existingBagSubtotal, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-zinc-600">
                <span>{isDeliveryCovered ? 'Est. Delivery Fee' : 'Branch Pickup'}</span>
                <span className="font-mono tabular-nums font-semibold text-zinc-950">
                  {areaDeliveryFee === 0
                    ? 'Free'
                    : formatCurrency(areaDeliveryFee, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between items-baseline text-base font-semibold text-zinc-950 pt-2 border-t border-zinc-200">
                <span>Order Total</span>
                <span className="font-mono tabular-nums text-lg text-zinc-950">
                  {formatCurrency(combinedTotalWithDelivery, settings.currencySymbol)}
                </span>
              </div>
            </div>
          </aside>
        </div>

        {/* Fixed Bottom Bar of Order Builder */}
        <div className="shrink-0 bg-white border-t border-zinc-200 px-5 sm:px-7 py-3.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
              {totalOrderItemCount} {totalOrderItemCount === 1 ? 'item' : 'items'} in order
              {areaDeliveryFee === 0
                ? isDeliveryCovered
                  ? ' · Free Delivery'
                  : ' · Branch Pickup'
                : ` · +${formatCurrency(areaDeliveryFee, settings.currencySymbol)} Delivery`}
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-zinc-500 hidden sm:inline">Order Total:</span>
              <span className="font-mono tabular-nums text-lg sm:text-xl font-semibold text-zinc-950">
                {formatCurrency(combinedTotalWithDelivery, settings.currencySymbol)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!isPrimaryAvailable}
            onClick={handleContinue}
            className="inline-flex items-center justify-center gap-2 px-6 sm:px-8 py-3 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap min-h-[46px] shrink-0"
          >
            <span>
              {isPrimaryAvailable ? 'Continue' : 'Unavailable at Branch'}
            </span>
            {isPrimaryAvailable && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}

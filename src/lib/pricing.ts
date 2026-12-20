import type {
  Branch,
  CartItem,
  CustomizationOption,
  Offer,
  OrderItemSnapshot,
  Pizza,
  SelectedCustomization,
  StorefrontSettings,
  VerifiedOrderQuote,
} from '../types/restaurant';
import { normalizeAreaKey } from './locationCoverage';

export function formatCurrency(amount: number, currencySymbol: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(safeAmount * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  const formattedNumber = rounded.toLocaleString('en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${currencySymbol}${formattedNumber}`;
}

export function getEffectiveBasePrice(pizza: Pick<Pizza, 'price' | 'discountPrice'>): {
  listPrice: number;
  effectivePrice: number;
  itemDiscount: number;
} {
  const listPrice = Math.max(0, Number(pizza.price) || 0);
  const promo = Number(pizza.discountPrice);
  if (Number.isFinite(promo) && promo > 0 && promo < listPrice) {
    return {
      listPrice,
      effectivePrice: promo,
      itemDiscount: Number((listPrice - promo).toFixed(2)),
    };
  }
  return {
    listPrice,
    effectivePrice: listPrice,
    itemDiscount: 0,
  };
}

export function isProductAvailableAtBranch(
  pizza: Pick<Pizza, 'id' | 'isAvailable'>,
  branch?: Pick<Branch, 'disabledProductIds'>,
): boolean {
  if (!pizza.isAvailable) return false;
  if (branch?.disabledProductIds?.includes(pizza.id)) return false;
  return true;
}

export function getDefaultCustomization(pizza: Pizza): SelectedCustomization {
  if (pizza.customizable === false) {
    return {
      selectedFlavors: [],
      size: undefined,
      crust: undefined,
      toppings: [],
      addons: [],
      drink: undefined,
    };
  }
  const enabledSizes = pizza.sizeOptions.filter((o) => o.enabled !== false);
  const enabledCrusts = pizza.crustOptions.filter((o) => o.enabled !== false);
  return {
    selectedFlavors:
      pizza.pizzaSlots > 0 && pizza.availableFlavors.length > 0
        ? Array.from({ length: pizza.pizzaSlots }, (_, idx) => {
            return pizza.availableFlavors[idx % pizza.availableFlavors.length];
          })
        : [],
    size: enabledSizes[0] ?? pizza.sizeOptions[0],
    crust: enabledCrusts[0] ?? pizza.crustOptions[0],
    toppings: [],
    addons: [],
    drink: pizza.drinkOptions[0],
  };
}

export function computeCustomizationExtra(customization: SelectedCustomization): number {
  const sizeExtra = customization.size?.extraPrice ?? 0;
  const crustExtra = customization.crust?.extraPrice ?? 0;
  const toppingsExtra = (customization.toppings ?? []).reduce(
    (sum, t) => sum + (Number(t.extraPrice) || 0),
    0,
  );
  const addonsExtra = (customization.addons ?? []).reduce(
    (sum, a) => sum + (Number(a.extraPrice) || 0),
    0,
  );
  return Number((sizeExtra + crustExtra + toppingsExtra + addonsExtra).toFixed(2));
}

export function formatCustomizationSummary(customization: SelectedCustomization): string {
  const parts: string[] = [];
  if (customization.selectedFlavors?.length) {
    parts.push(`Flavors: ${customization.selectedFlavors.join(', ')}`);
  }
  if (customization.size) {
    parts.push(customization.size.label);
  }
  if (customization.crust) {
    parts.push(customization.crust.label);
  }
  if (customization.toppings?.length) {
    parts.push(`Toppings: ${customization.toppings.map((t) => t.label).join(', ')}`);
  }
  if (customization.addons?.length) {
    parts.push(`Extras: ${customization.addons.map((a) => a.label).join(', ')}`);
  }
  if (customization.drink) {
    parts.push(`Drink: ${customization.drink}`);
  }
  return parts.join(' · ');
}

export function buildCartKey(pizzaId: string, customization: SelectedCustomization): string {
  const flavors = (customization.selectedFlavors ?? []).join('|');
  const sizeId = customization.size?.id ?? '';
  const crustId = customization.crust?.id ?? '';
  const toppingIds = [...(customization.toppings ?? [])]
    .map((t) => t.id)
    .sort()
    .join(',');
  const addonIds = [...(customization.addons ?? [])]
    .map((a) => a.id)
    .sort()
    .join(',');
  const drink = customization.drink ?? '';
  return `${pizzaId}::${flavors}::${sizeId}::${crustId}::${toppingIds}::${addonIds}::${drink}`;
}

export function computeCartItemUnitPrice(
  pizza: Pick<Pizza, 'price' | 'discountPrice'>,
  customization: SelectedCustomization,
): {
  listBasePrice: number;
  effectiveBasePrice: number;
  itemDiscount: number;
  extraCharges: number;
  unitPrice: number;
} {
  const { listPrice, effectivePrice, itemDiscount } = getEffectiveBasePrice(pizza);
  const extraCharges = computeCustomizationExtra(customization);
  return {
    listBasePrice: listPrice,
    effectiveBasePrice: effectivePrice,
    itemDiscount,
    extraCharges,
    unitPrice: Number((effectivePrice + extraCharges).toFixed(2)),
  };
}

export function resolveAreaDeliveryFee(params: {
  branch?: Branch;
  area?: string;
  settings: StorefrontSettings;
  fulfillmentMode: 'delivery' | 'pickup';
  discountedSubtotal: number;
  promoCode?: string;
}): number {
  if (params.fulfillmentMode === 'pickup') return 0;
  if (params.discountedSubtotal <= 0) return 0;
  const normalizedCode = params.promoCode?.trim().toUpperCase() ?? '';
  if (normalizedCode === 'FREEDELIVER') return 0;
  if (
    params.settings.freeDeliveryThreshold > 0 &&
    params.discountedSubtotal >= params.settings.freeDeliveryThreshold
  ) {
    return 0;
  }

  const areaKey = normalizeAreaKey(params.area ?? '');
  if (params.branch && areaKey) {
    if (Array.isArray(params.branch.deliveryZones) && params.branch.deliveryZones.length > 0) {
      const matchedZone = params.branch.deliveryZones.find(
        (z) =>
          z.enabled !== false &&
          normalizeAreaKey(z.name) === areaKey &&
          Number.isFinite(Number(z.deliveryFee)) &&
          Number(z.deliveryFee) >= 0,
      );
      if (matchedZone) {
        return Number(matchedZone.deliveryFee);
      }
    } else if (params.branch.areaDeliveryFees) {
      for (const [k, v] of Object.entries(params.branch.areaDeliveryFees)) {
        if (
          normalizeAreaKey(k) === areaKey &&
          Number.isFinite(Number(v)) &&
          Number(v) >= 0
        ) {
          return Number(v);
        }
      }
    }
  }
  return Math.max(0, Number(params.settings.deliveryFee) || 0);
}

function matchCatalogOption(
  catalogList: CustomizationOption[],
  requested?: CustomizationOption,
): CustomizationOption | undefined {
  const activeList = (catalogList ?? []).filter((opt) => opt.enabled !== false);
  if (activeList.length === 0) return undefined;
  if (!requested) return activeList[0];
  return (
    activeList.find((opt) => opt.id === requested.id) ??
    activeList.find(
      (opt) => opt.label.trim().toLowerCase() === requested.label.trim().toLowerCase(),
    ) ??
    activeList[0]
  );
}

function matchCatalogMultiOptions(
  catalogList: CustomizationOption[],
  requestedList: CustomizationOption[] = [],
): CustomizationOption[] {
  const activeList = (catalogList ?? []).filter((opt) => opt.enabled !== false);
  if (activeList.length === 0 || !requestedList.length) return [];
  const seen = new Set<string>();
  const resolved: CustomizationOption[] = [];
  for (const req of requestedList) {
    const match = activeList.find(
      (opt) =>
        opt.id === req.id ||
        opt.label.trim().toLowerCase() === req.label.trim().toLowerCase(),
    );
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      resolved.push({ id: match.id, label: match.label, extraPrice: match.extraPrice });
    }
  }
  return resolved;
}

/**
 * Authoritative pure pricing calculator used both on client preview and on Express server verification.
 * Ignores any client-supplied prices and resolves every price from the catalog & settings objects.
 */
export function calculateAuthoritativeQuote(params: {
  requestedItems: {
    pizzaId: string;
    quantity: number;
    customization?: Partial<SelectedCustomization>;
  }[];
  catalogPizzas: Pizza[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
  branchName?: string;
  area?: string;
  fulfillmentMode: 'delivery' | 'pickup';
  promoCode?: string;
}): VerifiedOrderQuote {
  const pizzaById = new Map(params.catalogPizzas.map((p) => [p.id, p]));
  const items: OrderItemSnapshot[] = [];

  let rawItemsTotal = 0;
  let itemDiscountTotal = 0;
  let subtotal = 0;

  for (const req of params.requestedItems.slice(0, 25)) {
    const catalogPizza = pizzaById.get(req.pizzaId);
    if (!catalogPizza) {
      throw new Error(`Unknown menu product: ${req.pizzaId}`);
    }
    if (!catalogPizza.isAvailable) {
      throw new Error(`${catalogPizza.name} is currently unavailable.`);
    }

    const quantity = Math.max(1, Math.min(99, Math.round(Number(req.quantity) || 1)));
    const rawCustom = req.customization ?? {};

    const allowCustomization = catalogPizza.customizable !== false;
    const resolvedSize = allowCustomization
      ? matchCatalogOption(catalogPizza.sizeOptions, rawCustom.size)
      : undefined;
    const resolvedCrust = allowCustomization
      ? matchCatalogOption(catalogPizza.crustOptions, rawCustom.crust)
      : undefined;
    const resolvedToppings = allowCustomization
      ? matchCatalogMultiOptions(catalogPizza.toppingOptions, rawCustom.toppings)
      : [];
    const resolvedAddons = allowCustomization
      ? matchCatalogMultiOptions(catalogPizza.addonOptions, rawCustom.addons)
      : [];

    const allowedFlavors =
      catalogPizza.availableFlavors.length > 0
        ? catalogPizza.availableFlavors
        : params.catalogPizzas
            .filter((p) => p.itemType === 'pizza' && p.isAvailable)
            .map((p) => p.name);

    const resolvedFlavors: string[] = [];
    if (allowCustomization && catalogPizza.pizzaSlots > 0 && allowedFlavors.length > 0) {
      for (let i = 0; i < catalogPizza.pizzaSlots; i++) {
        const candidate = rawCustom.selectedFlavors?.[i];
        const matchedFlavor =
          allowedFlavors.find(
            (f) => candidate && f.toLowerCase() === candidate.trim().toLowerCase(),
          ) ?? allowedFlavors[i % allowedFlavors.length];
        resolvedFlavors.push(matchedFlavor);
      }
    }

    const resolvedDrink =
      allowCustomization && catalogPizza.drinkOptions.length > 0
        ? catalogPizza.drinkOptions.find(
            (d) =>
              rawCustom.drink && d.toLowerCase() === rawCustom.drink.trim().toLowerCase(),
          ) ?? catalogPizza.drinkOptions[0]
        : undefined;

    const cleanCustomization: SelectedCustomization = {
      selectedFlavors: resolvedFlavors,
      size: resolvedSize,
      crust: resolvedCrust,
      toppings: resolvedToppings,
      addons: resolvedAddons,
      drink: resolvedDrink,
    };

    const { listBasePrice, effectiveBasePrice, itemDiscount, extraCharges, unitPrice } =
      computeCartItemUnitPrice(catalogPizza, cleanCustomization);

    const lineTotal = Number((unitPrice * quantity).toFixed(2));
    rawItemsTotal += Number(((listBasePrice + extraCharges) * quantity).toFixed(2));
    itemDiscountTotal += Number((itemDiscount * quantity).toFixed(2));
    subtotal += lineTotal;

    items.push({
      pizzaId: catalogPizza.id,
      name: catalogPizza.name,
      imageUrl: catalogPizza.imageUrl,
      basePrice: effectiveBasePrice,
      discountApplied: itemDiscount,
      extraCharges,
      unitPrice,
      quantity,
      lineTotal,
      customizationSummary: formatCustomizationSummary(cleanCustomization),
      customizations: cleanCustomization,
    });
  }

  rawItemsTotal = Number(rawItemsTotal.toFixed(2));
  itemDiscountTotal = Number(itemDiscountTotal.toFixed(2));
  subtotal = Number(subtotal.toFixed(2));

  const code = params.promoCode?.trim().toUpperCase() ?? '';
  const activeOffer = code
    ? params.offers.find((o) => o.isActive && o.promoCode.toUpperCase() === code)
    : undefined;

  let promoDiscount = 0;
  if (activeOffer) {
    const pct =
      typeof activeOffer.discountPercent === 'number' && activeOffer.discountPercent > 0
        ? activeOffer.discountPercent
        : activeOffer.promoCode.toUpperCase() === 'HOUSEDUO'
          ? 15
          : 0;
    if (pct > 0 && pct <= 80) {
      promoDiscount = Number(((subtotal * pct) / 100).toFixed(2));
    }
  }

  const discountedSubtotal = Math.max(0, Number((subtotal - promoDiscount).toFixed(2)));
  const matchedBranch = params.branches.find(
    (b) =>
      b.isActive !== false &&
      params.branchName &&
      b.name.trim().toLowerCase() === params.branchName.trim().toLowerCase(),
  );

  const deliveryFee = resolveAreaDeliveryFee({
    branch: matchedBranch,
    area: params.area,
    settings: params.settings,
    fulfillmentMode: params.fulfillmentMode,
    discountedSubtotal,
    promoCode: activeOffer?.promoCode,
  });

  const discountAmount = Number((itemDiscountTotal + promoDiscount).toFixed(2));
  const totalAmount = Number((discountedSubtotal + deliveryFee).toFixed(2));

  return {
    verified: true,
    items,
    rawItemsTotal,
    itemDiscountTotal,
    subtotal,
    promoDiscount,
    discountAmount,
    deliveryFee,
    totalAmount,
    promoApplied: activeOffer?.promoCode,
  };
}

export function buildCartPreviewTotals(params: {
  cart: CartItem[];
  branch?: Branch;
  area?: string;
  settings: StorefrontSettings;
  fulfillmentMode: 'delivery' | 'pickup';
  appliedOffer?: Offer | null;
}): {
  itemsSubtotal: number;
  itemDiscountTotal: number;
  promoDiscount: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
} {
  let itemsSubtotal = 0;
  let itemDiscountTotal = 0;
  for (const item of params.cart) {
    const pricing = computeCartItemUnitPrice(item.pizza, item.customization);
    itemsSubtotal += pricing.unitPrice * item.quantity;
    itemDiscountTotal += pricing.itemDiscount * item.quantity;
  }
  itemsSubtotal = Number(itemsSubtotal.toFixed(2));
  itemDiscountTotal = Number(itemDiscountTotal.toFixed(2));

  let promoDiscount = 0;
  if (params.appliedOffer) {
    const pct =
      typeof params.appliedOffer.discountPercent === 'number' &&
      params.appliedOffer.discountPercent > 0
        ? params.appliedOffer.discountPercent
        : params.appliedOffer.promoCode.toUpperCase() === 'HOUSEDUO'
          ? 15
          : 0;
    if (pct > 0 && pct <= 80) {
      promoDiscount = Number(((itemsSubtotal * pct) / 100).toFixed(2));
    }
  }

  const discountedSubtotal = Math.max(0, Number((itemsSubtotal - promoDiscount).toFixed(2)));
  const deliveryFee = resolveAreaDeliveryFee({
    branch: params.branch,
    area: params.area,
    settings: params.settings,
    fulfillmentMode: params.fulfillmentMode,
    discountedSubtotal,
    promoCode: params.appliedOffer?.promoCode,
  });

  return {
    itemsSubtotal,
    itemDiscountTotal,
    promoDiscount,
    discountAmount: Number((itemDiscountTotal + promoDiscount).toFixed(2)),
    deliveryFee,
    totalAmount: Number((discountedSubtotal + deliveryFee).toFixed(2)),
  };
}

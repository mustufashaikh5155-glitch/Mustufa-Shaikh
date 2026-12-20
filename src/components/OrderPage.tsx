import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Minus,
  Pencil,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import {
  checkDeliveryCoverage,
  getAreasForCity,
  getAvailableCities,
  getEnabledBranchDeliveryAreas,
  isValidLocationSelection,
  isValidPakistaniCity,
  normalizeAreaKey,
} from '../lib/locationCoverage';
import {
  buildCartPreviewTotals,
  computeCartItemUnitPrice,
  formatCurrency,
  formatCustomizationSummary,
  isProductAvailableAtBranch,
  resolveAreaDeliveryFee,
} from '../lib/pricing';
import {
  getOtpProvidersStatus,
  placeCustomerOrder,
  sendPhoneOtp,
  verifyOrderWithServer,
  verifyPhoneOtp,
} from '../lib/restaurantService';
import { clampString, FIELD_LIMITS } from '../lib/validation';
import type {
  Branch,
  CartItem,
  CustomerAccount,
  DeliveryCoverageResult,
  Offer,
  Order,
  OtpChannel,
  OtpProvidersStatus,
  PageRoute,
  SelectedLocation,
  StorefrontSettings,
  VerifiedOrderQuote,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

interface OrderPageProps {
  cart: CartItem[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
  selectedLocation: SelectedLocation | null;
  deliveryCoverage: DeliveryCoverageResult | null;
  currentCustomer: CustomerAccount | null;
  onOpenAuthModal: () => void;
  onUpdateQuantity: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onEditCartItem?: (item: CartItem) => void;
  onClearCart: () => void;
  onNavigate: (route: PageRoute) => void;
  onOpenLocationModal: () => void;
  onUpdateLocation?: (location: SelectedLocation) => void;
}

export function OrderPage({
  cart,
  branches,
  offers,
  settings,
  selectedLocation,
  deliveryCoverage,
  currentCustomer,
  onOpenAuthModal,
  onUpdateQuantity,
  onRemoveItem,
  onEditCartItem,
  onClearCart,
  onNavigate,
  onOpenLocationModal,
  onUpdateLocation,
}: OrderPageProps) {
  const [fulfillmentMode, setFulfillmentMode] = useState<'delivery' | 'pickup'>('delivery');
  const [customerName, setCustomerName] = useState(currentCustomer?.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(currentCustomer?.phone ?? '');

  const activeBranches = useMemo(
    () => branches.filter((b) => b.isActive !== false),
    [branches],
  );

  // City & Area / Town state initialized from header location (actual Pakistani cities only)
  const availableCities = useMemo(() => getAvailableCities(branches), [branches]);

  const initialCityChoice = useMemo(() => {
    if (!selectedLocation) return availableCities[0] ?? '';
    const match = availableCities.find(
      (c) =>
        c.toLowerCase() === selectedLocation.displayCity.trim().toLowerCase(),
    );
    return match ?? availableCities[0] ?? '';
  }, [selectedLocation, availableCities]);

  const [cityChoice, setCityChoice] = useState<string>(initialCityChoice);

  const areaOptions = useMemo(
    () => getAreasForCity(cityChoice, branches),
    [cityChoice, branches],
  );

  const [areaChoice, setAreaChoice] = useState<string>(() => {
    if (!selectedLocation) return '';
    const areas = getAreasForCity(initialCityChoice, branches);
    const targetKey = normalizeAreaKey(selectedLocation.displayArea);
    const matched = areas.find((a) => normalizeAreaKey(a) === targetKey);
    return matched ?? '';
  });

  const [nearbyLandmark, setNearbyLandmark] = useState('');
  const [deliveryInstructions, setDeliveryInstructions] = useState('');

  const effectiveCity = cityChoice.trim();
  const effectiveArea = areaChoice.trim();

  // Sync local checkout form if header location modal or DB branches update
  useEffect(() => {
    if (!selectedLocation) return;
    const matchedCity = availableCities.find(
      (c) =>
        c.toLowerCase() === selectedLocation.displayCity.trim().toLowerCase(),
    );
    if (!matchedCity) {
      setCityChoice(availableCities[0] ?? '');
      setAreaChoice('');
      return;
    }
    setCityChoice(matchedCity);

    const nextAreas = getAreasForCity(matchedCity, branches);
    const targetKey = normalizeAreaKey(selectedLocation.displayArea);
    const matchedArea = nextAreas.find((a) => normalizeAreaKey(a) === targetKey);
    setAreaChoice(matchedArea ?? '');
  }, [selectedLocation, availableCities, branches]);

  // Clear or canonicalize areaChoice if saved DB areas change (e.g. area disabled/deleted/renamed)
  useEffect(() => {
    if (!areaChoice) return;
    const key = normalizeAreaKey(areaChoice);
    const match = areaOptions.find((a) => normalizeAreaKey(a) === key);
    if (!match) {
      setAreaChoice('');
    } else if (match !== areaChoice) {
      setAreaChoice(match);
    }
  }, [areaOptions, areaChoice]);

  // Live automatic delivery coverage check on entered City + Area / Town
  const checkoutCoverage = useMemo(() => {
    if (!effectiveCity || !effectiveArea) {
      return checkDeliveryCoverage(effectiveCity, '', branches, selectedLocation?.coords);
    }
    return checkDeliveryCoverage(
      effectiveCity,
      effectiveArea,
      branches,
      selectedLocation?.coords,
    );
  }, [effectiveCity, effectiveArea, branches, selectedLocation?.coords]);

  const isDeliveryCovered = checkoutCoverage.isCovered;
  const isDeliveryBlocked = fulfillmentMode === 'delivery' && !isDeliveryCovered;

  const [branchName, setBranchName] = useState(
    deliveryCoverage?.matchingBranches[0]?.name ??
      deliveryCoverage?.cityBranches[0]?.name ??
      activeBranches[0]?.name ??
      '',
  );
  const lastAutoRouteRef = useRef('');

  useEffect(() => {
    const candidateList =
      fulfillmentMode === 'delivery'
        ? checkoutCoverage.matchingBranches
        : checkoutCoverage.cityBranches.length > 0
          ? checkoutCoverage.cityBranches
          : activeBranches;

    if (candidateList.length === 0) {
      if (branchName !== '') setBranchName('');
      return;
    }

    const routeKey = `${fulfillmentMode}:${normalizeAreaKey(effectiveCity)}:${normalizeAreaKey(effectiveArea)}`;
    const locationChanged = lastAutoRouteRef.current !== routeKey;
    const stillValid = candidateList.some((b) => b.name === branchName);

    if (locationChanged || !stillValid) {
      lastAutoRouteRef.current = routeKey;
      setBranchName(candidateList[0].name);
    }
  }, [
    fulfillmentMode,
    checkoutCoverage,
    activeBranches,
    branchName,
    effectiveCity,
    effectiveArea,
  ]);

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<Offer | null>(null);
  const [promoMessage, setPromoMessage] = useState('');
  const [serverQuote, setServerQuote] = useState<VerifiedOrderQuote | null>(null);
  const [verifyingQuote, setVerifyingQuote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  // Mobile OTP verification state
  const [otpProviders, setOtpProviders] = useState<OtpProvidersStatus | null>(null);
  const [otpChannel, setOtpChannel] = useState<OtpChannel>('sms');
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [otpMaskedTarget, setOtpMaskedTarget] = useState('');
  const [otpCodeInput, setOtpCodeInput] = useState('');
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState('');
  const [otpErrorMsg, setOtpErrorMsg] = useState('');
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [verifiedPhoneNumber, setVerifiedPhoneNumber] = useState('');
  const [verifiedChannel, setVerifiedChannel] = useState<OtpChannel>('sms');

  useEffect(() => {
    void getOtpProvidersStatus().then((status) => {
      setOtpProviders(status);
      if (!status.smsAvailable && status.whatsappAvailable) {
        setOtpChannel('whatsapp');
      }
    });
  }, []);

  useEffect(() => {
    if (currentCustomer?.name && !customerName.trim()) {
      setCustomerName(currentCustomer.name);
    }
  }, [currentCustomer, customerName]);

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldownSec]);

  const activeBranch = useMemo(() => {
    if (fulfillmentMode === 'delivery') {
      return (
        checkoutCoverage.matchingBranches.find((b) => b.name === branchName) ??
        checkoutCoverage.matchingBranches[0]
      );
    }
    return (
      activeBranches.find((b) => b.name === branchName) ??
      checkoutCoverage.cityBranches[0] ??
      activeBranches[0]
    );
  }, [fulfillmentMode, checkoutCoverage, activeBranches, branchName]);
  const hasActiveBranch = Boolean(activeBranch && activeBranch.isActive !== false);

  const isPhoneVerified = Boolean(phoneVerificationToken && verifiedPhoneNumber);

  const unavailableInBranch = useMemo(
    () =>
      activeBranch
        ? cart.filter((c) => !isProductAvailableAtBranch(c.pizza, activeBranch))
        : [],
    [cart, activeBranch],
  );
  const hasBranchUnavailableItems = unavailableInBranch.length > 0;

  const handleCitySelectChange = (nextCity: string) => {
    setCityChoice(nextCity);
    setErrorMessage('');
    const nextAreas = getAreasForCity(nextCity, branches);
    const cityCoverageBranches = activeBranches.filter(
      (b) => b.city.trim().toLowerCase() === nextCity.toLowerCase() && b.deliveryEnabled,
    );
    const firstBranchAreas = cityCoverageBranches[0]
      ? getEnabledBranchDeliveryAreas(cityCoverageBranches[0])
      : [];
    const firstValidArea = firstBranchAreas[0] ?? nextAreas[0] ?? '';
    setAreaChoice(firstValidArea);
    if (firstValidArea && onUpdateLocation && isValidLocationSelection(nextCity, firstValidArea, branches)) {
      onUpdateLocation({
        city: nextCity,
        area: firstValidArea,
        displayCity: nextCity,
        displayArea: firstValidArea,
        confirmedAtMs: Date.now(),
      });
    }
  };

  const handleAreaSelectChange = (nextArea: string) => {
    setAreaChoice(nextArea);
    setErrorMessage('');
    if (
      onUpdateLocation &&
      isValidLocationSelection(effectiveCity, nextArea, branches)
    ) {
      onUpdateLocation({
        city: effectiveCity,
        area: nextArea,
        displayCity: effectiveCity,
        displayArea: nextArea,
        confirmedAtMs: Date.now(),
      });
    }
  };

  const handlePhoneInputChange = (nextVal: string) => {
    setCustomerPhone(nextVal);
    if (phoneVerificationToken) {
      setPhoneVerificationToken('');
      setVerifiedPhoneNumber('');
      setOtpChallengeId('');
      setOtpCodeInput('');
      setOtpStatusMsg('');
    }
  };

  const handleSendPhoneOtp = async () => {
    setOtpErrorMsg('');
    setOtpStatusMsg('');
    if (customerPhone.trim().length < FIELD_LIMITS.phone.min) {
      setOtpErrorMsg('Enter a valid mobile number before requesting a verification OTP.');
      return;
    }
    setOtpSending(true);
    try {
      const challenge = await sendPhoneOtp({
        phone: customerPhone.trim(),
        channel: otpChannel,
      });
      setOtpChallengeId(challenge.challengeId);
      setOtpMaskedTarget(challenge.maskedTarget);
      setOtpCooldownSec(challenge.resendCooldownSeconds);
      setOtpCodeInput('');
      setOtpStatusMsg(
        `6-digit ${otpChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} verification code sent to ${challenge.maskedTarget}.`,
      );
    } catch (err) {
      setOtpErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    setOtpErrorMsg('');
    setOtpStatusMsg('');
    const cleanOtp = otpCodeInput.replace(/\s+/g, '');
    if (!otpChallengeId) {
      setOtpErrorMsg('Request an OTP code first.');
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      setOtpErrorMsg('Enter the 6-digit OTP sent to your mobile number.');
      return;
    }
    setOtpVerifying(true);
    try {
      const res = await verifyPhoneOtp({
        challengeId: otpChallengeId,
        phone: customerPhone.trim(),
        otp: cleanOtp,
      });
      setPhoneVerificationToken(res.phoneVerificationToken);
      setVerifiedPhoneNumber(res.phone);
      setVerifiedChannel(res.channel);
      setCustomerPhone(res.phone);
      setOtpChallengeId('');
      setOtpCodeInput('');
      setOtpStatusMsg(
        `Mobile number verified via ${res.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}.`,
      );
    } catch (err) {
      setOtpErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const localPreview = useMemo(
    () =>
      buildCartPreviewTotals({
        cart,
        branch: activeBranch,
        area: effectiveArea,
        settings,
        fulfillmentMode,
        appliedOffer: appliedPromo,
      }),
    [cart, activeBranch, effectiveArea, settings, fulfillmentMode, appliedPromo],
  );

  // Authoritative server price verification whenever cart, branch, city/area, or coupon changes
  useEffect(() => {
    if (cart.length === 0 || isDeliveryBlocked || !branchName) {
      setServerQuote(null);
      setVerifyingQuote(false);
      return;
    }
    let cancelled = false;
    setVerifyingQuote(true);
    void verifyOrderWithServer({
      cart,
      branchName,
      city: effectiveCity,
      area: effectiveArea,
      fulfillmentMode,
      promoCode: appliedPromo?.promoCode ?? '',
      customerCoords: selectedLocation?.coords,
    })
      .then((quote) => {
        if (!cancelled) setServerQuote(quote);
      })
      .catch(() => {
        if (!cancelled) setServerQuote(null);
      })
      .finally(() => {
        if (!cancelled) setVerifyingQuote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    cart,
    branchName,
    effectiveCity,
    effectiveArea,
    fulfillmentMode,
    appliedPromo,
    isDeliveryBlocked,
    selectedLocation?.coords,
  ]);

  const displaySubtotal = serverQuote?.subtotal ?? localPreview.itemsSubtotal;
  const displayDeliveryFee = serverQuote?.deliveryFee ?? localPreview.deliveryFee;
  const displayDiscount = serverQuote?.promoDiscount ?? localPreview.promoDiscount;
  const displayItemSavings = serverQuote?.itemDiscountTotal ?? localPreview.itemDiscountTotal;
  const displayTotal = serverQuote?.totalAmount ?? localPreview.totalAmount;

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
      setPromoMessage('Coupon code is invalid or expired.');
      return;
    }
    setAppliedPromo(found);
    setPromoMessage(`Coupon applied: ${found.discountText}`);
  };

  const handleRemovePromo = () => {
    setPromoInput('');
    setAppliedPromo(null);
    setPromoMessage('');
  };

  const isLocationInputValid = isValidLocationSelection(
    effectiveCity,
    effectiveArea,
    branches,
  );
  const pickupNoAreasAllowed =
    fulfillmentMode === 'pickup' &&
    areaOptions.length === 0 &&
    isValidPakistaniCity(effectiveCity, branches) &&
    checkoutCoverage.cityBranches.length > 0;
  const isCheckoutLocationReady = isLocationInputValid || pickupNoAreasAllowed;

  const buildWhatsAppMessage = () => {
    const locationText = isLocationInputValid
      ? `${effectiveArea}, ${effectiveCity}`
      : 'Not specified';
    const lines = [
      `Hello ${settings.brandName}, I would like to place an order:`,
      '',
      ...cart.map((item) => {
        const unitPricing = computeCartItemUnitPrice(item.pizza, item.customization);
        const summary = formatCustomizationSummary(item.customization);
        return `- ${item.quantity}x ${item.pizza.name}${
          summary ? ` [${summary}]` : ''
        } (${formatCurrency(unitPricing.unitPrice * item.quantity, settings.currencySymbol)})`;
      }),
      '',
      `Subtotal: ${formatCurrency(displaySubtotal, settings.currencySymbol)}`,
      displayDiscount > 0
        ? `Coupon Discount: -${formatCurrency(displayDiscount, settings.currencySymbol)}`
        : '',
      displayItemSavings > 0
        ? `Deal Savings Included: ${formatCurrency(displayItemSavings, settings.currencySymbol)}`
        : '',
      `${fulfillmentMode === 'pickup' ? 'Pickup' : 'Delivery Charges'}: ${
        fulfillmentMode === 'pickup'
          ? 'Branch Pickup (Free)'
          : displayDeliveryFee === 0
            ? 'Free'
            : formatCurrency(displayDeliveryFee, settings.currencySymbol)
      }`,
      `Total Amount: ${formatCurrency(displayTotal, settings.currencySymbol)}`,
      '',
      `Fulfillment: ${fulfillmentMode === 'pickup' ? 'Branch Pickup' : 'Home Delivery'}`,
      `Full Name: ${customerName || 'To be provided'}`,
      `Mobile Number: ${customerPhone || 'To be provided'}`,
      `City & Area / Town: ${locationText}`,
      nearbyLandmark.trim() ? `Nearby Landmark: ${nearbyLandmark.trim()}` : '',
      `Branch: ${branchName}`,
      deliveryInstructions.trim()
        ? `Delivery Instructions: ${deliveryInstructions.trim()}`
        : '',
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
      return 'Please enter a valid mobile number.';
    }
    if (!isCheckoutLocationReady) {
      return 'Please select an active city and delivery area from the dropdowns.';
    }
    if (!hasActiveBranch) {
      return 'No active restaurant branch is currently available to receive this order.';
    }
    if (fulfillmentMode === 'delivery' && !isDeliveryCovered) {
      return "Sorry! We currently don't deliver to your selected location. Please select a covered delivery area or switch to Branch Pickup.";
    }
    if (hasBranchUnavailableItems) {
      return `${unavailableInBranch.map((c) => c.pizza.name).join(', ')} ${
        unavailableInBranch.length === 1 ? 'is' : 'are'
      } currently unavailable at ${activeBranch?.name ?? 'the selected branch'}. Remove or switch branch to continue.`;
    }
    if (!isPhoneVerified) {
      return 'Please verify your mobile number via SMS OTP or WhatsApp OTP before confirming your order.';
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

    if (onUpdateLocation) {
      onUpdateLocation({
        city: effectiveCity,
        area: effectiveArea,
        displayCity: effectiveCity,
        displayArea: effectiveArea,
        confirmedAtMs: Date.now(),
      });
    }

    const landmarkText = nearbyLandmark.trim();
    const formattedLocationSummary =
      fulfillmentMode === 'pickup'
        ? `Branch Pickup — ${branchName} (${effectiveArea}, ${effectiveCity})`
        : landmarkText
          ? clampString(
              `Landmark: ${landmarkText} (${effectiveArea}, ${effectiveCity})`,
              FIELD_LIMITS.deliveryAddress.max,
            )
          : clampString(
              `${effectiveArea}, ${effectiveCity}`,
              FIELD_LIMITS.deliveryAddress.max,
            );

    setSubmitting(true);
    try {
      const verifiedQuote = await verifyOrderWithServer({
        cart,
        branchName,
        city: effectiveCity,
        area: effectiveArea,
        fulfillmentMode,
        promoCode: appliedPromo?.promoCode ?? '',
        customerPhone: verifiedPhoneNumber || customerPhone.trim(),
        phoneVerificationToken,
        requirePhoneVerification: true,
        customerCoords: selectedLocation?.coords,
      });

      const order = await placeCustomerOrder({
        customerAccount: currentCustomer,
        customerName: customerName.trim(),
        customerPhone: verifiedPhoneNumber || customerPhone.trim(),
        city: effectiveCity,
        area: effectiveArea,
        deliveryAddress: formattedLocationSummary,
        branchName,
        notes: deliveryInstructions.trim(),
        verifiedQuote,
        channel: 'web',
      });
      setConfirmedOrder(order);
      setPhoneVerificationToken('');
      setVerifiedPhoneNumber('');
      onClearCart();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not complete your order right now. Please verify your details and try again.';
      setErrorMessage(msg);
      if (msg.toLowerCase().includes('phone verification')) {
        setPhoneVerificationToken('');
        setVerifiedPhoneNumber('');
      }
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
                  Received &mdash; Preparing Order
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm text-zinc-600">
              <p>
                <span className="font-semibold text-zinc-950">City &amp; Area / Town:</span>{' '}
                {confirmedOrder.area}, {confirmedOrder.city}
              </p>
              <p>
                <span className="font-semibold text-zinc-950">Branch:</span>{' '}
                {confirmedOrder.branchName}
              </p>
              <p>
                <span className="font-semibold text-zinc-950">Delivery Location:</span>{' '}
                {confirmedOrder.deliveryAddress}
              </p>
              {confirmedOrder.notes && (
                <p>
                  <span className="font-semibold text-zinc-950">
                    Delivery Instructions:
                  </span>{' '}
                  {confirmedOrder.notes}
                </p>
              )}
              <p>
                <span className="font-semibold text-zinc-950">Verified Mobile:</span>{' '}
                <span className="tabular-nums">{confirmedOrder.customerPhone}</span>{' '}
                <span className="text-xs font-semibold text-red-700">
                  (Verified via{' '}
                  {confirmedOrder.phoneVerificationChannel === 'whatsapp'
                    ? 'WhatsApp OTP'
                    : 'SMS OTP'}
                  )
                </span>
              </p>
              {confirmedOrder.customerEmail && (
                <p>
                  <span className="font-semibold text-zinc-950">Customer Account:</span>{' '}
                  {confirmedOrder.customerEmail}
                </p>
              )}
            </div>

            <div className="border-t border-zinc-200 pt-5 space-y-3">
              <h2 className="text-xs uppercase tracking-[0.16em] text-zinc-500 font-semibold font-sans">
                Verified Order Summary
              </h2>
              {confirmedOrder.items.map((item, idx) => (
                <div
                  key={`${item.pizzaId}-${idx}`}
                  className="flex justify-between gap-4 text-sm text-zinc-800"
                >
                  <div>
                    <p className="font-medium">
                      {item.quantity}x {item.name}
                    </p>
                    {item.customizationSummary && (
                      <p className="text-xs text-zinc-500 mt-0.5">
                        {item.customizationSummary}
                      </p>
                    )}
                  </div>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatCurrency(item.lineTotal, settings.currencySymbol)}
                  </span>
                </div>
              ))}
              {confirmedOrder.discountAmount > 0 && (
                <div className="flex justify-between text-xs text-red-700 pt-2">
                  <span>Coupon Discount ({confirmedOrder.promoCode || 'Applied'})</span>
                  <span className="font-mono tabular-nums">
                    -{formatCurrency(confirmedOrder.discountAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-xs text-zinc-600">
                <span>Delivery Charges</span>
                <span className="font-mono tabular-nums">
                  {confirmedOrder.deliveryFee === 0
                    ? 'Free'
                    : formatCurrency(confirmedOrder.deliveryFee, settings.currencySymbol)}
                </span>
              </div>
              <div className="pt-3 border-t border-zinc-200 flex justify-between font-semibold text-zinc-950">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums">
                  {formatCurrency(confirmedOrder.totalAmount, settings.currencySymbol)}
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
                Order More Items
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

  const coveredAreasHint = getAreasForCity(effectiveCity, branches);

  return (
    <div className="bg-zinc-50 min-h-screen">
      <section className="bg-zinc-950 text-white py-14 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans mb-2">
            Direct Express Delivery
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white">
            Online Ordering &amp; Checkout
          </h1>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {!selectedLocation ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-red-700">
                <MapPin className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                Confirm Your Location First
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                Please select your city and area so we can verify delivery
                availability before you browse the menu or place an order.
              </p>
              <button
                type="button"
                onClick={onOpenLocationModal}
                className="inline-flex items-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
              >
                <MapPin className="w-4 h-4" aria-hidden="true" />
                <span>Select Delivery Location</span>
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="bg-white border border-zinc-200 rounded-xl p-12 text-center space-y-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-zinc-100 flex items-center justify-center">
                <ShoppingBag className="w-6 h-6 text-zinc-500" aria-hidden="true" />
              </div>
              <h2 className="font-display text-2xl font-semibold text-zinc-950">
                Your order bag is empty
              </h2>
              <p className="text-sm text-zinc-600 max-w-md mx-auto">
                Browse our deals, wood-fired pizzas, pastas, and sides to build your order.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('menu')}
                className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                Browse Full Menu
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (onEditCartItem && cart[0]) {
                      onEditCartItem(cart[0]);
                    } else {
                      onNavigate('menu');
                    }
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-zinc-300 hover:border-zinc-950 text-xs font-semibold text-zinc-900 rounded-lg transition-colors min-h-[38px]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Selected Products</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('menu')}
                  className="text-xs font-semibold text-red-700 hover:text-red-800 whitespace-nowrap"
                >
                  + Add More From Menu
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* LEFT COLUMN: Customer Delivery Information Form (First on Mobile, Left on Desktop) */}
              <div className="lg:col-span-7 space-y-6">
                {/* Passwordless Customer Account Strip */}
                <div className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-zinc-950 text-white flex items-center justify-center shrink-0">
                      <User className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      {currentCustomer ? (
                        <>
                          <p className="text-sm font-semibold text-zinc-950">
                            Signed in as {currentCustomer.name}
                          </p>
                          <p className="text-xs text-zinc-600">
                            {currentCustomer.email} &middot; Order will be saved to your
                            account
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-sm font-semibold text-zinc-950">
                            Sign in for faster checkout (No password required)
                          </p>
                          <p className="text-xs text-zinc-600">
                            Continue with Google or a one-time Email code, or check out as
                            guest.
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAuthModal}
                    className="px-4 py-2 border border-zinc-300 hover:border-zinc-950 text-xs font-semibold text-zinc-900 rounded-lg transition-colors whitespace-nowrap self-start sm:self-center min-h-[40px]"
                  >
                    {currentCustomer ? 'Account' : 'Sign In / Register'}
                  </button>
                </div>

                {/* Customer Delivery Information Form */}
                <form
                  id="checkout-form"
                  onSubmit={handleSubmitOrder}
                  className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6"
                >
                  <div className="space-y-4 border-b border-zinc-200 pb-6">
                    <div>
                      <p className="text-xs uppercase tracking-[0.18em] text-red-600 font-semibold">
                        Step 1 &middot; Delivery Details
                      </p>
                      <h2 className="font-display text-2xl font-semibold text-zinc-950 mt-0.5">
                        Customer Delivery Information
                      </h2>
                    </div>

                    <div
                      role="radiogroup"
                      aria-label="Order fulfillment method"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={fulfillmentMode === 'delivery'}
                        onClick={() => setFulfillmentMode('delivery')}
                        className={`flex items-center gap-3.5 w-full min-w-0 p-4 rounded-xl border text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 ${
                          fulfillmentMode === 'delivery'
                            ? 'border-red-600 bg-red-50/70 ring-1 ring-red-600 text-zinc-950'
                            : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 hover:bg-zinc-100/70 text-zinc-700'
                        }`}
                      >
                        <span
                          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            fulfillmentMode === 'delivery'
                              ? 'bg-red-600 text-white'
                              : 'bg-white border border-zinc-200 text-zinc-600'
                          }`}
                        >
                          <Truck className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-zinc-950 leading-snug">
                            Home Delivery
                          </span>
                          <span className="block text-xs text-zinc-500 leading-snug mt-0.5">
                            Delivered to your doorstep
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                            fulfillmentMode === 'delivery'
                              ? 'border-red-600 bg-red-600'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {fulfillmentMode === 'delivery' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={fulfillmentMode === 'pickup'}
                        onClick={() => setFulfillmentMode('pickup')}
                        className={`flex items-center gap-3.5 w-full min-w-0 p-4 rounded-xl border text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1 ${
                          fulfillmentMode === 'pickup'
                            ? 'border-red-600 bg-red-50/70 ring-1 ring-red-600 text-zinc-950'
                            : 'border-zinc-200 bg-zinc-50 hover:border-zinc-300 hover:bg-zinc-100/70 text-zinc-700'
                        }`}
                      >
                        <span
                          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            fulfillmentMode === 'pickup'
                              ? 'bg-red-600 text-white'
                              : 'bg-white border border-zinc-200 text-zinc-600'
                          }`}
                        >
                          <Store className="w-5 h-5" aria-hidden="true" />
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold text-zinc-950 leading-snug">
                            Branch Pickup
                          </span>
                          <span className="block text-xs text-zinc-500 leading-snug mt-0.5">
                            Collect at restaurant branch
                          </span>
                        </span>
                        <span
                          aria-hidden="true"
                          className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                            fulfillmentMode === 'pickup'
                              ? 'border-red-600 bg-red-600'
                              : 'border-zinc-300 bg-white'
                          }`}
                        >
                          {fulfillmentMode === 'pickup' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </button>
                    </div>
                  </div>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
                    >
                      {errorMessage}
                    </div>
                  )}

                  {/* 1. Full Name (Required) & 2. Mobile Number (Required) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="customer-name"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Full Name <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="customer-name"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.customerName.max}
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="customer-phone"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                      >
                        Mobile Number <span className="text-red-600">*</span>
                      </label>
                      <input
                        id="customer-phone"
                        type="tel"
                        required
                        maxLength={FIELD_LIMITS.phone.max}
                        value={customerPhone}
                        onChange={(e) => handlePhoneInputChange(e.target.value)}
                        placeholder="+92 300 5550199"
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                    </div>
                  </div>

                  {/* Mobile Number SMS / WhatsApp OTP Verification Panel */}
                  <div
                    className={`p-5 rounded-xl border space-y-4 ${
                      isPhoneVerified
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-zinc-50 border-zinc-200 text-zinc-950'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        {isPhoneVerified ? (
                          <ShieldCheck
                            className="w-5 h-5 text-red-500 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                        ) : (
                          <Phone
                            className="w-5 h-5 text-red-600 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <div>
                          <p className="text-sm font-semibold">
                            {isPhoneVerified
                              ? `Mobile Verified (${verifiedPhoneNumber})`
                              : 'Verify Mobile Number Before Confirming Order'}
                          </p>
                          <p
                            className={`text-xs mt-0.5 ${
                              isPhoneVerified ? 'text-zinc-300' : 'text-zinc-600'
                            }`}
                          >
                            {isPhoneVerified
                              ? `Verified via ${
                                  verifiedChannel === 'whatsapp'
                                    ? 'WhatsApp OTP'
                                    : 'SMS OTP'
                                }. Ready to confirm.`
                              : 'Select SMS OTP or WhatsApp OTP to verify your mobile number.'}
                          </p>
                        </div>
                      </div>

                      {isPhoneVerified && (
                        <button
                          type="button"
                          onClick={() => handlePhoneInputChange(customerPhone)}
                          className="text-xs font-semibold text-red-400 hover:text-red-300 underline whitespace-nowrap self-start sm:self-center"
                        >
                          Change Number
                        </button>
                      )}
                    </div>

                    {!isPhoneVerified && (
                      <div className="space-y-4 pt-1">
                        <div className="flex flex-wrap items-center gap-3">
                          <div
                            role="radiogroup"
                            aria-label="OTP verification channel"
                            className="inline-grid grid-cols-2 p-1 bg-white border border-zinc-200 rounded-lg"
                          >
                            <button
                              type="button"
                              role="radio"
                              aria-checked={otpChannel === 'sms'}
                              onClick={() => setOtpChannel('sms')}
                              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                                otpChannel === 'sms'
                                  ? 'bg-zinc-950 text-white'
                                  : 'text-zinc-700 hover:text-zinc-950'
                              }`}
                            >
                              SMS OTP
                            </button>
                            <button
                              type="button"
                              role="radio"
                              aria-checked={otpChannel === 'whatsapp'}
                              onClick={() => setOtpChannel('whatsapp')}
                              className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
                                otpChannel === 'whatsapp'
                                  ? 'bg-red-600 text-white'
                                  : 'text-zinc-700 hover:text-zinc-950'
                              }`}
                            >
                              WhatsApp OTP
                            </button>
                          </div>

                          <button
                            type="button"
                            disabled={otpSending || otpCooldownSec > 0}
                            onClick={() => void handleSendPhoneOtp()}
                            className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-lg transition-colors min-h-[40px]"
                          >
                            {otpSending
                              ? 'Sending...'
                              : otpCooldownSec > 0
                                ? `Resend in ${otpCooldownSec}s`
                                : otpChallengeId
                                  ? 'Resend OTP'
                                  : `Send ${otpChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} OTP`}
                          </button>
                        </div>

                        {otpProviders &&
                          ((otpChannel === 'sms' && !otpProviders.smsAvailable) ||
                            (otpChannel === 'whatsapp' &&
                              !otpProviders.whatsappAvailable)) && (
                            <p className="text-xs text-zinc-600 bg-white border border-zinc-200 rounded-lg p-3 leading-relaxed">
                              {otpChannel === 'sms'
                                ? 'Live SMS OTP requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER configured on the server.'
                                : 'Live WhatsApp OTP requires WHATSAPP_CLOUD_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID (or TWILIO_WHATSAPP_FROM) configured on the server.'}
                            </p>
                          )}

                        {otpStatusMsg && (
                          <p className="text-xs font-medium text-zinc-800 bg-white border border-zinc-200 rounded-lg px-3 py-2">
                            {otpStatusMsg}
                          </p>
                        )}

                        {otpErrorMsg && (
                          <p
                            role="alert"
                            className="text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                          >
                            {otpErrorMsg}
                          </p>
                        )}

                        {otpChallengeId && (
                          <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              value={otpCodeInput}
                              onChange={(e) =>
                                setOtpCodeInput(
                                  e.target.value.replace(/\D/g, '').slice(0, 6),
                                )
                              }
                              aria-label="Enter 6-digit verification OTP"
                              placeholder={`Enter 6-digit code sent to ${otpMaskedTarget}`}
                              className="flex-1 px-4 py-2.5 text-sm font-mono tracking-[0.25em] bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                            />
                            <button
                              type="button"
                              disabled={otpVerifying || otpCodeInput.length !== 6}
                              onClick={() => void handleVerifyPhoneOtp()}
                              className="px-5 py-2.5 bg-zinc-950 hover:bg-red-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-lg transition-colors min-h-[42px] whitespace-nowrap"
                            >
                              {otpVerifying ? 'Verifying...' : 'Verify OTP'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3. City (Required) & 4. Area / Town (Required) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2.5">
                      <label
                        htmlFor="checkout-city"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600"
                      >
                        City <span className="text-red-600">*</span>
                      </label>
                      <select
                        id="checkout-city"
                        required
                        disabled={availableCities.length === 0}
                        value={cityChoice}
                        onChange={(e) => handleCitySelectChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white disabled:bg-zinc-100 disabled:text-zinc-500 focus:outline-none focus:border-zinc-950"
                      >
                        <option value="" disabled>
                          {availableCities.length === 0
                            ? 'No delivery cities currently available'
                            : 'Select city'}
                        </option>
                        {availableCities.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2.5">
                      <label
                        htmlFor="checkout-area"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600"
                      >
                        Area / Town <span className="text-red-600">*</span>
                      </label>
                      <select
                        id="checkout-area"
                        required={fulfillmentMode === 'delivery' || areaOptions.length > 0}
                        disabled={areaOptions.length === 0}
                        value={areaChoice}
                        onChange={(e) => handleAreaSelectChange(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white disabled:bg-zinc-100 disabled:text-zinc-500 focus:outline-none focus:border-zinc-950"
                      >
                        <option value="" disabled>
                          {!effectiveCity
                            ? 'Select a city first'
                            : areaOptions.length === 0
                              ? `No areas configured in ${effectiveCity}`
                              : 'Select area / town'}
                        </option>
                        {areaOptions.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Automatic Branch Coverage & Delivery Rate Feedback */}
                  <div
                    role="status"
                    className={`rounded-xl border p-4 sm:p-5 space-y-3 ${
                      fulfillmentMode === 'pickup'
                        ? 'bg-zinc-50 border-zinc-200 text-zinc-950'
                        : isDeliveryCovered
                          ? 'bg-zinc-50 border-zinc-200 text-zinc-950'
                          : 'bg-red-50 border-red-200 text-red-950'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {fulfillmentMode === 'pickup' || isDeliveryCovered ? (
                        <CheckCircle2
                          className="w-5 h-5 text-red-600 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertTriangle
                          className="w-5 h-5 text-red-700 mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <div className="space-y-1 flex-1">
                        {fulfillmentMode === 'pickup' ? (
                          <>
                            <p className="text-sm font-semibold">
                              Branch Pickup Selected (No Delivery Charge)
                            </p>
                            <p className="text-xs text-zinc-600">
                              Your order will be prepared fresh for pickup at{' '}
                              <strong className="text-zinc-950">{branchName}</strong>.
                            </p>
                          </>
                        ) : !effectiveCity || !effectiveArea ? (
                          <>
                            <p className="text-sm font-semibold">
                              Enter City &amp; Area / Town to Check Delivery Coverage
                            </p>
                            <p className="text-xs text-red-800">
                              Delivery availability and branch fee are verified automatically once
                              you specify your city and area.
                            </p>
                          </>
                        ) : isDeliveryCovered ? (
                          <>
                            <p className="text-sm font-semibold">
                              Delivery Available in {effectiveArea}, {effectiveCity}
                            </p>
                            <p className="text-xs text-zinc-600">
                              Assigned Branch:{' '}
                              <strong className="text-zinc-950">{branchName}</strong> &middot;{' '}
                              Delivery Charge:{' '}
                              <strong className="text-zinc-950 font-mono tabular-nums">
                                {displayDeliveryFee === 0
                                  ? 'Free'
                                  : formatCurrency(displayDeliveryFee, settings.currencySymbol)}
                              </strong>{' '}
                              &middot; Est.{' '}
                              <span className="font-mono tabular-nums">
                                {activeBranch?.estimatedDeliveryMins ?? checkoutCoverage.estimatedMinutes} min
                              </span>
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-semibold text-red-900">
                              Sorry! We currently don&apos;t deliver to your selected location.
                            </p>
                            <p className="text-xs text-red-800 leading-relaxed">
                              None of our active branches cover{' '}
                              <strong>
                                {effectiveArea}, {effectiveCity}
                              </strong>
                              . Please choose a covered delivery area or switch to Branch Pickup.
                            </p>
                            {coveredAreasHint.length > 0 && (
                              <p className="text-xs text-red-900 pt-1">
                                Covered areas in {effectiveCity}:{' '}
                                <span className="font-semibold">
                                  {coveredAreasHint.join(', ')}
                                </span>
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {(fulfillmentMode === 'pickup' || isDeliveryCovered) && (
                      <div>
                        <label
                          htmlFor="branch-select"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                        >
                          {fulfillmentMode === 'delivery'
                            ? 'Delivering Kitchen Branch'
                            : 'Pickup Kitchen Branch'}
                        </label>
                        <select
                          id="branch-select"
                          value={branchName}
                          onChange={(e) => setBranchName(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                        >
                          {(fulfillmentMode === 'delivery'
                            ? checkoutCoverage.matchingBranches
                            : checkoutCoverage.cityBranches.length > 0
                              ? checkoutCoverage.cityBranches
                              : activeBranches
                          ).map((branch) => {
                            const branchFee = resolveAreaDeliveryFee({
                              branch,
                              area: effectiveArea,
                              settings,
                              fulfillmentMode,
                              discountedSubtotal: Math.max(1, displaySubtotal - displayDiscount),
                              promoCode: appliedPromo?.promoCode,
                            });
                            return (
                              <option key={branch.id} value={branch.name}>
                                {branch.name}
                                {fulfillmentMode === 'delivery'
                                  ? ` (${
                                      branchFee === 0
                                        ? 'Free Delivery'
                                        : `Delivery: ${formatCurrency(branchFee, settings.currencySymbol)}`
                                    })`
                                  : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* 5. Nearby Landmark (Optional) */}
                  <div>
                    <label
                      htmlFor="checkout-landmark"
                      className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                    >
                      Nearby Landmark <span className="text-zinc-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="checkout-landmark"
                      type="text"
                      maxLength={120}
                      value={nearbyLandmark}
                      onChange={(e) => setNearbyLandmark(e.target.value)}
                      placeholder="e.g. Near Boulevard Mall, Main Park Gate, or Clock Tower"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                  </div>

                  {/* 6. Additional Delivery Instructions (Optional) */}
                  <div>
                    <label
                      htmlFor="checkout-instructions"
                      className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5"
                    >
                      Additional Delivery Instructions{' '}
                      <span className="text-zinc-400 font-normal">(Optional)</span>
                    </label>
                    <textarea
                      id="checkout-instructions"
                      rows={3}
                      maxLength={FIELD_LIMITS.notes.max}
                      value={deliveryInstructions}
                      onChange={(e) => setDeliveryInstructions(e.target.value)}
                      placeholder="e.g. Call on arrival, leave at reception, extra chili flakes & garlic dip"
                      className="w-full px-3.5 py-2.5 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950 resize-none"
                    />
                  </div>
                </form>
              </div>

              {/* RIGHT COLUMN: Order Summary (Below Form on Mobile, Sticky Right on Desktop) */}
              <aside className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-4">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-950">
                      Order Summary
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('menu')}
                      className="text-xs font-semibold text-red-700 hover:text-red-800 mt-0.5"
                    >
                      + Add More Items
                    </button>
                  </div>
                  {serverQuote?.verified && !verifyingQuote && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      Price Verified
                    </span>
                  )}
                </div>

                {/* Selected Products & Product Quantities */}
                <ul className="divide-y divide-zinc-200 max-h-[380px] overflow-y-auto pr-1">
                  {cart.map((item) => {
                    const unitPricing = computeCartItemUnitPrice(
                      item.pizza,
                      item.customization,
                    );
                    const customText = formatCustomizationSummary(item.customization);
                    const unavailableAtSelectedBranch =
                      activeBranch && !isProductAvailableAtBranch(item.pizza, activeBranch);
                    return (
                      <li key={item.cartKey} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex items-start gap-3">
                          <div className="w-14 h-12 rounded-lg overflow-hidden bg-zinc-950 shrink-0">
                            <SafeImage
                              src={item.pizza.imageUrl}
                              alt={item.pizza.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-zinc-950 leading-snug">
                                {item.pizza.name}
                              </h3>
                              <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 shrink-0">
                                {formatCurrency(
                                  unitPricing.unitPrice * item.quantity,
                                  settings.currencySymbol,
                                )}
                              </span>
                            </div>
                            <p className="text-[11px] text-zinc-500 mt-0.5">
                              {item.customization.size
                                ? `Size: ${item.customization.size.label}`
                                : item.pizza.categoryName}{' '}
                              &middot;{' '}
                              <span className="font-mono tabular-nums">
                                {formatCurrency(unitPricing.unitPrice, settings.currencySymbol)} each
                              </span>
                            </p>
                            {customText && (
                              <p className="text-[11px] text-zinc-500 leading-snug mt-0.5 line-clamp-2">
                                {customText}
                              </p>
                            )}
                            {unavailableAtSelectedBranch && (
                              <p className="text-[11px] font-semibold text-red-700 mt-1">
                                Unavailable at {activeBranch?.name}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between pl-[68px]">
                          <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartKey, -1)}
                              aria-label={`Decrease quantity of ${item.pizza.name}`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span
                              aria-label={`Quantity of ${item.pizza.name}`}
                              className="w-7 text-center font-mono tabular-nums text-xs font-semibold"
                            >
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.cartKey, 1)}
                              aria-label={`Increase quantity of ${item.pizza.name}`}
                              className="w-8 h-8 flex items-center justify-center text-zinc-600 hover:text-zinc-950"
                            >
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="flex items-center gap-3">
                            {onEditCartItem && (
                              <button
                                type="button"
                                onClick={() => onEditCartItem(item)}
                                aria-label={`Edit ${item.pizza.name}`}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-700 hover:text-zinc-950 transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onRemoveItem(item.cartKey)}
                              aria-label={`Remove ${item.pizza.name}`}
                              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-red-700 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {/* Live Delivery Snapshot */}
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 text-xs space-y-1.5 text-zinc-700">
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Customer:</span>
                    <span className="font-semibold text-zinc-950 text-right">
                      {customerName.trim() || 'Enter name'} &middot;{' '}
                      <span className="tabular-nums">
                        {customerPhone.trim() || 'Mobile'}
                      </span>
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">City &amp; Area:</span>
                    <span className="font-semibold text-zinc-950 text-right">
                      {effectiveArea || 'Area'}, {effectiveCity || 'City'}
                    </span>
                  </div>
                  {nearbyLandmark.trim() && (
                    <div className="flex justify-between gap-2">
                      <span className="text-zinc-500">Landmark:</span>
                      <span className="font-medium text-zinc-950 text-right truncate max-w-[210px]">
                        {nearbyLandmark.trim()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">Branch:</span>
                    <span className="font-medium text-zinc-950 text-right">
                      {isDeliveryBlocked
                        ? 'No covering branch'
                        : branchName || 'No active branch'}
                    </span>
                  </div>
                </div>

                {/* Apply Coupon Option */}
                <div className="space-y-2">
                  <label
                    htmlFor="promo-code"
                    className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-600"
                  >
                    <Tag className="w-3.5 h-3.5 text-red-600" aria-hidden="true" />
                    <span>Apply Coupon</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="promo-code"
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="Enter coupon code (e.g. HOUSEDUO)"
                      className="flex-1 px-3.5 py-2 text-sm border border-zinc-300 rounded-lg uppercase font-mono focus:outline-none focus:border-zinc-950"
                    />
                    {appliedPromo ? (
                      <button
                        type="button"
                        onClick={handleRemovePromo}
                        className="px-4 py-2 border border-zinc-300 hover:border-zinc-950 text-zinc-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="px-4 py-2 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                      >
                        Apply
                      </button>
                    )}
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

                {/* Subtotal, Delivery Charges, Total Amount */}
                <div className="border-t border-zinc-200 pt-4 space-y-2.5 text-sm">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(displaySubtotal, settings.currencySymbol)}
                    </span>
                  </div>
                  {displayDiscount > 0 && (
                    <div className="flex justify-between text-red-700">
                      <span>Coupon Discount</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(displayDiscount, settings.currencySymbol)}
                      </span>
                    </div>
                  )}
                  {displayItemSavings > 0 && (
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>Deal Savings (included in prices)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(displayItemSavings, settings.currencySymbol)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-600">
                    <span>
                      {fulfillmentMode === 'pickup'
                        ? 'Delivery Charges (Pickup)'
                        : effectiveArea
                          ? `Delivery Charges (${effectiveArea})`
                          : 'Delivery Charges'}
                    </span>
                    <span className="font-mono tabular-nums">
                      {isDeliveryBlocked
                        ? 'Unavailable'
                        : fulfillmentMode === 'pickup' || displayDeliveryFee === 0
                          ? 'Free'
                          : formatCurrency(displayDeliveryFee, settings.currencySymbol)}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg font-semibold text-zinc-950 pt-3 border-t border-zinc-200">
                    <span>Total Amount</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(displayTotal, settings.currencySymbol)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 pt-2">
                  {!hasActiveBranch ? (
                    <p className="text-xs text-red-800 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      No active branch is currently available to accept online orders.
                    </p>
                  ) : hasBranchUnavailableItems ? (
                    <p className="text-xs text-red-800 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      {unavailableInBranch.map((c) => c.pizza.name).join(', ')} cannot be ordered from {activeBranch?.name}. Remove unavailable item(s) to continue.
                    </p>
                  ) : isDeliveryBlocked ? (
                    <p className="text-xs text-red-800 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      Sorry! We currently don&apos;t deliver to your selected location.
                    </p>
                  ) : !isPhoneVerified ? (
                    <p className="text-xs text-red-700 font-medium bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                      Verify your mobile number via SMS OTP or WhatsApp OTP to confirm your
                      order.
                    </p>
                  ) : null}

                  <button
                    type="submit"
                    form="checkout-form"
                    disabled={
                      submitting ||
                      verifyingQuote ||
                      !hasActiveBranch ||
                      hasBranchUnavailableItems ||
                      isDeliveryBlocked ||
                      !isCheckoutLocationReady ||
                      !isPhoneVerified
                    }
                    className="w-full py-3.5 px-5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-300 disabled:text-zinc-500 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                  >
                    {submitting
                      ? 'Verifying & Placing Order...'
                      : !hasActiveBranch
                        ? 'No Active Branch Available'
                        : hasBranchUnavailableItems
                          ? 'Remove Unavailable Branch Items'
                          : isDeliveryBlocked
                            ? 'Delivery Unavailable in This Area'
                            : !isPhoneVerified
                              ? 'Verify Mobile Number to Order'
                              : fulfillmentMode === 'pickup'
                                ? 'Place Pickup Order'
                                : 'Place Order'}
                  </button>

                  {isPhoneVerified &&
                  !hasBranchUnavailableItems &&
                  !isDeliveryBlocked &&
                  isCheckoutLocationReady ? (
                    <a
                      href={buildWhatsAppMessage()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 border border-zinc-950 text-zinc-950 hover:bg-zinc-950 hover:text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Order via WhatsApp</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-5 border border-zinc-200 text-zinc-400 text-sm font-semibold rounded-lg cursor-not-allowed min-h-[44px]"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {isDeliveryBlocked
                          ? 'Delivery Unavailable for WhatsApp'
                          : hasBranchUnavailableItems
                            ? 'Item Unavailable at Branch'
                            : 'Verify Mobile for WhatsApp Order'}
                      </span>
                    </button>
                  )}
                </div>

                <p className="text-xs text-zinc-500 leading-relaxed">
                  All product prices, area delivery charges, branch coverage, and mobile OTP
                  verifications are checked on our server before kitchen confirmation.
                </p>
              </aside>
            </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

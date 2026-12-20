import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  ImageIcon,
  Link2,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_ADDONS,
  DEFAULT_CRUSTS,
  DEFAULT_DEAL_SIZES,
  DEFAULT_DRINKS,
  DEFAULT_HERO_SLIDES,
  DEFAULT_PIZZA_FLAVORS,
  DEFAULT_PIZZA_SIZES,
  DEFAULT_TOPPINGS,
  STUDIO_IMAGE_LIBRARY,
} from '../data/seedCatalog';
import { auth, logOut, signInWithGoogle } from '../lib/firebase';
import {
  CITY_OPTIONS,
  formatBranchHoursSummary,
  isDisallowedLocationLabel,
  normalizeAreaDisplay,
  normalizeAreaKey,
  OPERATING_DAYS_OPTIONS,
  PRESET_CITY_AREAS,
  resolveBranchZones,
} from '../lib/locationCoverage';
import { formatCurrency } from '../lib/pricing';
import {
  adminDeleteBanner,
  adminDeleteBranch,
  adminDeleteCategory,
  adminDeleteOffer,
  adminDeletePizza,
  adminFetchContactMessages,
  adminFetchOrders,
  adminSaveBanner,
  adminSaveBranch,
  adminSaveBranchDisabledProducts,
  adminSaveCategory,
  adminSaveOffer,
  adminSavePizza,
  adminSaveSettings,
  adminSwapCategoryOrder,
  adminToggleBannerEnabled,
  adminToggleBranchActive,
  adminUpdateMessageStatus,
  adminUpdateOrderStatus,
  checkIsAdmin,
  initializeStorefrontDatabase,
  uploadAdminImage,
} from '../lib/restaurantService';
import {
  generateDocId,
  isSafeUrl,
  RECOMMENDED_BANNER_LABEL,
  slugify,
  validateBannerImageFile,
} from '../lib/validation';
import type {
  BannerDestinationType,
  Branch,
  Category,
  ContactMessage,
  CustomizationOption,
  DeliveryZone,
  HeroSlide,
  MenuItemType,
  Offer,
  Order,
  OrderStatus,
  Pizza,
  PromotionalBanner,
  StorefrontSettings,
} from '../types/restaurant';
import { SafeImage } from './SafeImage';

type AdminTab =
  | 'orders'
  | 'pizzas'
  | 'categories'
  | 'branches'
  | 'offers'
  | 'settings';

interface AdminPageProps {
  categories: Category[];
  banners?: PromotionalBanner[];
  pizzas: Pizza[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
  isLiveSeeded: boolean;
  onRefreshStorefront: () => Promise<void>;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export function OptionListEditor({
  title,
  options,
  currencySymbol,
  onChange,
  defaultLabelPrefix = 'New Option',
  maxItems = 20,
}: {
  title: string;
  options: CustomizationOption[];
  currencySymbol: string;
  onChange: Dispatch<SetStateAction<CustomizationOption[]>>;
  defaultLabelPrefix?: string;
  maxItems?: number;
}) {
  const [labelInput, setLabelInput] = useState('');
  const [priceInput, setPriceInput] = useState('0');
  const [limitNotice, setLimitNotice] = useState('');
  const seqRef = useRef(0);
  const pendingFocusIdRef = useRef<string | null>(null);
  const rowLabelRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    const focusId = pendingFocusIdRef.current;
    if (!focusId) return;
    const input = rowLabelRefs.current[focusId];
    if (input) {
      pendingFocusIdRef.current = null;
      input.focus();
      input.select();
    }
  }, [options]);

  const handleAdd = () => {
    if (options.length >= maxItems) {
      setLimitNotice(`Maximum ${maxItems} options allowed in ${title}.`);
      return;
    }
    setLimitNotice('');
    const typedLabel = labelInput.trim();
    const extraPrice = Math.max(0, Number(priceInput) || 0);
    const newId = `${generateDocId('opt')}-${++seqRef.current}`;

    if (!typedLabel) {
      pendingFocusIdRef.current = newId;
    }

    onChange((prev) => {
      if (prev.length >= maxItems) return prev;
      const resolvedLabel = typedLabel || `${defaultLabelPrefix} ${prev.length + 1}`;
      return [
        ...prev,
        { id: newId, label: resolvedLabel, extraPrice, enabled: true },
      ];
    });
    setLabelInput('');
    setPriceInput('0');
  };

  return (
    <div className="min-w-0 w-full p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700 truncate">
          {title} ({options.length})
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_88px_auto] gap-2 items-center">
        <input
          type="text"
          value={labelInput}
          onChange={(e) => {
            setLabelInput(e.target.value);
            if (limitNotice) setLimitNotice('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleAdd();
            }
          }}
          aria-label={`${title} new option name`}
          placeholder="Option label (e.g. Stuffed Crust)"
          className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
        />
        <input
          type="number"
          min="0"
          step="1"
          value={priceInput}
          onChange={(e) => setPriceInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              handleAdd();
            }
          }}
          aria-label={`${title} new option price`}
          placeholder={`Extra ${currencySymbol}`}
          className="w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
        />
        <button
          type="button"
          onClick={handleAdd}
          aria-label={`Add option to ${title}`}
          className="w-full sm:w-auto shrink-0 px-4 py-2 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
        >
          + Add
        </button>
      </div>

      {limitNotice && (
        <p role="alert" className="text-[11px] font-medium text-red-700">
          {limitNotice}
        </p>
      )}

      {options.length > 0 && (
        <div className="space-y-1.5">
          {options.map((opt, idx) => {
            const isEnabled = opt.enabled !== false;
            return (
              <div
                key={opt.id}
                className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 min-w-0 w-full px-3 py-2 rounded-lg border text-xs ${
                  isEnabled
                    ? 'bg-white border-zinc-200'
                    : 'bg-zinc-100 border-zinc-200 opacity-75'
                }`}
              >
                <input
                  ref={(el) => {
                    if (el) {
                      rowLabelRefs.current[opt.id] = el;
                    } else {
                      delete rowLabelRefs.current[opt.id];
                    }
                  }}
                  type="text"
                  value={opt.label}
                  aria-label={`${title} option ${idx + 1} name`}
                  onChange={(e) => {
                    const value = e.target.value;
                    onChange((prev) =>
                      prev.map((item, i) =>
                        (opt.id ? item.id === opt.id : i === idx)
                          ? { ...item, label: value }
                          : item,
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className="flex-1 min-w-0 w-full sm:w-auto text-zinc-900 font-medium bg-transparent focus:outline-none"
                />
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={opt.extraPrice}
                  aria-label={`${title} option ${idx + 1} price`}
                  onChange={(e) => {
                    const parsed = Math.max(0, Number(e.target.value) || 0);
                    onChange((prev) =>
                      prev.map((item, i) =>
                        (opt.id ? item.id === opt.id : i === idx)
                          ? { ...item, extraPrice: parsed }
                          : item,
                      ),
                    );
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className="w-20 shrink-0 text-right font-mono tabular-nums text-zinc-700 bg-white border border-zinc-200 rounded px-2 py-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    onChange((prev) =>
                      prev.map((item, i) =>
                        (opt.id ? item.id === opt.id : i === idx)
                          ? { ...item, enabled: item.enabled === false }
                          : item,
                      ),
                    );
                  }}
                  className={`shrink-0 px-2 py-1 rounded text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                    isEnabled
                      ? 'border-zinc-300 text-zinc-700 hover:border-zinc-950'
                      : 'border-red-300 bg-red-50 text-red-700'
                  }`}
                >
                  {isEnabled ? 'Enabled' : 'Disabled'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLimitNotice('');
                    onChange((prev) =>
                      prev.filter((item, i) => (opt.id ? item.id !== opt.id : i !== idx)),
                    );
                  }}
                  aria-label={`Remove ${opt.label}`}
                  className="shrink-0 p-1 text-zinc-400 hover:text-red-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const DRINK_IMAGE_PRESET_URL =
  STUDIO_IMAGE_LIBRARY.find((item) => item.url.includes('desserts_drinks'))?.url ??
  STUDIO_IMAGE_LIBRARY[0].url;

function isCategoryDrinks(cat?: Category): boolean {
  if (!cat) return false;
  const slug = cat.slug.trim().toLowerCase();
  const name = cat.name.trim().toLowerCase();
  return (
    cat.id === 'cat-drinks' ||
    slug === 'drinks' ||
    slug === 'drink' ||
    name === 'drinks' ||
    name === 'drink'
  );
}

function inferItemTypeFromCategory(cat?: Category): MenuItemType {
  if (!cat) return 'item';
  const slug = cat.slug.trim().toLowerCase();
  const name = cat.name.trim().toLowerCase();
  if (cat.id === 'cat-pizza' || slug === 'pizza' || name === 'pizza') {
    return 'pizza';
  }
  if (
    slug.includes('deal') ||
    slug.includes('dhamaka') ||
    name.includes('deal') ||
    name.includes('dhamaka')
  ) {
    return 'deal';
  }
  return 'item';
}

function extractReadableError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message?.trim();
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: string;
        operationType?: string;
        path?: string;
        authInfo?: { email?: string | null; emailVerified?: boolean | null };
      };
      const baseMsg = parsed.error || fallback;
      const target = parsed.path ? ` (${parsed.path})` : '';
      if (baseMsg.toLowerCase().includes('insufficient permissions')) {
        return `Permission denied${target}: verify you are signed in with your authorized administrator account (${parsed.authInfo?.email || 'no user'}) and Firestore security rules are active.`;
      }
      return `${baseMsg}${target}`;
    } catch {
      return raw;
    }
  }
  return raw;
}

function ImageFieldWithUpload({
  label,
  value,
  inputId,
  externalError,
  onChange,
  onUploadError,
  onUploadingChange,
  required = false,
}: {
  label: string;
  value: string;
  inputId?: string;
  externalError?: string;
  onChange: (nextUrl: string) => void;
  onUploadError: (msg: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  required?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState('');
  const [uploadConfirmedUrl, setUploadConfirmedUrl] = useState('');

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLocalError('');
    setUploadConfirmedUrl('');

    const allowedExt = /\.(png|jpe?g|webp)$/i.test(file.name);
    const allowedMime =
      !file.type ||
      ['image/png', 'image/jpeg', 'image/jpg', 'image/pjpeg', 'image/x-png', 'image/webp'].includes(
        file.type.toLowerCase(),
      );
    if (!allowedMime || (!file.type && !allowedExt)) {
      const msg = 'Only JPG, JPEG, PNG, and WEBP images are supported.';
      setLocalError(msg);
      onUploadError(msg);
      return;
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      const msg = 'Image file size must be 5 MB or smaller.';
      setLocalError(msg);
      onUploadError(msg);
      return;
    }

    const previewObjectUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewObjectUrl;
    });
    setUploading(true);
    onUploadingChange?.(true);

    try {
      const uploadedUrl = await uploadAdminImage(file);
      onChange(uploadedUrl);
      setUploadConfirmedUrl(uploadedUrl);
      setLocalError('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image upload failed.';
      setLocalError(msg);
      setUploadConfirmedUrl('');
      onUploadError(msg);
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const trimmedValue = value.trim();
  const previewSrc = localPreviewUrl || trimmedValue;
  const hasInvalidManualUrl = Boolean(trimmedValue) && !isSafeUrl(trimmedValue);
  const isFreshUploaded = Boolean(uploadConfirmedUrl) && trimmedValue === uploadConfirmedUrl;
  const activeError = localError || externalError || '';

  return (
    <div
      className={`min-w-0 w-full max-w-full p-4 rounded-xl space-y-3 border ${
        activeError || hasInvalidManualUrl
          ? 'bg-red-50/40 border-red-300'
          : 'bg-zinc-50 border-zinc-200'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 basis-[200px]">
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold uppercase tracking-wider text-zinc-700"
          >
            {label}
          </label>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            Supports JPG, JPEG, PNG, and WEBP up to 5 MB, studio presets, or direct image URLs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          <select
            aria-label="Choose a studio image preset"
            value={STUDIO_IMAGE_LIBRARY.some((p) => p.url === value) ? value : ''}
            onChange={(e) => {
              if (e.target.value) {
                setLocalError('');
                setUploadConfirmedUrl('');
                onChange(e.target.value);
              }
            }}
            className="min-w-0 max-w-full sm:max-w-[190px] w-full sm:w-auto px-2.5 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white min-h-[34px]"
          >
            <option value="">Studio Presets...</option>
            {STUDIO_IMAGE_LIBRARY.map((preset) => (
              <option key={preset.url} value={preset.url}>
                {preset.label}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-950 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors min-h-[34px] shrink-0 whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploading ? 'Uploading...' : 'Upload Image'}</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/png,image/jpeg,image/webp"
              onChange={(e) => void handleFileChange(e)}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3.5 min-w-0 w-full">
        <div className="w-28 h-20 rounded-xl overflow-hidden border border-zinc-200 bg-zinc-950 shrink-0 relative">
          {previewSrc && !hasInvalidManualUrl ? (
            <SafeImage
              key={previewSrc}
              src={previewSrc}
              alt="Product image preview"
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 gap-1 p-2">
              <ImageIcon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[10px] font-medium text-center">No preview</span>
            </div>
          )}
          {uploading && (
            <div className="absolute inset-0 bg-zinc-950/70 flex items-center justify-center">
              <span className="text-[10px] font-semibold text-white uppercase tracking-wider">
                Uploading
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-2">
          <div className="flex items-center gap-2 min-w-0 w-full">
            <input
              id={inputId}
              type="text"
              required={required}
              value={value}
              onChange={(e) => {
                setLocalError('');
                setUploadConfirmedUrl('');
                onChange(e.target.value);
              }}
              placeholder="https://... or /uploads/... or /src/assets/images/..."
              className={`flex-1 min-w-0 w-full px-3 py-2 text-xs font-mono bg-white border rounded-lg focus:outline-none ${
                activeError || hasInvalidManualUrl
                  ? 'border-red-500 focus:border-red-600'
                  : 'border-zinc-300 focus:border-zinc-950'
              }`}
            />
            {trimmedValue && (
              <button
                type="button"
                onClick={() => {
                  setLocalError('');
                  setUploadConfirmedUrl('');
                  onChange('');
                }}
                className="shrink-0 px-2.5 py-2 text-xs font-medium text-zinc-600 border border-zinc-300 rounded-lg hover:border-zinc-950 bg-white"
              >
                Clear
              </button>
            )}
          </div>

          {activeError && (
            <div
              role="alert"
              className="flex items-center gap-1.5 text-xs text-red-700 font-medium min-w-0 break-words"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words">{activeError}</span>
            </div>
          )}

          {!activeError && hasInvalidManualUrl && (
            <p className="text-xs text-red-700 font-medium break-words">
              Enter a valid https://, http://, /uploads/, or /src/assets/ image path.
            </p>
          )}

          {!activeError && !hasInvalidManualUrl && isFreshUploaded && (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-semibold min-w-0 break-words">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Image uploaded to server — click Save to apply to menu.</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function formatBannerDestinationLabel(
  destinationType: BannerDestinationType | undefined,
  destinationId: string | undefined,
  categories: Category[],
  pizzas: Pizza[],
): string {
  if (!destinationType || destinationType === 'none' || !destinationId) {
    return 'No Link';
  }
  if (destinationType === 'category') {
    const target = categories.find((c) => c.id === destinationId || c.slug === destinationId);
    return target ? `Category: ${target.name}` : 'Category Link';
  }
  if (destinationType === 'deal') {
    const target = pizzas.find((p) => p.id === destinationId);
    return target ? `Deal: ${target.name}` : 'Deal Link';
  }
  const target = pizzas.find((p) => p.id === destinationId);
  return target ? `Product: ${target.name}` : 'Product Link';
}

export function CategoryBannerCard({
  category,
  itemCount,
  categories,
  pizzas,
  onSaved,
}: {
  category: Category;
  itemCount: number;
  categories: Category[];
  pizzas: Pizza[];
  onSaved: (message: string) => Promise<void>;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [heading, setHeading] = useState(category.bannerHeadline || category.name);
  const [description, setDescription] = useState(
    category.bannerSubtext !== undefined ? category.bannerSubtext : category.description,
  );
  const [imageUrl, setImageUrl] = useState(category.bannerImageUrl);
  const [bannerVisible, setBannerVisible] = useState(category.bannerVisible !== false);
  const [destinationType, setDestinationType] = useState<BannerDestinationType>(
    category.bannerDestinationType ?? 'none',
  );
  const [destinationId, setDestinationId] = useState(category.bannerDestinationId ?? '');
  const [imageDims, setImageDims] = useState<string>('');
  const [dimensionWarning, setDimensionWarning] = useState<string>('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const productOptions = useMemo(
    () => pizzas.filter((p) => p.itemType !== 'deal').sort((a, b) => a.name.localeCompare(b.name)),
    [pizzas],
  );
  const dealOptions = useMemo(
    () => pizzas.filter((p) => p.itemType === 'deal').sort((a, b) => a.name.localeCompare(b.name)),
    [pizzas],
  );

  useEffect(() => {
    if (!isEditing) {
      setHeading(category.bannerHeadline || category.name);
      setDescription(
        category.bannerSubtext !== undefined ? category.bannerSubtext : category.description,
      );
      setImageUrl(category.bannerImageUrl);
      setBannerVisible(category.bannerVisible !== false);
      setDestinationType(category.bannerDestinationType ?? 'none');
      setDestinationId(category.bannerDestinationId ?? '');
      setImageDims('');
      setDimensionWarning('');
    }
  }, [
    isEditing,
    category.bannerHeadline,
    category.bannerSubtext,
    category.bannerImageUrl,
    category.bannerVisible,
    category.bannerDestinationType,
    category.bannerDestinationId,
    category.name,
    category.description,
  ]);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const previewHeading = (isEditing ? heading : category.bannerHeadline || category.name).trim();
  const previewDesc = isEditing
    ? description
    : category.bannerSubtext !== undefined
      ? category.bannerSubtext
      : category.description;
  const previewImage = localPreviewUrl || (isEditing ? imageUrl : category.bannerImageUrl);
  const previewVisible = isEditing ? bannerVisible : category.bannerVisible !== false;
  const activeDestType = isEditing ? destinationType : (category.bannerDestinationType ?? 'none');
  const activeDestId = isEditing ? destinationId : (category.bannerDestinationId ?? '');
  const destinationLabel = formatBannerDestinationLabel(
    activeDestType,
    activeDestId,
    categories,
    pizzas,
  );

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setSuccessMsg('');
    setDimensionWarning('');

    const validation = await validateBannerImageFile(file);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please select a valid banner image.');
      return;
    }

    if (validation.width && validation.height) {
      setImageDims(`${validation.width} × ${validation.height} px`);
    }
    if (validation.warning) {
      setDimensionWarning(validation.warning);
    }

    const previewObjectUrl = URL.createObjectURL(file);
    setLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewObjectUrl;
    });
    setUploading(true);

    try {
      const uploadedUrl = await uploadAdminImage(file);
      setImageUrl(uploadedUrl);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Banner image upload failed.');
    } finally {
      setUploading(false);
      setLocalPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setHeading(category.bannerHeadline || category.name);
    setDescription(
      category.bannerSubtext !== undefined ? category.bannerSubtext : category.description,
    );
    setImageUrl(category.bannerImageUrl);
    setBannerVisible(category.bannerVisible !== false);
    setDestinationType(category.bannerDestinationType ?? 'none');
    setDestinationId(category.bannerDestinationId ?? '');
    setImageDims('');
    setDimensionWarning('');
    setErrorMsg('');
  };

  const handleQuickHide = async () => {
    if (saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      const nextVisible = !(category.bannerVisible !== false);
      await adminSaveCategory({
        ...category,
        bannerVisible: nextVisible,
      });
      await onSaved(
        nextVisible
          ? `"${category.name}" banner enabled on the public menu.`
          : `"${category.name}" banner hidden from the public menu (category kept safe).`,
      );
      setBannerVisible(nextVisible);
    } catch (err) {
      setErrorMsg(extractReadableError(err, 'Could not update banner visibility.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || uploading) return;

    setErrorMsg('');
    setSuccessMsg('');

    const cleanHeading = heading.trim();
    const cleanDescription = description.trim();
    const cleanImage = imageUrl.trim();

    if (cleanHeading.length < 2 || cleanHeading.length > 100) {
      setErrorMsg('Banner Heading must be between 2 and 100 characters.');
      return;
    }
    if (cleanDescription.length > 240) {
      setErrorMsg('Short Description must be 240 characters or fewer.');
      return;
    }
    if (!isSafeUrl(cleanImage)) {
      setErrorMsg('Please upload a valid banner image before saving.');
      return;
    }
    if (destinationType !== 'none' && !destinationId) {
      setErrorMsg(`Please select a ${destinationType} destination or choose No Link.`);
      return;
    }

    setSaving(true);
    try {
      await adminSaveCategory({
        ...category,
        bannerHeadline: cleanHeading,
        bannerSubtext: cleanDescription,
        bannerImageUrl: cleanImage,
        bannerVisible,
        bannerDestinationType: destinationType,
        bannerDestinationId: destinationType === 'none' ? '' : destinationId,
      });
      await onSaved(`"${category.name}" banner saved and updated on the public website.`);
      setSuccessMsg('Banner changes saved and updated on the public website.');
      setIsEditing(false);
    } catch (err) {
      setErrorMsg(
        extractReadableError(err, 'Could not save banner changes. Please try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-zinc-950 break-words">{category.name}</h3>
          <p className="text-xs text-zinc-500">
            {previewVisible
              ? 'Banner shown above this category on the public menu page'
              : 'Banner hidden on the public menu page'}
            {activeDestType !== 'none' && activeDestId ? ` · Links to ${destinationLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleQuickHide()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-zinc-300 text-zinc-700 hover:border-zinc-950 bg-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {previewVisible ? (
              <>
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Disable</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enable</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              if (isEditing) {
                handleCancel();
              } else {
                setSuccessMsg('');
                setErrorMsg('');
                setIsEditing(true);
              }
            }}
            className={`shrink-0 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              isEditing
                ? 'border-zinc-300 text-zinc-700 hover:border-zinc-950 bg-white'
                : 'border-zinc-950 bg-zinc-950 text-white hover:bg-red-700 hover:border-red-700'
            }`}
          >
            {isEditing ? 'Close Editor' : 'Edit Banner'}
          </button>
        </div>
      </div>

      {/* Small Live Preview of Current Banner */}
      <div
        className={`relative overflow-hidden rounded-xl bg-zinc-950 text-white border border-zinc-800 transition-opacity min-w-0 ${
          previewVisible ? 'opacity-100' : 'opacity-55'
        }`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 items-center">
          <div className="sm:col-span-8 min-w-0 p-4 space-y-1">
            <p className="text-[10px] uppercase tracking-[0.18em] text-red-400 font-semibold font-sans">
              {category.name} &middot; {itemCount}{' '}
              {itemCount === 1 ? 'Selection' : 'Selections'}
              {!previewVisible ? ' · Hidden' : ''}
            </p>
            <p className="font-display text-lg font-semibold text-white leading-snug break-words">
              {previewHeading || category.name}
            </p>
            {previewDesc && (
              <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed break-words">
                {previewDesc}
              </p>
            )}
          </div>
          <div className="sm:col-span-4 min-w-0 h-28 sm:h-full min-h-[96px] relative overflow-hidden bg-zinc-900">
            <SafeImage
              key={previewImage}
              src={previewImage}
              alt={`${category.name} banner preview`}
              className="w-full h-full object-cover object-center"
            />
            <div className="hidden sm:block absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-zinc-950 to-transparent" />
          </div>
        </div>
      </div>

      {successMsg && !isEditing && (
        <div
          role="status"
          className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {isEditing && (
        <form onSubmit={handleSave} className="pt-4 border-t border-zinc-200 space-y-4 min-w-0">
          <div className="min-w-0">
            <label
              htmlFor={`banner-heading-${category.id}`}
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
            >
              Banner Title *
            </label>
            <input
              id={`banner-heading-${category.id}`}
              type="text"
              required
              maxLength={100}
              value={heading}
              onChange={(e) => {
                setHeading(e.target.value);
                setErrorMsg('');
              }}
              placeholder="e.g. Double Dhamaka Duo Deals"
              className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor={`banner-desc-${category.id}`}
              className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
            >
              Short Description (Optional)
            </label>
            <textarea
              id={`banner-desc-${category.id}`}
              rows={2}
              maxLength={240}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Short promotional description shown under the banner heading..."
              className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
            <div className="min-w-0">
              <label
                htmlFor={`banner-dest-type-${category.id}`}
                className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
              >
                Banner Destination Type
              </label>
              <select
                id={`banner-dest-type-${category.id}`}
                value={destinationType}
                onChange={(e) => {
                  const next = e.target.value as BannerDestinationType;
                  setDestinationType(next);
                  if (next === 'category') setDestinationId(category.id);
                  else if (next === 'product') setDestinationId(productOptions[0]?.id ?? '');
                  else if (next === 'deal') setDestinationId(dealOptions[0]?.id ?? '');
                  else setDestinationId('');
                  setErrorMsg('');
                }}
                className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
              >
                <option value="none">No Link</option>
                <option value="category">Category</option>
                <option value="product">Product</option>
                <option value="deal">Deal</option>
              </select>
            </div>

            {destinationType !== 'none' && (
              <div className="min-w-0">
                <label
                  htmlFor={`banner-dest-id-${category.id}`}
                  className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                >
                  Select{' '}
                  {destinationType === 'category'
                    ? 'Category'
                    : destinationType === 'deal'
                      ? 'Deal'
                      : 'Product'}
                </label>
                <select
                  id={`banner-dest-id-${category.id}`}
                  value={destinationId}
                  onChange={(e) => {
                    setDestinationId(e.target.value);
                    setErrorMsg('');
                  }}
                  className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                >
                  <option value="">Choose destination...</option>
                  {destinationType === 'category' &&
                    [...categories]
                      .sort((a, b) => a.sortOrder - b.sortOrder)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  {destinationType === 'product' &&
                    productOptions.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  {destinationType === 'deal' &&
                    dealOptions.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className="min-w-0">
            <p className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5">
              Banner Image
            </p>
            <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-zinc-50 border border-zinc-200 min-w-0">
              <div className="w-28 h-16 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-950 shrink-0 relative">
                <SafeImage
                  key={previewImage}
                  src={previewImage}
                  alt={`${category.name} uploaded banner`}
                  className="w-full h-full object-cover object-center"
                />
                {uploading && (
                  <div className="absolute inset-0 bg-zinc-950/70 flex items-center justify-center">
                    <span className="text-[10px] font-semibold text-white">Uploading</span>
                  </div>
                )}
              </div>
              <div className="space-y-1 min-w-0 flex-1">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-950 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uploading ? 'Uploading Image...' : 'Upload / Replace Image'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp,image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    disabled={uploading || saving}
                    className="sr-only"
                  />
                </label>
                <p className="text-[11px] text-zinc-500">
                  Recommended: {RECOMMENDED_BANNER_LABEL}. JPG, JPEG, PNG, or WEBP up to 5 MB.
                  {imageDims ? ` (${imageDims})` : ''}
                </p>
                {dimensionWarning && (
                  <p className="text-[11px] text-amber-700">{dimensionWarning}</p>
                )}
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <p className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5">
              Enabled / Disabled Status
            </p>
            <div className="inline-flex flex-wrap max-w-full rounded-lg border border-zinc-300 bg-zinc-50 p-1 gap-1">
              <button
                type="button"
                onClick={() => setBannerVisible(true)}
                aria-pressed={bannerVisible}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  bannerVisible
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enabled</span>
              </button>
              <button
                type="button"
                onClick={() => setBannerVisible(false)}
                aria-pressed={!bannerVisible}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  !bannerVisible
                    ? 'bg-red-600 text-white'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Disabled</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Saving Changes...' : uploading ? 'Uploading Image...' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving}
              className="px-4 py-2 text-sm text-zinc-600 hover:text-zinc-950 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function AdminPage({
  categories,
  banners = [],
  pizzas,
  branches,
  offers,
  settings,
  isLiveSeeded,
  onRefreshStorefront,
}: AdminPageProps) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Order filters
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Product / Deal form state
  const defaultPizzaCategory =
    categories.find((c) => c.id === 'cat-pizza' || c.slug.toLowerCase() === 'pizza') ??
    categories[0];
  const [editingPizzaId, setEditingPizzaId] = useState<string | null>(null);
  const [pizzaName, setPizzaName] = useState('');
  const [pizzaDesc, setPizzaDesc] = useState('');
  const [pizzaPrice, setPizzaPrice] = useState('1490');
  const [pizzaDiscountPrice, setPizzaDiscountPrice] = useState('');
  const [pizzaItemType, setPizzaItemType] = useState<MenuItemType>(
    inferItemTypeFromCategory(defaultPizzaCategory),
  );
  const [pizzaCategoryId, setPizzaCategoryId] = useState(defaultPizzaCategory?.id ?? '');
  const [pizzaPrep, setPizzaPrep] = useState('15');
  const [pizzaImageUrl, setPizzaImageUrl] = useState(STUDIO_IMAGE_LIBRARY[1].url);
  const [pizzaFeatured, setPizzaFeatured] = useState(false);
  const [pizzaBestSeller, setPizzaBestSeller] = useState(false);
  const [pizzaAvailable, setPizzaAvailable] = useState(true);
  const [pizzaCustomizable, setPizzaCustomizable] = useState(true);
  const [includedItemsText, setIncludedItemsText] = useState('');
  const [pizzaSlots, setPizzaSlots] = useState('0');
  const [availableFlavorsText, setAvailableFlavorsText] = useState('');
  const [sizeOptions, setSizeOptions] = useState<CustomizationOption[]>(DEFAULT_PIZZA_SIZES);
  const [crustOptions, setCrustOptions] = useState<CustomizationOption[]>(DEFAULT_CRUSTS);
  const [toppingOptions, setToppingOptions] = useState<CustomizationOption[]>(DEFAULT_TOPPINGS);
  const [addonOptions, setAddonOptions] = useState<CustomizationOption[]>(DEFAULT_ADDONS);
  const [drinkOptionsText, setDrinkOptionsText] = useState('');
  const [savingPizza, setSavingPizza] = useState(false);
  const [uploadingPizzaImage, setUploadingPizzaImage] = useState(false);
  const [pizzaFieldErrors, setPizzaFieldErrors] = useState<
    Partial<
      Record<
        | 'name'
        | 'categoryId'
        | 'itemType'
        | 'description'
        | 'price'
        | 'discountPrice'
        | 'prepTimeMinutes'
        | 'imageUrl'
        | 'pizzaSlots',
        string
      >
    >
  >({});
  const [pizzaFormError, setPizzaFormError] = useState('');
  const [pizzaFormSuccess, setPizzaFormSuccess] = useState('');

  // Category form state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catSort, setCatSort] = useState(String(categories.length + 1));
  const [catBannerImage, setCatBannerImage] = useState(STUDIO_IMAGE_LIBRARY[0].url);
  const [catBannerHeadline, setCatBannerHeadline] = useState('');
  const [catBannerSubtext, setCatBannerSubtext] = useState('');
  const [catBannerVisible, setCatBannerVisible] = useState(true);
  const [catBannerDestType, setCatBannerDestType] = useState<BannerDestinationType>('none');
  const [catBannerDestId, setCatBannerDestId] = useState('');
  const [savingCat, setSavingCat] = useState(false);
  const [reorderingCatId, setReorderingCatId] = useState<string | null>(null);
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [catFormError, setCatFormError] = useState('');

  // Standalone Banner form state
  const [bannerFormOpen, setBannerFormOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerDesc, setBannerDesc] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerPreviewUrl, setBannerPreviewUrl] = useState<string | null>(null);
  const [bannerImageDims, setBannerImageDims] = useState('');
  const [bannerImageWarning, setBannerImageWarning] = useState('');
  const [bannerCategoryId, setBannerCategoryId] = useState(categories[0]?.id ?? '');
  const [bannerDestType, setBannerDestType] = useState<BannerDestinationType>('category');
  const [bannerDestId, setBannerDestId] = useState(categories[0]?.id ?? '');
  const [bannerEnabled, setBannerEnabled] = useState(true);
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerFormError, setBannerFormError] = useState('');
  const [confirmDeleteBannerId, setConfirmDeleteBannerId] = useState<string | null>(null);
  const [previewBannerItem, setPreviewBannerItem] = useState<PromotionalBanner | null>(null);

  // Inline "+ Add New Category" inside banner form
  const [inlineCatOpen, setInlineCatOpen] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatError, setInlineCatError] = useState('');
  const [savingInlineCat, setSavingInlineCat] = useState(false);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
    };
  }, [bannerPreviewUrl]);

  // Menu & Deals filter state
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<string>('all');

  // Branch form state
  const [editingBranchId, setEditingBranchId] = useState<string | null>(null);
  const [confirmDeleteBranchId, setConfirmDeleteBranchId] = useState<string | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [branchOpeningTime, setBranchOpeningTime] = useState('12:00');
  const [branchClosingTime, setBranchClosingTime] = useState('01:00');
  const [branchOperatingDays, setBranchOperatingDays] = useState<string[]>([
    ...OPERATING_DAYS_OPTIONS,
  ]);
  const [branchImageUrl, setBranchImageUrl] = useState('');
  const [branchMapsUrl, setBranchMapsUrl] = useState('');
  const [branchPrimary, setBranchPrimary] = useState(false);
  const [branchIsActive, setBranchIsActive] = useState(true);
  const [branchPriority, setBranchPriority] = useState('1');
  const [branchDeliveryEnabled, setBranchDeliveryEnabled] = useState(true);
  const [branchEstimatedMins, setBranchEstimatedMins] = useState('30');
  const [branchLat, setBranchLat] = useState('');
  const [branchLng, setBranchLng] = useState('');
  const [branchZones, setBranchZones] = useState<DeliveryZone[]>([]);
  const [branchDisabledProductIds, setBranchDisabledProductIds] = useState<string[]>([]);
  const [newAreaInput, setNewAreaInput] = useState('');
  const [newAreaFeeInput, setNewAreaFeeInput] = useState('');
  const [areaWarning, setAreaWarning] = useState('');
  const [availabilityBranchId, setAvailabilityBranchId] = useState<string>(branches[0]?.id ?? '');
  const [availabilityCategoryFilter, setAvailabilityCategoryFilter] = useState<string>('all');

  // Offer form state
  const [editingOfferId, setEditingOfferId] = useState<string | null>(null);
  const [offerTitle, setOfferTitle] = useState('');
  const [offerSubtitle, setOfferSubtitle] = useState('');
  const [offerPromo, setOfferPromo] = useState('');
  const [offerDiscount, setOfferDiscount] = useState('');
  const [offerDiscountPercent, setOfferDiscountPercent] = useState('0');
  const [offerActive, setOfferActive] = useState(true);

  // Settings form state
  const [settingsDraft, setSettingsDraft] = useState<StorefrontSettings>(settings);

  useEffect(() => {
    setSettingsDraft({
      ...settings,
      heroSlides: settings.heroSlides?.length ? settings.heroSlides : DEFAULT_HERO_SLIDES,
    });
  }, [settings]);

  useEffect(() => {
    if (!pizzaCategoryId && categories.length > 0) {
      const preferred =
        categories.find((c) => c.id === 'cat-pizza' || c.slug.toLowerCase() === 'pizza') ??
        categories[0];
      setPizzaCategoryId(preferred.id);
      setPizzaItemType(inferItemTypeFromCategory(preferred));
    }
  }, [categories, pizzaCategoryId]);

  useEffect(() => {
    if ((!availabilityBranchId || !branches.some((b) => b.id === availabilityBranchId)) && branches[0]) {
      setAvailabilityBranchId(branches[0].id);
    }
  }, [branches, availabilityBranchId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        setCheckingRole(true);
        const ok = await checkIsAdmin(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified,
        );
        setIsAdmin(ok);
        setCheckingRole(false);
      } else {
        setIsAdmin(false);
      }
    });
    return unsub;
  }, []);

  const loadProtectedAdminData = async () => {
    setLoadingAdminData(true);
    setErrorBanner('');
    try {
      const [fetchedOrders, fetchedMessages] = await Promise.all([
        adminFetchOrders(),
        adminFetchContactMessages(),
      ]);
      setOrders(fetchedOrders);
      setMessages(fetchedMessages);
    } catch {
      setErrorBanner('Unable to load protected orders or inquiries.');
    } finally {
      setLoadingAdminData(false);
    }
  };

  useEffect(() => {
    if (authReady && isAdmin) {
      void loadProtectedAdminData();
    }
  }, [authReady, isAdmin]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setErrorBanner('');
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleSignIn = async () => {
    setErrorBanner('');
    try {
      await signInWithGoogle();
    } catch {
      setErrorBanner('Sign-in popup was closed or blocked.');
    }
  };

  const handleSeedDatabase = async () => {
    setSeeding(true);
    setErrorBanner('');
    try {
      await initializeStorefrontDatabase();
      await onRefreshStorefront();
      notify('Live database synced with complete menu, drinks, deals & catalog.');
    } catch {
      setErrorBanner('Failed to initialize database.');
    } finally {
      setSeeding(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus =
        orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const matchQuery =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q) ||
        o.customerAccountId.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const handleStatusChange = async (orderId: string, status: OrderStatus) => {
    try {
      await adminUpdateOrderStatus(orderId, status);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
      );
      notify('Order status updated.');
    } catch {
      setErrorBanner('Could not update order status.');
    }
  };

  const selectedPizzaCategory = useMemo(
    () => categories.find((c) => c.id === pizzaCategoryId) ?? categories[0],
    [categories, pizzaCategoryId],
  );

  const isDrinkCategory = useMemo(
    () => isCategoryDrinks(selectedPizzaCategory),
    [selectedPizzaCategory],
  );

  const applyTypeDefaults = (nextType: MenuItemType, drinkMode: boolean) => {
    if (nextType === 'item') {
      setPizzaSlots('0');
      setIncludedItemsText('');
      setAvailableFlavorsText('');
      setDrinkOptionsText('');
      setCrustOptions([]);
      setToppingOptions([]);
      if (drinkMode) {
        setPizzaCustomizable(false);
        setSizeOptions([]);
        setAddonOptions([]);
        setPizzaPrep('2');
      } else {
        setSizeOptions((prev) => {
          const isPizzaOrDealPreset = prev.some(
            (s) => s.id.startsWith('size-') || s.id.startsWith('deal-'),
          );
          return isPizzaOrDealPreset ? [] : prev;
        });
        setPizzaPrep((prev) => (prev === '2' ? '12' : prev));
      }
      return;
    }

    if (nextType === 'pizza') {
      setPizzaSlots('0');
      setIncludedItemsText('');
      setAvailableFlavorsText('');
      setDrinkOptionsText('');
      setPizzaCustomizable(true);
      setPizzaPrep('15');
      setSizeOptions((prev) => (prev.length > 0 ? prev : DEFAULT_PIZZA_SIZES));
      setCrustOptions((prev) => (prev.length > 0 ? prev : DEFAULT_CRUSTS));
      setToppingOptions((prev) => (prev.length > 0 ? prev : DEFAULT_TOPPINGS));
      setAddonOptions((prev) => (prev.length > 0 ? prev : DEFAULT_ADDONS));
      return;
    }

    // Combo / Feast Deal
    setPizzaCustomizable(true);
    setPizzaPrep('20');
    setPizzaSlots((prev) => (Number(prev) > 0 ? prev : '2'));
    setAvailableFlavorsText((prev) =>
      prev.trim() ? prev : DEFAULT_PIZZA_FLAVORS.join(', '),
    );
    setSizeOptions((prev) => {
      if (prev.length === 0) return DEFAULT_DEAL_SIZES;
      const isPizzaPreset = prev.every((s) => s.id.startsWith('size-'));
      return isPizzaPreset ? DEFAULT_DEAL_SIZES : prev;
    });
    setCrustOptions((prev) => (prev.length > 0 ? prev : DEFAULT_CRUSTS));
    setToppingOptions((prev) => (prev.length > 0 ? prev : DEFAULT_TOPPINGS));
    setAddonOptions((prev) => (prev.length > 0 ? prev : DEFAULT_ADDONS));
    setDrinkOptionsText((prev) => (prev.trim() ? prev : DEFAULT_DRINKS.join(', ')));
  };

  const handlePizzaCategoryChange = (nextCategoryId: string) => {
    setPizzaCategoryId(nextCategoryId);
    const nextCat = categories.find((c) => c.id === nextCategoryId);
    const nextIsDrink = isCategoryDrinks(nextCat);

    if (nextIsDrink) {
      setPizzaItemType('item');
      applyTypeDefaults('item', true);
      if (
        !editingPizzaId &&
        (!pizzaImageUrl.trim() ||
          pizzaImageUrl === STUDIO_IMAGE_LIBRARY[0].url ||
          pizzaImageUrl === STUDIO_IMAGE_LIBRARY[1].url)
      ) {
        setPizzaImageUrl(DRINK_IMAGE_PRESET_URL);
      }
      return;
    }

    if (!editingPizzaId) {
      const inferred = inferItemTypeFromCategory(nextCat);
      setPizzaItemType(inferred);
      applyTypeDefaults(inferred, false);
    }
  };

  const handlePizzaItemTypeChange = (nextType: MenuItemType) => {
    setPizzaItemType(nextType);
    if (nextType === 'pizza' && isDrinkCategory) {
      const pizzaCat = categories.find(
        (c) => c.id === 'cat-pizza' || c.slug.toLowerCase() === 'pizza',
      );
      if (pizzaCat) setPizzaCategoryId(pizzaCat.id);
      applyTypeDefaults('pizza', false);
      return;
    }
    if (nextType === 'deal' && isDrinkCategory) {
      const dealCat = categories.find((c) => inferItemTypeFromCategory(c) === 'deal');
      if (dealCat) setPizzaCategoryId(dealCat.id);
      applyTypeDefaults('deal', false);
      return;
    }
    applyTypeDefaults(nextType, nextType === 'item' && isDrinkCategory);
  };

  const handleTogglePizzaCustomizable = (checked: boolean) => {
    setPizzaCustomizable(checked);
    setPizzaFormError('');
    setPizzaFormSuccess('');
    if (checked && !isDrinkCategory) {
      if (pizzaItemType === 'pizza') {
        setSizeOptions((prev) => (prev.length > 0 ? prev : DEFAULT_PIZZA_SIZES));
        setCrustOptions((prev) => (prev.length > 0 ? prev : DEFAULT_CRUSTS));
        setToppingOptions((prev) => (prev.length > 0 ? prev : DEFAULT_TOPPINGS));
        setAddonOptions((prev) => (prev.length > 0 ? prev : DEFAULT_ADDONS));
      } else if (pizzaItemType === 'deal') {
        setSizeOptions((prev) => (prev.length > 0 ? prev : DEFAULT_DEAL_SIZES));
        setCrustOptions((prev) => (prev.length > 0 ? prev : DEFAULT_CRUSTS));
        setToppingOptions((prev) => (prev.length > 0 ? prev : DEFAULT_TOPPINGS));
        setAddonOptions((prev) => (prev.length > 0 ? prev : DEFAULT_ADDONS));
        setAvailableFlavorsText((prev) =>
          prev.trim() ? prev : DEFAULT_PIZZA_FLAVORS.join(', '),
        );
        setDrinkOptionsText((prev) => (prev.trim() ? prev : DEFAULT_DRINKS.join(', ')));
      }
    }
  };

  const handleStartDrinkPreset = () => {
    const drinkCat = categories.find((c) => isCategoryDrinks(c));
    setEditingPizzaId(null);
    setPizzaFieldErrors({});
    setPizzaFormError('');
    setPizzaFormSuccess('');
    setPizzaName('');
    setPizzaDesc('');
    setPizzaPrice('120');
    setPizzaDiscountPrice('');
    setPizzaItemType('item');
    if (drinkCat) setPizzaCategoryId(drinkCat.id);
    setPizzaPrep('2');
    setPizzaImageUrl(DRINK_IMAGE_PRESET_URL);
    setPizzaFeatured(false);
    setPizzaBestSeller(false);
    setPizzaAvailable(true);
    setPizzaCustomizable(false);
    setIncludedItemsText('');
    setPizzaSlots('0');
    setAvailableFlavorsText('');
    setSizeOptions([]);
    setCrustOptions([]);
    setToppingOptions([]);
    setAddonOptions([]);
    setDrinkOptionsText('');
  };

  const handleStartDealPreset = () => {
    const dealCat =
      categories.find(
        (c) => c.id === 'cat-small-deals' || c.name.toLowerCase().includes('small deal'),
      ) ?? categories.find((c) => inferItemTypeFromCategory(c) === 'deal');
    setEditingPizzaId(null);
    setPizzaFieldErrors({});
    setPizzaFormError('');
    setPizzaFormSuccess('');
    setPizzaName('');
    setPizzaDesc('');
    setPizzaPrice('750');
    setPizzaDiscountPrice('');
    setPizzaItemType('deal');
    if (dealCat) setPizzaCategoryId(dealCat.id);
    setPizzaPrep('18');
    setPizzaImageUrl(STUDIO_IMAGE_LIBRARY[0].url);
    setPizzaFeatured(false);
    setPizzaBestSeller(false);
    setPizzaAvailable(true);
    setPizzaCustomizable(true);
    setIncludedItemsText('1 Custom Pizza\n1 Seasoned Waffle Fries\n1 Chilled Soft Drink');
    setPizzaSlots('1');
    setAvailableFlavorsText(DEFAULT_PIZZA_FLAVORS.join(', '));
    setSizeOptions(DEFAULT_DEAL_SIZES);
    setCrustOptions(DEFAULT_CRUSTS);
    setToppingOptions(DEFAULT_TOPPINGS);
    setAddonOptions(DEFAULT_ADDONS);
    setDrinkOptionsText(DEFAULT_DRINKS.join(', '));
  };

  const resetPizzaForm = () => {
    const pizzaCat =
      categories.find((c) => c.id === 'cat-pizza' || c.slug.toLowerCase() === 'pizza') ??
      categories[0];
    const defaultType = inferItemTypeFromCategory(pizzaCat);
    setEditingPizzaId(null);
    setPizzaFieldErrors({});
    setPizzaFormError('');
    setPizzaName('');
    setPizzaDesc('');
    setPizzaPrice(defaultType === 'pizza' ? '1490' : '890');
    setPizzaDiscountPrice('');
    setPizzaItemType(defaultType);
    setPizzaCategoryId(pizzaCat?.id ?? '');
    setPizzaPrep(defaultType === 'pizza' ? '15' : '12');
    setPizzaImageUrl(STUDIO_IMAGE_LIBRARY[1].url);
    setPizzaFeatured(false);
    setPizzaBestSeller(false);
    setPizzaAvailable(true);
    setPizzaCustomizable(defaultType !== 'item' || !isCategoryDrinks(pizzaCat));
    setIncludedItemsText('');
    setPizzaSlots(defaultType === 'deal' ? '2' : '0');
    setAvailableFlavorsText(
      defaultType === 'deal' ? DEFAULT_PIZZA_FLAVORS.join(', ') : '',
    );
    setSizeOptions(
      defaultType === 'pizza'
        ? DEFAULT_PIZZA_SIZES
        : defaultType === 'deal'
          ? DEFAULT_DEAL_SIZES
          : [],
    );
    setCrustOptions(defaultType === 'item' ? [] : DEFAULT_CRUSTS);
    setToppingOptions(defaultType === 'item' ? [] : DEFAULT_TOPPINGS);
    setAddonOptions(defaultType === 'item' ? [] : DEFAULT_ADDONS);
    setDrinkOptionsText(defaultType === 'deal' ? DEFAULT_DRINKS.join(', ') : '');
  };

  const handleEditPizza = (p: Pizza) => {
    setEditingPizzaId(p.id);
    setPizzaFieldErrors({});
    setPizzaFormError('');
    setPizzaFormSuccess('');
    setPizzaName(p.name);
    setPizzaDesc(p.description);
    setPizzaPrice(String(p.price));
    setPizzaDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setPizzaItemType(p.itemType ?? 'pizza');
    setPizzaCategoryId(p.categoryId);
    setPizzaPrep(String(p.prepTimeMinutes));
    setPizzaImageUrl(p.imageUrl);
    setPizzaFeatured(p.isFeatured);
    setPizzaBestSeller(p.isBestSeller);
    setPizzaAvailable(p.isAvailable);
    setPizzaCustomizable(p.customizable !== false);
    setIncludedItemsText((p.includedItems ?? []).join('\n'));
    setPizzaSlots(String(p.pizzaSlots ?? 0));
    setAvailableFlavorsText((p.availableFlavors ?? []).join(', '));
    setSizeOptions(p.sizeOptions ?? []);
    setCrustOptions(p.crustOptions ?? []);
    setToppingOptions(p.toppingOptions ?? []);
    setAddonOptions(p.addonOptions ?? []);
    setDrinkOptionsText((p.drinkOptions ?? []).join(', '));
    window.scrollTo({ top: 180, behavior: 'smooth' });
  };

  const handleSavePizza = async (e: FormEvent) => {
    e.preventDefault();
    if (savingPizza) return;

    setErrorBanner('');
    setPizzaFormError('');
    setPizzaFormSuccess('');

    if (uploadingPizzaImage) {
      setPizzaFieldErrors({ imageUrl: 'Please wait for the image upload to finish before saving.' });
      setPizzaFormError('Image upload is still in progress. Please wait a moment and try again.');
      return;
    }

    const errors: typeof pizzaFieldErrors = {};
    const cleanName = pizzaName.trim();
    const cleanDesc = pizzaDesc.trim();
    const cleanImageUrl = pizzaImageUrl.trim();
    const category = categories.find((c) => c.id === pizzaCategoryId);

    if (cleanName.length < 2 || cleanName.length > 80) {
      errors.name = 'Name is required and must be between 2 and 80 characters.';
    }
    if (!category) {
      errors.categoryId = 'Select a valid category (or create one first).';
    }
    if (cleanDesc.length < 5 || cleanDesc.length > 400) {
      errors.description = 'Description must be between 5 and 400 characters.';
    }

    const numericPrice = Number(pizzaPrice);
    if (!pizzaPrice.trim() || !Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 500000) {
      errors.price = 'Enter a valid price between 1 and 500,000.';
    }

    const numericDiscount = Number(pizzaDiscountPrice);
    if (
      pizzaDiscountPrice.trim() &&
      (!Number.isFinite(numericDiscount) ||
        numericDiscount <= 0 ||
        (Number.isFinite(numericPrice) && numericDiscount >= numericPrice))
    ) {
      errors.discountPrice = 'Discount price must be above 0 and less than regular price.';
    }

    const numericPrep = Number(pizzaPrep);
    if (!pizzaPrep.trim() || !Number.isFinite(numericPrep) || numericPrep < 1 || numericPrep > 120) {
      errors.prepTimeMinutes = 'Prep time must be between 1 and 120 minutes.';
    }

    if (!cleanImageUrl) {
      errors.imageUrl = 'Please upload an image, choose a preset, or enter an image URL.';
    } else if (!isSafeUrl(cleanImageUrl) || cleanImageUrl.length > 500) {
      errors.imageUrl = 'Image URL must be under 500 characters and start with https://, http://, /uploads/, or /src/assets/.';
    }

    const savingDrink = isCategoryDrinks(category);
    const effectiveItemType: MenuItemType = savingDrink ? 'item' : pizzaItemType;
    const numericSlots = Number(pizzaSlots);
    if (
      effectiveItemType === 'deal' &&
      pizzaCustomizable &&
      pizzaSlots.trim() &&
      (!Number.isFinite(numericSlots) || numericSlots < 0 || numericSlots > 6)
    ) {
      errors.pizzaSlots = 'Pizza flavor slots must be between 0 and 6.';
    }

    if (Object.keys(errors).length > 0) {
      setPizzaFieldErrors(errors);
      setPizzaFormError('Please fix the highlighted fields before saving to the menu.');
      const firstIdMap: Record<string, string> = {
        name: 'admin-pizza-name',
        categoryId: 'admin-pizza-category',
        itemType: 'admin-pizza-itemtype',
        description: 'admin-pizza-desc',
        price: 'admin-pizza-price',
        discountPrice: 'admin-pizza-discount',
        prepTimeMinutes: 'admin-pizza-prep',
        imageUrl: 'admin-pizza-image',
      };
      const firstKey = Object.keys(errors)[0];
      const targetEl = firstKey && firstIdMap[firstKey] ? document.getElementById(firstIdMap[firstKey]) : null;
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl?.focus();
      return;
    }

    setPizzaFieldErrors({});

    const cleanIncluded =
      effectiveItemType === 'deal' && pizzaCustomizable
        ? includedItemsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const cleanSlots =
      effectiveItemType === 'deal' && pizzaCustomizable
        ? Math.max(0, Math.min(6, Math.round(numericSlots || 0)))
        : 0;
    const cleanFlavors =
      effectiveItemType === 'deal' && pizzaCustomizable
        ? availableFlavorsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    const cleanDrinks =
      effectiveItemType === 'deal' && pizzaCustomizable
        ? drinkOptionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const cleanSizes = pizzaCustomizable ? sizeOptions : [];
    const cleanCrusts =
      pizzaCustomizable && !savingDrink && effectiveItemType !== 'item'
        ? crustOptions
        : [];
    const cleanToppings =
      pizzaCustomizable && !savingDrink && effectiveItemType !== 'item'
        ? toppingOptions
        : [];
    const cleanAddons =
      pizzaCustomizable && !savingDrink ? addonOptions : [];

    setSavingPizza(true);
    try {
      await adminSavePizza({
        id: editingPizzaId ?? undefined,
        name: cleanName,
        description: cleanDesc,
        price: numericPrice,
        discountPrice:
          pizzaDiscountPrice.trim() && numericDiscount > 0 ? numericDiscount : undefined,
        itemType: effectiveItemType,
        categoryId: category!.id,
        categoryName: category!.name,
        imageUrl: cleanImageUrl,
        prepTimeMinutes: Math.max(1, Math.min(120, Math.round(numericPrep))),
        isFeatured: pizzaFeatured,
        isBestSeller: pizzaBestSeller,
        isAvailable: pizzaAvailable,
        customizable: Boolean(pizzaCustomizable),
        includedItems: cleanIncluded,
        pizzaSlots: cleanSlots,
        availableFlavors: cleanFlavors,
        sizeOptions: cleanSizes,
        crustOptions: cleanCrusts,
        toppingOptions: cleanToppings,
        addonOptions: cleanAddons,
        drinkOptions: cleanDrinks,
      });
      await onRefreshStorefront();
      if (menuCategoryFilter !== 'all' && menuCategoryFilter !== category!.id) {
        setMenuCategoryFilter('all');
      }
      const successMsg = editingPizzaId
        ? `"${cleanName}" updated in database and live menu.`
        : `"${cleanName}" saved to database and added to live menu.`;
      resetPizzaForm();
      setPizzaFormSuccess(successMsg);
      notify(successMsg);
    } catch (err) {
      const readable = extractReadableError(
        err,
        'Failed to save item to the database. Please try again.',
      );
      setPizzaFormError(readable);
      setErrorBanner(readable);
    } finally {
      setSavingPizza(false);
    }
  };

  const handleToggleAvailability = async (pizza: Pizza) => {
    try {
      await adminSavePizza({
        ...pizza,
        isAvailable: !pizza.isAvailable,
      });
      await onRefreshStorefront();
      notify(`${pizza.name} marked ${!pizza.isAvailable ? 'Available' : 'Disabled'}.`);
    } catch (err) {
      setErrorBanner(extractReadableError(err, 'Failed to update availability.'));
    }
  };

  const handleDeletePizza = async (id: string) => {
    try {
      await adminDeletePizza(id);
      await onRefreshStorefront();
      notify('Menu item removed.');
    } catch (err) {
      setErrorBanner(extractReadableError(err, 'Could not delete menu item.'));
    }
  };

  const sortedAdminCategories = useMemo(
    () =>
      [...categories].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
      ),
    [categories],
  );

  const sortedAdminProducts = useMemo(
    () => pizzas.filter((p) => p.itemType !== 'deal').sort((a, b) => a.name.localeCompare(b.name)),
    [pizzas],
  );

  const sortedAdminDeals = useMemo(
    () => pizzas.filter((p) => p.itemType === 'deal').sort((a, b) => a.name.localeCompare(b.name)),
    [pizzas],
  );

  const sortedAdminBanners = useMemo(
    () => [...banners].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)),
    [banners],
  );

  const getCategoryAssignedCount = (cat: Category) =>
    pizzas.filter(
      (p) =>
        p.categoryId === cat.id ||
        p.categoryName.trim().toLowerCase() === cat.name.trim().toLowerCase(),
    ).length;

  const findDuplicateCategory = (name: string, ignoreId?: string | null) => {
    const cleanName = name.trim().toLowerCase();
    const cleanSlug = slugify(name);
    return categories.find(
      (c) =>
        c.id !== ignoreId &&
        (c.name.trim().toLowerCase() === cleanName ||
          (cleanSlug && c.slug.trim().toLowerCase() === cleanSlug)),
    );
  };

  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatDesc('');
    const maxOrder = categories.reduce((max, c) => Math.max(max, Number(c.sortOrder) || 0), 0);
    setCatSort(String(maxOrder + 1));
    setCatBannerImage(STUDIO_IMAGE_LIBRARY[0].url);
    setCatBannerHeadline('');
    setCatBannerSubtext('');
    setCatBannerVisible(true);
    setCatBannerDestType('none');
    setCatBannerDestId('');
    setCatFormError('');
  };

  const handleSaveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (savingCat) return;
    setCatFormError('');

    const cleanName = catName.trim();
    if (cleanName.length < 2 || cleanName.length > 40) {
      setCatFormError('Category name must be between 2 and 40 characters.');
      return;
    }

    const duplicate = findDuplicateCategory(cleanName, editingCatId);
    if (duplicate) {
      setCatFormError(`Category "${duplicate.name}" already exists. Please use a unique name.`);
      return;
    }

    if (!isSafeUrl(catBannerImage)) {
      setCatFormError('Category banner image must be a valid URL or studio/upload path.');
      return;
    }

    const existingCat = editingCatId
      ? categories.find((c) => c.id === editingCatId)
      : undefined;
    const nextSlug = slugify(cleanName) || existingCat?.slug || 'category';
    const maxOrder = categories.reduce((max, c) => Math.max(max, Number(c.sortOrder) || 0), 0);

    setSavingCat(true);
    try {
      await adminSaveCategory({
        id: editingCatId ?? undefined,
        name: cleanName,
        slug: nextSlug,
        description: catDesc.trim(),
        bannerImageUrl: existingCat ? existingCat.bannerImageUrl : catBannerImage,
        bannerHeadline: existingCat
          ? existingCat.bannerHeadline || cleanName
          : catBannerHeadline.trim() || cleanName,
        bannerSubtext: existingCat
          ? existingCat.bannerSubtext
          : catBannerSubtext.trim() || catDesc.trim(),
        bannerVisible: existingCat ? existingCat.bannerVisible !== false : catBannerVisible,
        bannerDestinationType: existingCat
          ? (existingCat.bannerDestinationType ?? 'none')
          : catBannerDestType,
        bannerDestinationId: existingCat
          ? (existingCat.bannerDestinationId ?? '')
          : catBannerDestId,
        sortOrder: Number(catSort) > 0 ? Number(catSort) : maxOrder + 1,
      });
      await onRefreshStorefront();
      resetCategoryForm();
      notify(editingCatId ? `Category "${cleanName}" updated.` : `Category "${cleanName}" created.`);
    } catch (err) {
      setCatFormError(extractReadableError(err, 'Could not save category. Please try again.'));
    } finally {
      setSavingCat(false);
    }
  };

  const handleMoveCategory = async (cat: Category, direction: -1 | 1) => {
    const idx = sortedAdminCategories.findIndex((c) => c.id === cat.id);
    const swapTarget = sortedAdminCategories[idx + direction];
    if (idx < 0 || !swapTarget || reorderingCatId) return;
    setReorderingCatId(cat.id);
    try {
      await adminSwapCategoryOrder(cat, swapTarget);
      await onRefreshStorefront();
      notify(`Updated display order for "${cat.name}".`);
    } catch (err) {
      setErrorBanner(extractReadableError(err, 'Could not update category order.'));
    } finally {
      setReorderingCatId(null);
    }
  };

  const handleSafeDeleteCategory = async (cat: Category) => {
    const assignedCount = getCategoryAssignedCount(cat);
    if (assignedCount > 0) {
      setConfirmDeleteCatId(null);
      setErrorBanner(
        `Cannot delete "${cat.name}" because ${assignedCount} ${
          assignedCount === 1 ? 'product or deal is' : 'products or deals are'
        } assigned to it. Move or delete those items first.`,
      );
      return;
    }
    try {
      await adminDeleteCategory(cat.id);
      setConfirmDeleteCatId(null);
      if (editingCatId === cat.id) resetCategoryForm();
      await onRefreshStorefront();
      notify(`Category "${cat.name}" deleted.`);
    } catch (err) {
      setErrorBanner(extractReadableError(err, 'Could not delete category.'));
    }
  };

  const resetBannerForm = () => {
    setEditingBannerId(null);
    setBannerTitle('');
    setBannerDesc('');
    setBannerImageUrl('');
    setBannerPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setBannerImageDims('');
    setBannerImageWarning('');
    const defaultCatId = sortedAdminCategories[0]?.id ?? '';
    setBannerCategoryId(defaultCatId);
    setBannerDestType('category');
    setBannerDestId(defaultCatId);
    setBannerEnabled(true);
    setBannerFormError('');
    setInlineCatOpen(false);
    setInlineCatName('');
    setInlineCatError('');
  };

  const openEditBannerForm = (banner: PromotionalBanner) => {
    setEditingBannerId(banner.id);
    setBannerTitle(banner.title);
    setBannerDesc(banner.description);
    setBannerImageUrl(banner.imageUrl);
    setBannerPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setBannerImageDims('');
    setBannerImageWarning('');
    setBannerCategoryId(banner.categoryId || sortedAdminCategories[0]?.id || '');
    setBannerDestType(banner.destinationType ?? 'none');
    setBannerDestId(banner.destinationId ?? '');
    setBannerEnabled(banner.enabled !== false);
    setBannerFormError('');
    setInlineCatOpen(false);
    setInlineCatName('');
    setInlineCatError('');
    setBannerFormOpen(true);
  };

  const handleBannerImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBannerFormError('');
    setBannerImageWarning('');

    const validation = await validateBannerImageFile(file);
    if (!validation.valid) {
      setBannerFormError(validation.error || 'Please choose a valid banner image.');
      return;
    }

    if (validation.width && validation.height) {
      setBannerImageDims(`${validation.width} × ${validation.height} px`);
    }
    if (validation.warning) {
      setBannerImageWarning(validation.warning);
    }

    const previewObjectUrl = URL.createObjectURL(file);
    setBannerPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewObjectUrl;
    });
    setUploadingBannerImg(true);

    try {
      const uploadedUrl = await uploadAdminImage(file);
      setBannerImageUrl(uploadedUrl);
    } catch (err) {
      setBannerFormError(err instanceof Error ? err.message : 'Banner image upload failed.');
    } finally {
      setUploadingBannerImg(false);
      setBannerPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    }
  };

  const handleCreateInlineCategory = async () => {
    if (savingInlineCat) return;
    setInlineCatError('');
    const cleanName = inlineCatName.trim();
    if (cleanName.length < 2 || cleanName.length > 40) {
      setInlineCatError('Category name must be 2–40 characters.');
      return;
    }
    const duplicate = findDuplicateCategory(cleanName);
    if (duplicate) {
      setInlineCatError(`"${duplicate.name}" already exists.`);
      return;
    }
    setSavingInlineCat(true);
    try {
      const maxOrder = categories.reduce((max, c) => Math.max(max, Number(c.sortOrder) || 0), 0);
      const newCatId = await adminSaveCategory({
        name: cleanName,
        slug: slugify(cleanName) || 'category',
        description: '',
        bannerImageUrl: STUDIO_IMAGE_LIBRARY[0].url,
        bannerHeadline: cleanName,
        bannerSubtext: '',
        bannerVisible: true,
        bannerDestinationType: 'none',
        bannerDestinationId: '',
        sortOrder: maxOrder + 1,
      });
      await onRefreshStorefront();
      setBannerCategoryId(newCatId);
      if (bannerDestType === 'category') {
        setBannerDestId(newCatId);
      }
      setInlineCatName('');
      setInlineCatOpen(false);
      notify(`Category "${cleanName}" added and selected.`);
    } catch (err) {
      setInlineCatError(extractReadableError(err, 'Could not create category.'));
    } finally {
      setSavingInlineCat(false);
    }
  };

  const handleSaveBanner = async (e: FormEvent) => {
    e.preventDefault();
    if (savingBanner || uploadingBannerImg) return;
    setBannerFormError('');

    const cleanTitle = bannerTitle.trim();
    const cleanDesc = bannerDesc.trim();
    const cleanImage = bannerImageUrl.trim();

    if (cleanTitle.length < 2 || cleanTitle.length > 100) {
      setBannerFormError('Banner title must be between 2 and 100 characters.');
      return;
    }
    if (cleanDesc.length > 240) {
      setBannerFormError('Description must be 240 characters or fewer.');
      return;
    }
    if (!isSafeUrl(cleanImage)) {
      setBannerFormError('Please upload a valid banner image before saving.');
      return;
    }
    if (!bannerCategoryId) {
      setBannerFormError('Please select a category for this banner.');
      return;
    }
    if (bannerDestType !== 'none' && !bannerDestId) {
      setBannerFormError(`Please select a ${bannerDestType} destination or choose No Link.`);
      return;
    }

    setSavingBanner(true);
    try {
      const existingBanner = editingBannerId
        ? banners.find((b) => b.id === editingBannerId)
        : undefined;
      const maxSort = banners.reduce((max, b) => Math.max(max, Number(b.sortOrder) || 0), 0);
      await adminSaveBanner({
        id: editingBannerId ?? undefined,
        title: cleanTitle,
        description: cleanDesc,
        imageUrl: cleanImage,
        categoryId: bannerCategoryId,
        destinationType: bannerDestType,
        destinationId: bannerDestType === 'none' ? '' : bannerDestId,
        enabled: bannerEnabled,
        sortOrder: existingBanner ? existingBanner.sortOrder : maxSort + 1,
      });
      await onRefreshStorefront();
      resetBannerForm();
      setBannerFormOpen(false);
      notify(editingBannerId ? `Banner "${cleanTitle}" updated.` : `Banner "${cleanTitle}" added.`);
    } catch (err) {
      setBannerFormError(extractReadableError(err, 'Could not save banner. Please try again.'));
    } finally {
      setSavingBanner(false);
    }
  };

  const resetBranchForm = () => {
    setEditingBranchId(null);
    setBranchName('');
    setBranchCity('');
    setBranchAddress('');
    setBranchPhone('');
    setBranchEmail('');
    setBranchOpeningTime('12:00');
    setBranchClosingTime('01:00');
    setBranchOperatingDays([...OPERATING_DAYS_OPTIONS]);
    setBranchImageUrl('');
    setBranchMapsUrl('');
    setBranchPrimary(false);
    setBranchIsActive(true);
    setBranchPriority(String(branches.length + 1));
    setBranchDeliveryEnabled(true);
    setBranchEstimatedMins('30');
    setBranchLat('');
    setBranchLng('');
    setBranchZones([]);
    setBranchDisabledProductIds([]);
    setNewAreaInput('');
    setNewAreaFeeInput('');
    setAreaWarning('');
  };

  const toggleOperatingDay = (day: string) => {
    setBranchOperatingDays((prev) => {
      if (prev.includes(day)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== day);
      }
      return OPERATING_DAYS_OPTIONS.filter((d) => d === day || prev.includes(d));
    });
  };

  const addDeliveryAreasInput = (rawNames: string, explicitFee?: number): boolean => {
    const tokens = rawNames
      .split(',')
      .map((s) => normalizeAreaDisplay(s))
      .filter((s) => s.length > 0);
    if (tokens.length === 0) return false;

    const validParts = tokens.filter((s) => !isDisallowedLocationLabel(s));
    const invalidParts = tokens.filter((s) => isDisallowedLocationLabel(s));

    const parsedFee = newAreaFeeInput.trim() !== '' ? Number(newAreaFeeInput) : NaN;
    const feeVal =
      typeof explicitFee === 'number' && Number.isFinite(explicitFee) && explicitFee >= 0
        ? explicitFee
        : Number.isFinite(parsedFee) && parsedFee >= 0
          ? parsedFee
          : Math.max(0, Number(settings.deliveryFee) || 0);

    const existingMap = new Map<string, string>();
    for (const z of branchZones) {
      const k = normalizeAreaKey(z.name);
      if (k && !existingMap.has(k)) {
        existingMap.set(k, z.name);
      }
    }

    const duplicateMessages: string[] = [];
    const addedZones: DeliveryZone[] = [];
    let limitReached = false;

    for (const name of validParts) {
      const key = normalizeAreaKey(name);
      if (!key) continue;
      if (existingMap.has(key)) {
        const existingName = existingMap.get(key) ?? name;
        duplicateMessages.push(
          existingName.toLowerCase() === name.toLowerCase()
            ? `"${name}"`
            : `"${name}" (matches "${existingName}")`,
        );
        continue;
      }
      if (branchZones.length + addedZones.length >= 40) {
        limitReached = true;
        break;
      }
      existingMap.set(key, name);
      addedZones.push({
        id: generateDocId('zone'),
        name,
        deliveryFee: feeVal,
        enabled: true,
      });
    }

    if (addedZones.length > 0) {
      setBranchZones((prev) => {
        const next = [...prev];
        const prevKeys = new Set(prev.map((z) => normalizeAreaKey(z.name)));
        for (const zone of addedZones) {
          const k = normalizeAreaKey(zone.name);
          if (!k || prevKeys.has(k) || next.length >= 40) continue;
          prevKeys.add(k);
          next.push(zone);
        }
        return next;
      });
    }

    if (duplicateMessages.length > 0) {
      setAreaWarning(
        duplicateMessages.length === 1
          ? `Delivery area ${duplicateMessages[0]} already exists in this branch.`
          : `These delivery areas already exist in this branch: ${duplicateMessages.join(', ')}.`,
      );
    } else if (invalidParts.length > 0) {
      setAreaWarning(
        `Invalid or unsupported area name (${invalidParts.join(', ')}). Enter a valid neighborhood or town.`,
      );
    } else if (limitReached) {
      setAreaWarning('Maximum of 40 delivery areas per branch reached.');
    } else {
      setAreaWarning('');
    }

    return addedZones.length > 0;
  };

  const updateDeliveryZone = (zoneId: string, patch: Partial<DeliveryZone>) => {
    setBranchZones((prev) => {
      const next = prev.map((z) => (z.id === zoneId ? { ...z, ...patch } : z));
      if (patch.name !== undefined) {
        const counts = new Map<string, number>();
        for (const z of next) {
          const k = normalizeAreaKey(z.name);
          if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        const edited = next.find((z) => z.id === zoneId);
        const editedKey = edited ? normalizeAreaKey(edited.name) : '';
        if (editedKey && (counts.get(editedKey) ?? 0) > 1) {
          setAreaWarning(
            `Delivery area "${normalizeAreaDisplay(edited?.name ?? '')}" duplicates another area in this branch. Remove or rename one before saving.`,
          );
        } else {
          const hasAnyDup = Array.from(counts.values()).some((c) => c > 1);
          if (!hasAnyDup) setAreaWarning('');
        }
      }
      return next;
    });
  };

  const removeDeliveryZone = (zoneId: string) => {
    setBranchZones((prev) => {
      const next = prev.filter((z) => z.id !== zoneId);
      const counts = new Map<string, number>();
      for (const z of next) {
        const k = normalizeAreaKey(z.name);
        if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
      }
      const hasAnyDup = Array.from(counts.values()).some((c) => c > 1);
      if (!hasAnyDup) setAreaWarning('');
      return next;
    });
  };

  const handleSaveBranch = async (e: FormEvent) => {
    e.preventDefault();
    if (!isSafeUrl(branchMapsUrl)) {
      setErrorBanner('Maps URL must start with https:// or http://.');
      return;
    }
    if (branchImageUrl.trim() && !isSafeUrl(branchImageUrl)) {
      setErrorBanner('Branch image/logo must be a valid URL or uploaded asset path.');
      return;
    }
    if (isDisallowedLocationLabel(branchCity)) {
      setErrorBanner('Please select a valid Pakistani city for this branch.');
      return;
    }

    const seenKeys = new Map<string, string>();
    for (const z of branchZones) {
      const cleanName = normalizeAreaDisplay(z.name);
      if (!cleanName) continue;
      if (isDisallowedLocationLabel(cleanName)) {
        setAreaWarning(`"${cleanName}" is not a valid delivery area name.`);
        setErrorBanner(`Invalid delivery area name: "${cleanName}".`);
        return;
      }
      const key = normalizeAreaKey(cleanName);
      if (seenKeys.has(key)) {
        const existingName = seenKeys.get(key) ?? cleanName;
        const dupMsg = `Duplicate delivery area "${cleanName}" matches "${existingName}". Each area can only appear once per branch.`;
        setAreaWarning(dupMsg);
        setErrorBanner(dupMsg);
        return;
      }
      seenKeys.set(key, cleanName);
    }

    const cleanZones = branchZones
      .map((z) => ({
        ...z,
        name: normalizeAreaDisplay(z.name),
        deliveryFee: Math.max(0, Number(z.deliveryFee) || 0),
      }))
      .filter((z) => z.name.length > 0 && !isDisallowedLocationLabel(z.name));
    const activeZones = cleanZones.filter((z) => z.enabled !== false);
    const areaDeliveryFees: Record<string, number> = {};
    for (const z of activeZones) {
      areaDeliveryFees[z.name] = z.deliveryFee;
    }
    const parsedLat = branchLat.trim() ? Number(branchLat) : undefined;
    const parsedLng = branchLng.trim() ? Number(branchLng) : undefined;
    if (
      (branchLat.trim() && !Number.isFinite(parsedLat)) ||
      (branchLng.trim() && !Number.isFinite(parsedLng))
    ) {
      setErrorBanner('Latitude and Longitude must be valid decimal coordinates.');
      return;
    }

    const formattedHours = formatBranchHoursSummary(
      branchOpeningTime,
      branchClosingTime,
      branchOperatingDays,
    );

    try {
      await adminSaveBranch({
        id: editingBranchId ?? undefined,
        name: branchName,
        city: branchCity,
        address: branchAddress,
        phone: branchPhone,
        email: branchEmail,
        openingTime: branchOpeningTime,
        closingTime: branchClosingTime,
        operatingDays: branchOperatingDays,
        hours: formattedHours,
        imageUrl: branchImageUrl.trim(),
        mapsUrl: branchMapsUrl,
        isPrimary: branchPrimary,
        isActive: branchIsActive,
        priority: Math.max(1, Math.min(100, Number(branchPriority) || 1)),
        deliveryEnabled: branchDeliveryEnabled,
        deliveryAreas: activeZones.map((z) => z.name),
        areaDeliveryFees,
        deliveryZones: cleanZones,
        estimatedDeliveryMins: Math.max(
          5,
          Math.min(180, Number(branchEstimatedMins) || 30),
        ),
        lat: parsedLat,
        lng: parsedLng,
        disabledProductIds: branchDisabledProductIds,
      });
      await onRefreshStorefront();
      resetBranchForm();
      notify(editingBranchId ? 'Branch and delivery zones updated.' : 'New branch added.');
    } catch (err) {
      setErrorBanner(
        extractReadableError(err, 'Could not save branch. Check all required fields.'),
      );
    }
  };

  const handleToggleBranchActiveState = async (branch: Branch) => {
    const nextActive = branch.isActive === false;
    try {
      await adminToggleBranchActive(branch.id, nextActive);
      await onRefreshStorefront();
      notify(`${branch.name} is now ${nextActive ? 'Enabled' : 'Disabled'}.`);
    } catch {
      setErrorBanner('Could not update branch status.');
    }
  };

  const handleToggleBranchProductAvailability = async (
    branch: Branch,
    product: Pizza,
  ) => {
    const currentDisabled = branch.disabledProductIds ?? [];
    const currentlyDisabled = currentDisabled.includes(product.id);
    const nextDisabled = currentlyDisabled
      ? currentDisabled.filter((id) => id !== product.id)
      : [...currentDisabled, product.id];
    try {
      await adminSaveBranchDisabledProducts(branch.id, nextDisabled);
      await onRefreshStorefront();
      notify(
        `${product.name} ${currentlyDisabled ? 'enabled' : 'disabled'} at ${branch.name}.`,
      );
    } catch {
      setErrorBanner('Could not update branch product availability.');
    }
  };

  const handleSaveOffer = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminSaveOffer({
        id: editingOfferId ?? undefined,
        title: offerTitle,
        subtitle: offerSubtitle,
        promoCode: offerPromo.toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
        discountText: offerDiscount,
        discountPercent: Math.max(0, Math.min(80, Number(offerDiscountPercent) || 0)),
        isActive: offerActive,
      });
      await onRefreshStorefront();
      setEditingOfferId(null);
      setOfferTitle('');
      setOfferSubtitle('');
      setOfferPromo('');
      setOfferDiscount('');
      setOfferDiscountPercent('0');
      setOfferActive(true);
      notify(editingOfferId ? 'Offer updated.' : 'Offer created.');
    } catch {
      setErrorBanner('Could not save offer.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (settingsDraft.logoUrl && !isSafeUrl(settingsDraft.logoUrl)) {
      setErrorBanner('Logo URL must be a valid http(s) URL or uploaded image.');
      return;
    }
    try {
      await adminSaveSettings(settingsDraft);
      await onRefreshStorefront();
      notify('Brand, hero slides & pricing settings saved.');
    } catch {
      setErrorBanner('Failed to save brand settings.');
    }
  };

  const updateHeroSlide = (idx: number, patch: Partial<HeroSlide>) => {
    setSettingsDraft((prev) => {
      const slides = [...(prev.heroSlides ?? DEFAULT_HERO_SLIDES)];
      slides[idx] = { ...slides[idx], ...patch };
      return { ...prev, heroSlides: slides };
    });
  };

  if (!authReady || checkingRole) {
    return (
      <div className="min-h-[70vh] bg-zinc-50 flex items-center justify-center px-6">
        <p className="text-sm text-zinc-600">Verifying administrator session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[75vh] bg-zinc-950 text-white flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-8 space-y-6">
          <div className="w-11 h-11 rounded-lg bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-500">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="text-xs uppercase tracking-[0.2em] text-red-500 font-semibold font-sans">
              Protected Console
            </p>
            <h1 className="font-display text-3xl font-semibold text-white">
              Admin Sign In
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Sign in with your authorized administrator Google account to
              manage menu categories, deals, prices, branches, and branding.
            </p>
          </div>

          {errorBanner && (
            <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-xs text-red-200">
              {errorBanner}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="w-full py-3 px-5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg transition-colors min-h-[44px]"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[75vh] bg-zinc-950 text-white flex items-center justify-center px-4 py-20">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-8 space-y-5">
          <div className="w-11 h-11 rounded-lg bg-red-600/15 border border-red-600/30 flex items-center justify-center text-red-500">
            <ShieldAlert className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-white">
              Admin Access Restricted
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Signed in as <span className="text-white font-medium">{user.email}</span>.
              This account does not have administrator privileges for{' '}
              {settings.brandName}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void logOut()}
            className="inline-flex items-center gap-2 px-5 py-2.5 border border-zinc-700 hover:border-white text-sm font-semibold rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-50 min-h-screen w-full min-w-0">
      {/* Top Admin Header */}
      <div className="bg-zinc-950 text-white border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
          <div className="min-w-0">
            <p className="text-xs text-zinc-400">
              Operations / {settings.brandName} Management
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-1">
              Restaurant Admin Console
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span className="text-xs text-zinc-400 break-all sm:break-normal">{user.email}</span>
            <button
              type="button"
              onClick={() => void loadProtectedAdminData()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-700 hover:border-zinc-500 text-xs font-semibold rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void logOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-800 hover:bg-red-700 text-xs font-semibold rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 w-full min-w-0">
        {(!isLiveSeeded || categories.length === 0) && (
          <div className="bg-white border border-zinc-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
            <div className="flex items-start gap-3 min-w-0">
              <Database className="w-5 h-5 text-red-600 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-zinc-950">
                  {isLiveSeeded
                    ? 'Sync Complete Menu, Drinks & Small/Medium/Large Deals Catalog'
                    : 'Initialize Live Storefront Catalog'}
                </h2>
                <p className="text-xs text-zinc-600 mt-0.5">
                  Save all categories (including Drinks, Fries, Sandwiches, Small/Medium/Large Deals, Pasta, Burgers &amp; Pizzas), branches with area fees, and default brand settings into Firestore.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDatabase()}
              className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {seeding ? 'Syncing...' : isLiveSeeded ? 'Sync Complete Catalog' : 'Initialize Database'}
            </button>
          </div>
        )}

        {feedback && (
          <div className="p-3.5 bg-zinc-950 text-white rounded-lg text-sm flex items-center gap-2 min-w-0">
            <Check className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{feedback}</span>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-sm min-w-0 break-words"
          >
            {errorBanner}
          </div>
        )}

        {/* Admin Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-5 min-w-0">
            <p className="text-xs text-zinc-500">Total Orders</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {orders.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5 min-w-0">
            <p className="text-xs text-zinc-500">Menu &amp; Deals</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {pizzas.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5 min-w-0">
            <p className="text-xs text-zinc-500">Categories</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-zinc-950 mt-1">
              {categories.length}
            </p>
          </div>
          <div className="bg-white border border-zinc-200 rounded-xl p-5 min-w-0">
            <p className="text-xs text-zinc-500">Unread Inquiries</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-red-700 mt-1">
              {messages.filter((m) => m.status === 'unread').length}
            </p>
          </div>
        </div>

        {/* Workspace Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-3 min-w-0 bg-white border border-zinc-200 rounded-xl p-3 space-y-1">
            {(
              [
                ['orders', 'Customer Orders'],
                ['pizzas', 'Menu, Deals & Customizer'],
                ['categories', 'Categories & Banners'],
                ['branches', 'Branches & Area Fees'],
                ['offers', 'Offers & Inquiries'],
                ['settings', 'Brand, Logo & Hero Slides'],
              ] as [AdminTab, string][]
            ).map(([tab, label]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? 'bg-zinc-950 text-white'
                    : 'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950'
                }`}
              >
                {label}
              </button>
            ))}
          </aside>

          <div className="lg:col-span-9 min-w-0 w-full space-y-6">
            {/* ORDERS TAB */}
            {activeTab === 'orders' && (
              <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    Customer Orders
                  </h2>
                  <div className="flex flex-wrap gap-2 w-full sm:w-auto min-w-0">
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order # or customer..."
                      className="w-full sm:w-56 min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                    />
                    <select
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                      className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                    >
                      <option value="all">All Statuses</option>
                      {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {loadingAdminData ? (
                  <p className="text-sm text-zinc-500 py-8">Loading orders...</p>
                ) : filteredOrders.length === 0 ? (
                  <div className="py-12 text-center border border-dashed border-zinc-300 rounded-lg">
                    <p className="text-sm text-zinc-600">
                      No customer orders match your current filter yet.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-200">
                    {filteredOrders.map((order) => (
                      <div
                        key={order.id}
                        className="py-5 flex flex-col md:flex-row md:items-start justify-between gap-4 min-w-0"
                      >
                        <div className="space-y-1.5 flex-1 min-w-0 break-words">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                            <span className="font-mono font-semibold text-zinc-950">
                              {order.orderNumber}
                            </span>
                            <span>&middot;</span>
                            <span>{order.branchName}</span>
                            <span>&middot;</span>
                            <span className="uppercase">{order.channel}</span>
                            <span>&middot;</span>
                            <span
                              className={
                                order.phoneVerified
                                  ? 'text-red-700 font-semibold'
                                  : 'text-zinc-500 font-semibold'
                              }
                            >
                              {order.phoneVerified
                                ? `Phone Verified (${
                                    order.phoneVerificationChannel === 'whatsapp'
                                      ? 'WhatsApp OTP'
                                      : 'SMS OTP'
                                  })`
                                : 'Phone Unverified'}
                            </span>
                            {order.serverVerified && (
                              <>
                                <span>&middot;</span>
                                <span className="text-zinc-950 font-semibold">
                                  Order Price Verified
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-zinc-950">
                            {order.customerName} &middot;{' '}
                            <span className="font-mono tabular-nums font-normal text-zinc-600">
                              {order.customerPhone}
                            </span>
                          </p>
                          <p className="text-xs text-zinc-500">
                            {order.customerEmail ? (
                              <>
                                Verified Email:{' '}
                                <span className="text-zinc-800 font-medium">
                                  {order.customerEmail}
                                </span>{' '}
                                &middot;{' '}
                              </>
                            ) : null}
                            Account ID:{' '}
                            <span className="font-mono text-zinc-700">
                              {order.customerAccountId || order.userId || 'guest'}
                            </span>
                            {order.phoneVerificationProof ? (
                              <>
                                {' '}
                                &middot; Proof:{' '}
                                <span className="font-mono text-zinc-700">
                                  {order.phoneVerificationProof.slice(0, 12)}
                                </span>
                              </>
                            ) : null}
                          </p>
                          <p className="text-xs text-zinc-600">
                            {order.area ? `${order.area}, ${order.city} — ` : ''}
                            {order.deliveryAddress}
                          </p>
                          <div className="pt-1 space-y-1">
                            {order.items.map((item, idx) => (
                              <p key={`${item.pizzaId}-${idx}`} className="text-xs text-zinc-700">
                                <strong>
                                  {item.quantity}x {item.name}
                                </strong>
                                {item.customizationSummary
                                  ? ` (${item.customizationSummary})`
                                  : ''}{' '}
                                &mdash;{' '}
                                <span className="font-mono tabular-nums">
                                  {formatCurrency(item.lineTotal, settings.currencySymbol)}
                                </span>
                              </p>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between md:justify-end gap-4 shrink-0 max-w-full">
                          <div className="text-left md:text-right">
                            <span className="font-mono tabular-nums text-base font-semibold text-zinc-950 block">
                              {formatCurrency(order.totalAmount, settings.currencySymbol)}
                            </span>
                            <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
                              Deliv: {formatCurrency(order.deliveryFee, settings.currencySymbol)}
                            </span>
                          </div>
                          <select
                            aria-label={`Status for order ${order.orderNumber}`}
                            value={order.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                order.id,
                                e.target.value as OrderStatus,
                              )
                            }
                            className="max-w-full min-w-0 px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                          >
                            {Object.entries(ORDER_STATUS_LABELS).map(([val, label]) => (
                              <option key={val} value={val}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* MENU & DEALS TAB */}
            {activeTab === 'pizzas' && (
              <div className="min-w-0 w-full space-y-6">
                <form
                  onSubmit={handleSavePizza}
                  noValidate
                  className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-6"
                >
                  {/* Header & Quick Presets */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200 min-w-0">
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl font-semibold text-zinc-950">
                        {editingPizzaId
                          ? 'Edit Product, Drink or Deal'
                          : 'Add Product, Drink or Deal'}
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Fields adapt automatically based on the selected category, item type, and customization setting.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={handleStartDrinkPreset}
                        className="px-3 py-1.5 text-xs font-semibold border border-zinc-300 rounded-lg hover:border-red-600 hover:text-red-700 bg-white transition-colors"
                      >
                        + Drink Preset
                      </button>
                      <button
                        type="button"
                        onClick={handleStartDealPreset}
                        className="px-3 py-1.5 text-xs font-semibold border border-zinc-300 rounded-lg hover:border-red-600 hover:text-red-700 bg-white transition-colors"
                      >
                        + Deal Preset
                      </button>
                      {editingPizzaId && (
                        <button
                          type="button"
                          onClick={resetPizzaForm}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 bg-red-50 rounded-lg hover:bg-red-100"
                        >
                          Cancel Edit
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Section 1: Basic Details & Item Type */}
                  <div className="space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        1. Basic Details &amp; Item Type
                      </p>
                      <span className="text-xs font-medium text-zinc-600">
                        {isDrinkCategory
                          ? 'Drink Mode'
                          : pizzaItemType === 'pizza'
                            ? 'Pizza Mode'
                            : pizzaItemType === 'deal'
                              ? 'Combo / Feast Deal Mode'
                              : 'Standard Item Mode'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-name"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          {isDrinkCategory
                            ? 'Drink Name *'
                            : pizzaItemType === 'deal'
                              ? 'Deal Name *'
                              : pizzaItemType === 'pizza'
                                ? 'Pizza Name *'
                                : 'Product Name *'}
                        </label>
                        <input
                          id="admin-pizza-name"
                          type="text"
                          maxLength={80}
                          value={pizzaName}
                          onChange={(e) => {
                            setPizzaName(e.target.value);
                            setPizzaFieldErrors((prev) => ({ ...prev, name: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          placeholder={
                            isDrinkCategory
                              ? 'e.g. Pepsi 500ml, Mint Margarita, Mineral Water'
                              : pizzaItemType === 'deal'
                                ? 'e.g. Family Deal 1'
                                : pizzaItemType === 'pizza'
                                  ? 'e.g. Margherita Classica'
                                  : 'e.g. Baked Chicken Alfredo Pasta'
                          }
                          className={`w-full min-w-0 px-3 py-2 text-sm border rounded-lg focus:outline-none ${
                            pizzaFieldErrors.name
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-zinc-300 focus:border-zinc-950'
                          }`}
                        />
                        {pizzaFieldErrors.name && (
                          <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                            {pizzaFieldErrors.name}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-category"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Category *
                        </label>
                        <select
                          id="admin-pizza-category"
                          value={pizzaCategoryId}
                          onChange={(e) => {
                            handlePizzaCategoryChange(e.target.value);
                            setPizzaFieldErrors((prev) => ({ ...prev, categoryId: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          className={`w-full min-w-0 max-w-full px-3 py-2 text-sm border rounded-lg bg-white focus:outline-none ${
                            pizzaFieldErrors.categoryId
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-zinc-300 focus:border-zinc-950'
                          }`}
                        >
                          {[...categories]
                            .sort((a, b) => a.sortOrder - b.sortOrder)
                            .map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                        </select>
                        {pizzaFieldErrors.categoryId && (
                          <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                            {pizzaFieldErrors.categoryId}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-itemtype"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Item Type *
                        </label>
                        <select
                          id="admin-pizza-itemtype"
                          value={isDrinkCategory ? 'item' : pizzaItemType}
                          onChange={(e) => {
                            handlePizzaItemTypeChange(e.target.value as MenuItemType);
                            setPizzaFieldErrors((prev) => ({ ...prev, itemType: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          className="w-full min-w-0 max-w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                        >
                          <option value="item">
                            {isDrinkCategory
                              ? 'Drink / Beverage (Item)'
                              : 'Item (Salad / Pasta / Burger / Drink / Dessert)'}
                          </option>
                          <option value="pizza">Pizza</option>
                          <option value="deal">Combo / Feast Deal</option>
                        </select>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="admin-pizza-desc"
                        className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                      >
                        {isDrinkCategory ? 'Drink Description *' : 'Description *'}
                      </label>
                      <textarea
                        id="admin-pizza-desc"
                        rows={2}
                        maxLength={400}
                        value={pizzaDesc}
                        onChange={(e) => {
                          setPizzaDesc(e.target.value);
                          setPizzaFieldErrors((prev) => ({ ...prev, description: undefined }));
                          setPizzaFormError('');
                          setPizzaFormSuccess('');
                        }}
                        placeholder={
                          isDrinkCategory
                            ? 'e.g. Chilled 500ml Pepsi bottle served ice-cold.'
                            : pizzaItemType === 'deal'
                              ? 'Complete description of included pizzas, sides, and beverages...'
                              : 'Complete description of ingredients, preparation, and serving style...'
                        }
                        className={`w-full min-w-0 px-3 py-2 text-sm border rounded-lg focus:outline-none ${
                          pizzaFieldErrors.description
                            ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                            : 'border-zinc-300 focus:border-zinc-950'
                        }`}
                      />
                      {pizzaFieldErrors.description && (
                        <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                          {pizzaFieldErrors.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Section 2: Pricing, Availability & Customization Toggle */}
                  <div className="pt-5 border-t border-zinc-200 space-y-4 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      2. Pricing, Availability &amp; Display Flags
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-price"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Price ({settings.currencySymbol}) *
                        </label>
                        <input
                          id="admin-pizza-price"
                          type="number"
                          step="1"
                          min="1"
                          value={pizzaPrice}
                          onChange={(e) => {
                            setPizzaPrice(e.target.value);
                            setPizzaFieldErrors((prev) => ({ ...prev, price: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          className={`w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${
                            pizzaFieldErrors.price
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-zinc-300 focus:border-zinc-950'
                          }`}
                        />
                        {pizzaFieldErrors.price && (
                          <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                            {pizzaFieldErrors.price}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-discount"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Discount Price ({settings.currencySymbol})
                        </label>
                        <input
                          id="admin-pizza-discount"
                          type="number"
                          step="1"
                          min="0"
                          value={pizzaDiscountPrice}
                          onChange={(e) => {
                            setPizzaDiscountPrice(e.target.value);
                            setPizzaFieldErrors((prev) => ({ ...prev, discountPrice: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          placeholder="Optional promo price"
                          className={`w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${
                            pizzaFieldErrors.discountPrice
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-zinc-300 focus:border-zinc-950'
                          }`}
                        />
                        {pizzaFieldErrors.discountPrice && (
                          <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                            {pizzaFieldErrors.discountPrice}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <label
                          htmlFor="admin-pizza-prep"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          {isDrinkCategory ? 'Chilling / Prep (min)' : 'Prep Time (min)'}
                        </label>
                        <input
                          id="admin-pizza-prep"
                          type="number"
                          min="1"
                          max="120"
                          value={pizzaPrep}
                          onChange={(e) => {
                            setPizzaPrep(e.target.value);
                            setPizzaFieldErrors((prev) => ({ ...prev, prepTimeMinutes: undefined }));
                            setPizzaFormError('');
                            setPizzaFormSuccess('');
                          }}
                          className={`w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border rounded-lg focus:outline-none ${
                            pizzaFieldErrors.prepTimeMinutes
                              ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                              : 'border-zinc-300 focus:border-zinc-950'
                          }`}
                        />
                        {pizzaFieldErrors.prepTimeMinutes && (
                          <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                            {pizzaFieldErrors.prepTimeMinutes}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                      <label className="min-w-0 flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 cursor-pointer hover:border-zinc-400">
                        <input
                          type="checkbox"
                          checked={pizzaAvailable}
                          onChange={(e) => setPizzaAvailable(e.target.checked)}
                          className="w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                        />
                        <span className="font-medium text-zinc-800 min-w-0">Enabled / Available</span>
                      </label>

                      <label className="min-w-0 flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 cursor-pointer hover:border-zinc-400">
                        <input
                          type="checkbox"
                          checked={pizzaFeatured}
                          onChange={(e) => setPizzaFeatured(e.target.checked)}
                          className="w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                        />
                        <span className="font-medium text-zinc-800 min-w-0">Featured on Home</span>
                      </label>

                      <label className="min-w-0 flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 cursor-pointer hover:border-zinc-400">
                        <input
                          type="checkbox"
                          checked={pizzaBestSeller}
                          onChange={(e) => setPizzaBestSeller(e.target.checked)}
                          className="w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                        />
                        <span className="font-medium text-zinc-800 min-w-0">Best Seller</span>
                      </label>

                      <label
                        htmlFor="admin-pizza-customizable"
                        className="min-w-0 flex items-center gap-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 cursor-pointer hover:border-zinc-400"
                      >
                        <input
                          id="admin-pizza-customizable"
                          name="customizable"
                          type="checkbox"
                          checked={Boolean(pizzaCustomizable)}
                          onChange={(e) => handleTogglePizzaCustomizable(e.target.checked)}
                          className="w-4 h-4 shrink-0 accent-red-600 cursor-pointer"
                        />
                        <span className="font-medium text-zinc-800 min-w-0">Allow Customization</span>
                      </label>
                    </div>
                  </div>

                  {/* Section 3: Product Image & Live Preview */}
                  <div className="pt-5 border-t border-zinc-200 space-y-3 min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                      3. {isDrinkCategory ? 'Drink Image & Live Preview' : 'Product Image & Live Preview'}
                    </p>
                    <ImageFieldWithUpload
                      label={isDrinkCategory ? 'Drink Image *' : 'Product / Deal Image *'}
                      inputId="admin-pizza-image"
                      value={pizzaImageUrl}
                      externalError={pizzaFieldErrors.imageUrl}
                      onChange={(url) => {
                        setPizzaImageUrl(url);
                        setPizzaFieldErrors((prev) => ({ ...prev, imageUrl: undefined }));
                        setPizzaFormError('');
                      }}
                      onUploadError={(msg) => {
                        setPizzaFieldErrors((prev) => ({ ...prev, imageUrl: msg }));
                        setErrorBanner(msg);
                      }}
                      onUploadingChange={setUploadingPizzaImage}
                      required
                    />
                  </div>

                  {/* Section 4: Dynamic Customization / Deal Options (Hidden immediately when Allow Customization is OFF) */}
                  {pizzaCustomizable && (
                    <div className="pt-5 border-t border-zinc-200 space-y-5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <SlidersHorizontal
                            className="w-4 h-4 text-red-600 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-zinc-950">
                              {isDrinkCategory
                                ? 'Drink Serving Variants (Optional)'
                                : pizzaItemType === 'deal'
                                  ? 'Combo / Feast Deal Configuration'
                                  : pizzaItemType === 'pizza'
                                    ? 'Pizza Customization Options'
                                    : 'Product Variants & Add-Ons'}
                            </h3>
                            <p className="text-xs text-zinc-500">
                              {isDrinkCategory
                                ? 'Add bottle/can volume variants if needed. Pizza and deal customization options are excluded for drinks.'
                                : pizzaItemType === 'deal'
                                  ? 'Configure included items, pizza flavor slots, deal sizes, crusts, toppings, additional food items, and drink choices.'
                                  : pizzaItemType === 'pizza'
                                    ? 'Configure pizza sizes, crust choices, extra toppings, and optional dips or sides.'
                                    : 'Configure optional portion sizes and add-on dips or sides for this menu item.'}
                            </p>
                          </div>
                        </div>

                        {pizzaItemType === 'deal' && !isDrinkCategory && (
                          <button
                            type="button"
                            onClick={() => {
                              setPizzaSlots((prev) => (Number(prev) > 0 ? prev : '2'));
                              setAvailableFlavorsText(DEFAULT_PIZZA_FLAVORS.join(', '));
                              setSizeOptions(DEFAULT_DEAL_SIZES);
                              setCrustOptions(DEFAULT_CRUSTS);
                              setToppingOptions(DEFAULT_TOPPINGS);
                              setAddonOptions(DEFAULT_ADDONS);
                              setDrinkOptionsText(DEFAULT_DRINKS.join(', '));
                            }}
                            className="px-3 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg hover:border-zinc-950 bg-white"
                          >
                            Load Deal Preset
                          </button>
                        )}

                        {pizzaItemType === 'pizza' && !isDrinkCategory && (
                          <button
                            type="button"
                            onClick={() => {
                              setSizeOptions(DEFAULT_PIZZA_SIZES);
                              setCrustOptions(DEFAULT_CRUSTS);
                              setToppingOptions(DEFAULT_TOPPINGS);
                              setAddonOptions(DEFAULT_ADDONS);
                            }}
                            className="px-3 py-1.5 text-xs font-medium border border-zinc-300 rounded-lg hover:border-zinc-950 bg-white"
                          >
                            Load Pizza Preset
                          </button>
                        )}
                      </div>

                      {/* Drink Mode (Item + Drinks Category): simple size variants only, NO pizza/deal options */}
                      {isDrinkCategory && (
                        <div className="grid grid-cols-1 gap-4">
                          <OptionListEditor
                            key="drink-sizes"
                            title="Drink Serving Sizes (e.g. 345ml Can, 500ml Bottle, 1.5L)"
                            options={sizeOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setSizeOptions}
                            defaultLabelPrefix="New Serving Size"
                            maxItems={10}
                          />
                        </div>
                      )}

                      {/* Standard Item Mode (Non-Drink Item): Sizes / Portions & Add-Ons only */}
                      {!isDrinkCategory && pizzaItemType === 'item' && (
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                          <OptionListEditor
                            key="item-sizes"
                            title="Portion / Size Options"
                            options={sizeOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setSizeOptions}
                            defaultLabelPrefix="New Portion"
                            maxItems={10}
                          />
                          <OptionListEditor
                            key="item-addons"
                            title="Optional Add-Ons & Sides"
                            options={addonOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setAddonOptions}
                            defaultLabelPrefix="New Side"
                            maxItems={20}
                          />
                        </div>
                      )}

                      {/* Pizza Mode: Pizza Sizes, Crusts, Toppings & Optional Dips/Sides */}
                      {!isDrinkCategory && pizzaItemType === 'pizza' && (
                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                          <OptionListEditor
                            key="pizza-sizes"
                            title="Pizza Sizes"
                            options={sizeOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setSizeOptions}
                            defaultLabelPrefix="New Size"
                            maxItems={10}
                          />
                          <OptionListEditor
                            key="pizza-crusts"
                            title="Crust Options"
                            options={crustOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setCrustOptions}
                            defaultLabelPrefix="New Crust"
                            maxItems={10}
                          />
                          <OptionListEditor
                            key="pizza-toppings"
                            title="Extra Toppings"
                            options={toppingOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setToppingOptions}
                            defaultLabelPrefix="New Topping"
                            maxItems={20}
                          />
                          <OptionListEditor
                            key="pizza-addons"
                            title="Optional Dips & Sides"
                            options={addonOptions}
                            currencySymbol={settings.currencySymbol}
                            onChange={setAddonOptions}
                            defaultLabelPrefix="New Dip / Side"
                            maxItems={20}
                          />
                        </div>
                      )}

                      {/* Combo / Feast Deal Mode: Full Deal Configuration */}
                      {!isDrinkCategory && pizzaItemType === 'deal' && (
                        <div className="space-y-4 min-w-0">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="min-w-0">
                              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                                Included Items (One Per Line)
                              </label>
                              <textarea
                                rows={3}
                                value={includedItemsText}
                                onChange={(e) => setIncludedItemsText(e.target.value)}
                                placeholder={
                                  '2 Large Wood-Fired Pizzas\n6 Crispy Wings\n1.5L Cold Drink'
                                }
                                className="w-full min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                              />
                            </div>

                            <div className="space-y-3 min-w-0">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                                    Pizza Flavor Slots
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    max="6"
                                    value={pizzaSlots}
                                    onChange={(e) => {
                                      setPizzaSlots(e.target.value);
                                      setPizzaFieldErrors((prev) => ({
                                        ...prev,
                                        pizzaSlots: undefined,
                                      }));
                                    }}
                                    className={`w-full min-w-0 px-3 py-2 text-xs font-mono border rounded-lg focus:outline-none ${
                                      pizzaFieldErrors.pizzaSlots
                                        ? 'border-red-500 bg-red-50/30 focus:border-red-600'
                                        : 'border-zinc-300 focus:border-zinc-950'
                                    }`}
                                  />
                                  {pizzaFieldErrors.pizzaSlots && (
                                    <p role="alert" className="mt-1 text-xs text-red-700 font-medium">
                                      {pizzaFieldErrors.pizzaSlots}
                                    </p>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                                    Drink Options (Comma Separated)
                                  </label>
                                  <input
                                    type="text"
                                    value={drinkOptionsText}
                                    onChange={(e) => setDrinkOptionsText(e.target.value)}
                                    placeholder="1.5L Cola, Mint Margarita..."
                                    className="w-full min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                                  />
                                </div>
                              </div>

                              <div className="min-w-0">
                                <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                                  Available Pizza Flavors (Comma Separated)
                                </label>
                                <input
                                  type="text"
                                  value={availableFlavorsText}
                                  onChange={(e) => setAvailableFlavorsText(e.target.value)}
                                  placeholder="Margherita Classica, Diavola, Tikka..."
                                  className="w-full min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 min-w-0">
                            <OptionListEditor
                              key="deal-sizes"
                              title="Deal Sizes / Upgrades"
                              options={sizeOptions}
                              currencySymbol={settings.currencySymbol}
                              onChange={setSizeOptions}
                              defaultLabelPrefix="New Deal Size"
                              maxItems={10}
                            />
                            <OptionListEditor
                              key="deal-crusts"
                              title="Crust Options"
                              options={crustOptions}
                              currencySymbol={settings.currencySymbol}
                              onChange={setCrustOptions}
                              defaultLabelPrefix="New Crust"
                              maxItems={10}
                            />
                            <OptionListEditor
                              key="deal-toppings"
                              title="Extra Toppings"
                              options={toppingOptions}
                              currencySymbol={settings.currencySymbol}
                              onChange={setToppingOptions}
                              defaultLabelPrefix="New Topping"
                              maxItems={20}
                            />
                            <OptionListEditor
                              key="deal-addons"
                              title="Additional Food Items & Sides"
                              options={addonOptions}
                              currencySymbol={settings.currencySymbol}
                              onChange={setAddonOptions}
                              defaultLabelPrefix="New Side"
                              maxItems={20}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {pizzaFormError && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs sm:text-sm flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                      <span>{pizzaFormError}</span>
                    </div>
                  )}

                  {pizzaFormSuccess && (
                    <div
                      role="status"
                      className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
                      <span>{pizzaFormSuccess}</span>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={savingPizza || uploadingPizzaImage}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
                    >
                      {savingPizza ? (
                        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {savingPizza
                          ? 'Saving to Menu...'
                          : uploadingPizzaImage
                            ? 'Uploading Image...'
                            : editingPizzaId
                              ? 'Update Item'
                              : isDrinkCategory
                                ? 'Add Drink to Menu'
                                : pizzaItemType === 'deal'
                                  ? 'Add Deal to Menu'
                                  : pizzaItemType === 'pizza'
                                    ? 'Add Pizza to Menu'
                                    : 'Add Item to Menu'}
                      </span>
                    </button>
                    {!pizzaCustomizable && (
                      <span className="text-xs text-zinc-500">
                        Customization is disabled — customers will order this item at its fixed price.
                      </span>
                    )}
                  </div>
                </form>

                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
                    <h3 className="font-display text-xl font-semibold text-zinc-950 min-w-0">
                      All Menu Products, Drinks &amp; Deals ({pizzas.length})
                    </h3>
                    <select
                      aria-label="Filter menu products by category"
                      value={menuCategoryFilter}
                      onChange={(e) => setMenuCategoryFilter(e.target.value)}
                      className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg bg-white"
                    >
                      <option value="all">All Categories ({pizzas.length})</option>
                      {[...categories]
                        .sort((a, b) => a.sortOrder - b.sortOrder)
                        .map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="divide-y divide-zinc-200">
                    {pizzas
                      .filter(
                        (p) => menuCategoryFilter === 'all' || p.categoryId === menuCategoryFilter,
                      )
                      .map((pizza) => (
                        <div
                          key={pizza.id}
                          className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-12 h-12 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-200 shrink-0">
                              <SafeImage
                                src={pizza.imageUrl}
                                alt={pizza.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-zinc-950 truncate">
                                {pizza.name}{' '}
                                {!pizza.isAvailable && (
                                  <span className="text-xs text-red-700 font-normal">
                                    (Disabled Globally)
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-zinc-500 break-words">
                                {pizza.categoryName} &middot; {pizza.itemType.toUpperCase()}
                                {pizza.customizable === false ? ' · Fixed Item' : ' · Customizable'}
                                {pizza.pizzaSlots > 0 ? ` · ${pizza.pizzaSlots} pizza choices` : ''}
                                {pizza.discountPrice ? ' · Promo Active' : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0 max-w-full">
                            <div className="text-right">
                              <span className="font-mono tabular-nums text-sm font-semibold text-zinc-950 block">
                                {formatCurrency(
                                  pizza.discountPrice && pizza.discountPrice < pizza.price
                                    ? pizza.discountPrice
                                    : pizza.price,
                                  settings.currencySymbol,
                                )}
                              </span>
                              {pizza.discountPrice && pizza.discountPrice < pizza.price && (
                                <span className="font-mono tabular-nums text-[11px] text-zinc-400 line-through">
                                  {formatCurrency(pizza.price, settings.currencySymbol)}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleToggleAvailability(pizza)}
                              className={`px-2.5 py-1 text-xs font-semibold rounded-md border ${
                                pizza.isAvailable
                                  ? 'border-zinc-300 text-zinc-700 hover:border-zinc-950'
                                  : 'border-red-300 bg-red-50 text-red-700'
                              }`}
                            >
                              {pizza.isAvailable ? 'Disable' : 'Enable'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditPizza(pizza)}
                              aria-label={`Edit ${pizza.name}`}
                              className="p-2 text-zinc-500 hover:text-zinc-950"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeletePizza(pizza.id)}
                              aria-label={`Delete ${pizza.name}`}
                              className="p-2 text-zinc-400 hover:text-red-700"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* CATEGORIES & BANNERS TAB */}
            {activeTab === 'categories' && (
              <div className="min-w-0 w-full space-y-8">
                {/* 1. DYNAMIC MENU CATEGORIES MANAGEMENT */}
                <div className="space-y-4 min-w-0">
                  <div className="flex flex-wrap items-end justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl font-semibold text-zinc-950">
                        Menu Categories
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Create, rename, reorder, or safely remove menu categories. Categories automatically appear in the product form and on the public menu.
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                      {sortedAdminCategories.length}{' '}
                      {sortedAdminCategories.length === 1 ? 'Category' : 'Categories'}
                    </span>
                  </div>

                  <form
                    onSubmit={handleSaveCategory}
                    className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
                  >
                    <h3 className="font-display text-lg font-semibold text-zinc-950">
                      {editingCatId ? 'Edit Category' : 'Add New Category'}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                      <div className="sm:col-span-5 min-w-0">
                        <label
                          htmlFor="cat-name-input"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Category Name *
                        </label>
                        <input
                          id="cat-name-input"
                          type="text"
                          required
                          maxLength={40}
                          value={catName}
                          onChange={(e) => {
                            setCatName(e.target.value);
                            setCatFormError('');
                          }}
                          placeholder="e.g. Family Deals"
                          className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                      <div className="sm:col-span-5 min-w-0">
                        <label
                          htmlFor="cat-desc-input"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Short Description (Optional)
                        </label>
                        <input
                          id="cat-desc-input"
                          type="text"
                          maxLength={200}
                          value={catDesc}
                          onChange={(e) => {
                            setCatDesc(e.target.value);
                            setCatFormError('');
                          }}
                          placeholder="Short description shown on menu"
                          className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                      <div className="sm:col-span-2 min-w-0">
                        <label
                          htmlFor="cat-sort-input"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Order #
                        </label>
                        <input
                          id="cat-sort-input"
                          type="number"
                          min="1"
                          value={catSort}
                          onChange={(e) => setCatSort(e.target.value)}
                          placeholder="1"
                          className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                    </div>

                    {catFormError && (
                      <div
                        role="alert"
                        className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2"
                      >
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                        <span>{catFormError}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={savingCat}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {savingCat
                            ? 'Saving...'
                            : editingCatId
                              ? 'Save Category Changes'
                              : 'Create Category'}
                        </span>
                      </button>
                      {editingCatId && (
                        <button
                          type="button"
                          onClick={resetCategoryForm}
                          className="px-4 py-2 text-sm text-zinc-600 hover:text-zinc-950 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                    {sortedAdminCategories.length === 0 ? (
                      <p className="text-sm text-zinc-500 py-4 text-center">
                        No categories yet. Add your first category above.
                      </p>
                    ) : (
                      sortedAdminCategories.map((cat, idx) => {
                        const assignedCount = getCategoryAssignedCount(cat);
                        const isFirst = idx === 0;
                        const isLast = idx === sortedAdminCategories.length - 1;
                        return (
                          <div
                            key={cat.id}
                            className="py-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 min-w-0"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-zinc-950 break-words">
                                {cat.name}{' '}
                                <span className="font-mono text-xs text-zinc-400 font-normal">
                                  #{idx + 1}
                                </span>
                                <span className="ml-2 text-xs font-normal text-zinc-500">
                                  &middot; {assignedCount}{' '}
                                  {assignedCount === 1 ? 'item' : 'items'}
                                </span>
                              </p>
                              {cat.description && (
                                <p className="text-xs text-zinc-500 break-words mt-0.5">
                                  {cat.description}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={isFirst || Boolean(reorderingCatId)}
                                onClick={() => void handleMoveCategory(cat, -1)}
                                aria-label={`Move ${cat.name} up`}
                                title="Move Up"
                                className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={isLast || Boolean(reorderingCatId)}
                                onClick={() => void handleMoveCategory(cat, 1)}
                                aria-label={`Move ${cat.name} down`}
                                title="Move Down"
                                className="p-2 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:border-zinc-400 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setCatName(cat.name);
                                  setCatDesc(cat.description);
                                  setCatSort(String(cat.sortOrder));
                                  setCatBannerImage(cat.bannerImageUrl);
                                  setCatBannerHeadline(cat.bannerHeadline);
                                  setCatBannerSubtext(cat.bannerSubtext);
                                  setCatBannerVisible(cat.bannerVisible !== false);
                                  setCatBannerDestType(cat.bannerDestinationType ?? 'none');
                                  setCatBannerDestId(cat.bannerDestinationId ?? '');
                                  setCatFormError('');
                                }}
                                aria-label={`Edit ${cat.name}`}
                                title="Edit Category"
                                className="p-2 text-zinc-500 hover:text-zinc-950 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>

                              {confirmDeleteCatId === cat.id ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleSafeDeleteCategory(cat)}
                                    className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCatId(null)}
                                    className="px-2 py-1.5 text-xs text-zinc-600 hover:text-zinc-950 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (assignedCount > 0) {
                                      setErrorBanner(
                                        `Cannot delete "${cat.name}" because ${assignedCount} ${
                                          assignedCount === 1
                                            ? 'product or deal is'
                                            : 'products or deals are'
                                        } assigned to it.`,
                                      );
                                      return;
                                    }
                                    setConfirmDeleteCatId(cat.id);
                                  }}
                                  aria-label={`Delete ${cat.name}`}
                                  title={
                                    assignedCount > 0
                                      ? `Cannot delete (${assignedCount} items assigned)`
                                      : 'Delete Category'
                                  }
                                  className={`p-2 cursor-pointer ${
                                    assignedCount > 0
                                      ? 'text-zinc-300 hover:text-zinc-500'
                                      : 'text-zinc-400 hover:text-red-700'
                                  }`}
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* 2. PROMOTIONAL BANNERS (ADD / MANAGE) */}
                <div className="space-y-4 min-w-0">
                  <div className="flex flex-wrap items-end justify-between gap-3 min-w-0">
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl font-semibold text-zinc-950">
                        Promotional Banners
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Upload Canva or custom banners (recommended {RECOMMENDED_BANNER_LABEL}), link them to a category, product, or deal, and preview or toggle them anytime.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (bannerFormOpen && !editingBannerId) {
                          resetBannerForm();
                          setBannerFormOpen(false);
                        } else {
                          resetBannerForm();
                          setBannerFormOpen(true);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      {bannerFormOpen && !editingBannerId ? (
                        <>
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Close Form</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Add Banner</span>
                        </>
                      )}
                    </button>
                  </div>

                  {bannerFormOpen && (
                    <form
                      onSubmit={handleSaveBanner}
                      className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-xl font-semibold text-zinc-950">
                          {editingBannerId ? 'Edit Banner' : 'Add New Banner'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            resetBannerForm();
                            setBannerFormOpen(false);
                          }}
                          className="text-xs text-zinc-500 hover:text-zinc-950 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      {/* Image Upload + Live Preview */}
                      <div className="space-y-3 min-w-0">
                        <p className="block text-xs font-semibold uppercase tracking-wider text-zinc-600">
                          Banner Image *
                        </p>
                        <div className="flex flex-wrap items-center gap-4 p-4 rounded-lg bg-zinc-50 border border-zinc-200 min-w-0">
                          <label className="inline-flex items-center gap-1.5 px-4 py-2 bg-zinc-950 hover:bg-red-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {uploadingBannerImg
                                ? 'Uploading...'
                                : bannerImageUrl
                                  ? 'Replace Image'
                                  : 'Upload Banner Image'}
                            </span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp,image/png,image/jpeg,image/webp"
                              onChange={(e) => void handleBannerImageUpload(e)}
                              disabled={uploadingBannerImg || savingBanner}
                              className="sr-only"
                            />
                          </label>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="text-xs text-zinc-600">
                              Recommended: <strong>{RECOMMENDED_BANNER_LABEL}</strong> &middot; Supports JPG, JPEG, PNG, and WEBP (max 5 MB). Canva exports welcome.
                            </p>
                            {bannerImageDims && (
                              <p className="text-[11px] text-emerald-700 font-medium">
                                Image dimensions: {bannerImageDims}
                              </p>
                            )}
                            {bannerImageWarning && (
                              <p className="text-[11px] text-amber-700">{bannerImageWarning}</p>
                            )}
                          </div>
                        </div>

                        {(bannerPreviewUrl || bannerImageUrl) && (
                          <div className="space-y-1.5 min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                              Live Banner Preview
                            </p>
                            <div
                              className={`relative overflow-hidden rounded-xl bg-zinc-950 text-white border border-zinc-800 transition-opacity ${
                                bannerEnabled ? 'opacity-100' : 'opacity-55'
                              }`}
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 items-center">
                                <div className="sm:col-span-8 min-w-0 p-4 space-y-1">
                                  <p className="text-[10px] uppercase tracking-[0.18em] text-red-400 font-semibold font-sans">
                                    {categories.find((c) => c.id === bannerCategoryId)?.name ||
                                      'Promotional Banner'}
                                    {!bannerEnabled ? ' · Disabled' : ''}
                                  </p>
                                  <p className="font-display text-lg font-semibold text-white leading-snug break-words">
                                    {bannerTitle.trim() || 'Your Banner Title'}
                                  </p>
                                  {bannerDesc.trim() && (
                                    <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed break-words">
                                      {bannerDesc.trim()}
                                    </p>
                                  )}
                                </div>
                                <div className="sm:col-span-4 min-w-0 h-32 sm:h-full min-h-[112px] relative overflow-hidden bg-zinc-900">
                                  <SafeImage
                                    key={bannerPreviewUrl || bannerImageUrl}
                                    src={bannerPreviewUrl || bannerImageUrl}
                                    alt="Banner preview"
                                    className="w-full h-full object-cover object-center"
                                  />
                                  <div className="hidden sm:block absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-zinc-950 to-transparent" />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                        <div className="min-w-0">
                          <label
                            htmlFor="new-banner-title"
                            className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                          >
                            Banner Title *
                          </label>
                          <input
                            id="new-banner-title"
                            type="text"
                            required
                            maxLength={100}
                            value={bannerTitle}
                            onChange={(e) => {
                              setBannerTitle(e.target.value);
                              setBannerFormError('');
                            }}
                            placeholder="e.g. Weekend Family Feast"
                            className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <label
                              htmlFor="new-banner-category"
                              className="block text-xs font-semibold uppercase tracking-wider text-zinc-600"
                            >
                              Category *
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineCatOpen((prev) => !prev);
                                setInlineCatError('');
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              <span>Add New Category</span>
                            </button>
                          </div>
                          <select
                            id="new-banner-category"
                            required
                            value={bannerCategoryId}
                            onChange={(e) => {
                              const nextCatId = e.target.value;
                              setBannerCategoryId(nextCatId);
                              if (bannerDestType === 'category') {
                                setBannerDestId(nextCatId);
                              }
                              setBannerFormError('');
                            }}
                            className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                          >
                            <option value="">Select category...</option>
                            {sortedAdminCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {inlineCatOpen && (
                        <div className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5 min-w-0">
                          <p className="text-xs font-semibold text-zinc-900">
                            Quick Add New Category
                          </p>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
                            <input
                              type="text"
                              maxLength={40}
                              value={inlineCatName}
                              onChange={(e) => {
                                setInlineCatName(e.target.value);
                                setInlineCatError('');
                              }}
                              placeholder="New category name..."
                              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                            />
                            <button
                              type="button"
                              disabled={savingInlineCat}
                              onClick={() => void handleCreateInlineCategory()}
                              className="px-4 py-2 bg-zinc-950 hover:bg-red-700 disabled:bg-zinc-400 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shrink-0"
                            >
                              {savingInlineCat ? 'Adding...' : 'Save & Select'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setInlineCatOpen(false);
                                setInlineCatName('');
                                setInlineCatError('');
                              }}
                              className="px-2.5 py-2 text-xs text-zinc-600 hover:text-zinc-950 cursor-pointer shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                          {inlineCatError && (
                            <p className="text-xs text-red-700">{inlineCatError}</p>
                          )}
                        </div>
                      )}

                      <div className="min-w-0">
                        <label
                          htmlFor="new-banner-desc"
                          className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                        >
                          Description (Optional)
                        </label>
                        <textarea
                          id="new-banner-desc"
                          rows={2}
                          maxLength={240}
                          value={bannerDesc}
                          onChange={(e) => setBannerDesc(e.target.value)}
                          placeholder="Short promotional subtitle shown on the banner..."
                          className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                        <div className="min-w-0">
                          <label
                            htmlFor="new-banner-dest-type"
                            className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                          >
                            Banner Destination Type
                          </label>
                          <select
                            id="new-banner-dest-type"
                            value={bannerDestType}
                            onChange={(e) => {
                              const nextType = e.target.value as BannerDestinationType;
                              setBannerDestType(nextType);
                              if (nextType === 'category') {
                                setBannerDestId(bannerCategoryId || sortedAdminCategories[0]?.id || '');
                              } else if (nextType === 'product') {
                                setBannerDestId(sortedAdminProducts[0]?.id ?? '');
                              } else if (nextType === 'deal') {
                                setBannerDestId(sortedAdminDeals[0]?.id ?? '');
                              } else {
                                setBannerDestId('');
                              }
                              setBannerFormError('');
                            }}
                            className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                          >
                            <option value="category">Category</option>
                            <option value="product">Product</option>
                            <option value="deal">Deal</option>
                            <option value="none">No Link</option>
                          </select>
                        </div>

                        {bannerDestType !== 'none' && (
                          <div className="min-w-0">
                            <label
                              htmlFor="new-banner-dest-id"
                              className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1"
                            >
                              Destination{' '}
                              {bannerDestType === 'category'
                                ? 'Category'
                                : bannerDestType === 'deal'
                                  ? 'Deal'
                                  : 'Product'}
                            </label>
                            <select
                              id="new-banner-dest-id"
                              value={bannerDestId}
                              onChange={(e) => {
                                setBannerDestId(e.target.value);
                                setBannerFormError('');
                              }}
                              className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white focus:outline-none focus:border-zinc-950"
                            >
                              <option value="">Choose destination...</option>
                              {bannerDestType === 'category' &&
                                sortedAdminCategories.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              {bannerDestType === 'product' &&
                                sortedAdminProducts.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              {bannerDestType === 'deal' &&
                                sortedAdminDeals.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                            </select>
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1.5">
                          Banner Status
                        </p>
                        <div className="inline-flex flex-wrap max-w-full rounded-lg border border-zinc-300 bg-zinc-50 p-1 gap-1">
                          <button
                            type="button"
                            onClick={() => setBannerEnabled(true)}
                            aria-pressed={bannerEnabled}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                              bannerEnabled
                                ? 'bg-zinc-950 text-white'
                                : 'text-zinc-600 hover:text-zinc-950'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Enabled</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setBannerEnabled(false)}
                            aria-pressed={!bannerEnabled}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                              !bannerEnabled
                                ? 'bg-red-600 text-white'
                                : 'text-zinc-600 hover:text-zinc-950'
                            }`}
                          >
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Disabled</span>
                          </button>
                        </div>
                      </div>

                      {bannerFormError && (
                        <div
                          role="alert"
                          className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2"
                        >
                          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                          <span>{bannerFormError}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="submit"
                          disabled={savingBanner || uploadingBannerImg}
                          className="px-5 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-zinc-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          {savingBanner
                            ? 'Saving Banner...'
                            : uploadingBannerImg
                              ? 'Uploading Image...'
                              : editingBannerId
                                ? 'Save Banner Changes'
                                : 'Save Banner'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            resetBannerForm();
                            setBannerFormOpen(false);
                          }}
                          className="px-4 py-2 text-sm text-zinc-600 hover:text-zinc-950 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Saved Promotional Banners List */}
                  {sortedAdminBanners.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 min-w-0">
                      {sortedAdminBanners.map((banner) => {
                        const catNameLabel =
                          categories.find((c) => c.id === banner.categoryId)?.name ||
                          'General Menu';
                        const destLabel = formatBannerDestinationLabel(
                          banner.destinationType,
                          banner.destinationId,
                          categories,
                          pizzas,
                        );
                        return (
                          <div
                            key={banner.id}
                            className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-5 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                              <div className="min-w-0 flex-1">
                                <h3 className="text-base font-semibold text-zinc-950 break-words">
                                  {banner.title}
                                </h3>
                                <p className="text-xs text-zinc-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                  <span>Category: {catNameLabel}</span>
                                  <span>&middot;</span>
                                  <span className="inline-flex items-center gap-1">
                                    <Link2 className="w-3 h-3" aria-hidden="true" />
                                    {destLabel}
                                  </span>
                                  <span>&middot;</span>
                                  <span
                                    className={
                                      banner.enabled
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-red-600 font-semibold'
                                    }
                                  >
                                    {banner.enabled ? 'Enabled' : 'Disabled'}
                                  </span>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setPreviewBannerItem(banner)}
                                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 text-zinc-700 hover:border-zinc-950 bg-white cursor-pointer"
                                >
                                  Preview
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditBannerForm(banner)}
                                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-zinc-950 hover:bg-red-700 text-white cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await adminToggleBannerEnabled(banner, !banner.enabled);
                                      await onRefreshStorefront();
                                      notify(
                                        !banner.enabled
                                          ? `Banner "${banner.title}" enabled.`
                                          : `Banner "${banner.title}" disabled.`,
                                      );
                                    } catch (err) {
                                      setErrorBanner(
                                        extractReadableError(err, 'Could not update banner status.'),
                                      );
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-zinc-300 text-zinc-700 hover:border-zinc-950 bg-white cursor-pointer"
                                >
                                  {banner.enabled ? (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Disable</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Enable</span>
                                    </>
                                  )}
                                </button>
                                {confirmDeleteBannerId === banner.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          await adminDeleteBanner(banner.id);
                                          setConfirmDeleteBannerId(null);
                                          await onRefreshStorefront();
                                          notify(`Banner "${banner.title}" deleted.`);
                                        } catch (err) {
                                          setErrorBanner(
                                            extractReadableError(err, 'Could not delete banner.'),
                                          );
                                        }
                                      }}
                                      className="px-2.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteBannerId(null)}
                                      className="px-2 py-1.5 text-xs text-zinc-600 hover:text-zinc-950 cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteBannerId(banner.id)}
                                    aria-label={`Delete ${banner.title}`}
                                    className="p-2 text-zinc-400 hover:text-red-700 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div
                              className={`relative overflow-hidden rounded-xl bg-zinc-950 text-white border border-zinc-800 transition-opacity ${
                                banner.enabled ? 'opacity-100' : 'opacity-55'
                              }`}
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 items-center">
                                <div className="sm:col-span-8 min-w-0 p-4 space-y-1">
                                  <p className="text-[10px] uppercase tracking-[0.18em] text-red-400 font-semibold font-sans">
                                    {catNameLabel}
                                    {!banner.enabled ? ' · Disabled' : ''}
                                  </p>
                                  <p className="font-display text-lg font-semibold text-white leading-snug break-words">
                                    {banner.title}
                                  </p>
                                  {banner.description && (
                                    <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed break-words">
                                      {banner.description}
                                    </p>
                                  )}
                                </div>
                                <div className="sm:col-span-4 min-w-0 h-28 sm:h-full min-h-[96px] relative overflow-hidden bg-zinc-900">
                                  <SafeImage
                                    src={banner.imageUrl}
                                    alt={banner.title}
                                    className="w-full h-full object-cover object-center"
                                  />
                                  <div className="hidden sm:block absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-zinc-950 to-transparent" />
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {previewBannerItem && (
                    <div
                      className="fixed inset-0 z-50 bg-zinc-950/75 flex items-center justify-center p-4"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Banner preview"
                      onClick={() => setPreviewBannerItem(null)}
                    >
                      <div
                        className="w-full max-w-4xl bg-white rounded-2xl p-4 sm:p-6 space-y-4"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <h3 className="font-display text-lg font-semibold text-zinc-950">
                            Storefront Banner Preview
                          </h3>
                          <button
                            type="button"
                            onClick={() => setPreviewBannerItem(null)}
                            aria-label="Close preview"
                            className="p-2 text-zinc-500 hover:text-zinc-950 cursor-pointer"
                          >
                            <X className="w-5 h-5" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="relative overflow-hidden rounded-2xl bg-zinc-950 text-white border border-zinc-800">
                          <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
                            <div className="lg:col-span-8 p-7 sm:p-10 space-y-2.5 z-10">
                              <p className="text-xs uppercase tracking-[0.2em] text-red-400 font-semibold font-sans">
                                {categories.find((c) => c.id === previewBannerItem.categoryId)
                                  ?.name || 'Promotional Banner'}
                              </p>
                              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight">
                                {previewBannerItem.title}
                              </h2>
                              {previewBannerItem.description && (
                                <p className="text-sm text-zinc-300 max-w-2xl leading-relaxed">
                                  {previewBannerItem.description}
                                </p>
                              )}
                            </div>
                            <div className="lg:col-span-4 h-44 sm:h-52 lg:h-full relative overflow-hidden bg-zinc-900">
                              <SafeImage
                                src={previewBannerItem.imageUrl}
                                alt={previewBannerItem.title}
                                className="w-full h-full object-cover object-center"
                              />
                              <div className="hidden lg:block absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-zinc-950 to-transparent" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. EXISTING CATEGORY BANNERS (ALL PRESERVED) */}
                <div className="space-y-4 min-w-0">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-950">
                      Category Banners
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Edit each category&apos;s main banner title, description, image, link destination, or Enable / Disable setting.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 min-w-0">
                    {sortedAdminCategories.map((cat) => (
                      <CategoryBannerCard
                        key={cat.id}
                        category={cat}
                        itemCount={getCategoryAssignedCount(cat)}
                        categories={categories}
                        pizzas={pizzas}
                        onSaved={async (msg) => {
                          await onRefreshStorefront();
                          notify(msg);
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* BRANCHES TAB */}
            {activeTab === 'branches' && (
              <div className="min-w-0 w-full space-y-6">
                <form
                  onSubmit={handleSaveBranch}
                  className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4 min-w-0">
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl font-semibold text-zinc-950">
                        {editingBranchId
                          ? 'Edit Branch, Hours & Delivery Zones'
                          : 'Add Restaurant Branch'}
                      </h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Configure kitchen contact details, operating schedule, priority, and neighborhood delivery zones.
                      </p>
                    </div>
                    {editingBranchId && (
                      <button
                        type="button"
                        onClick={resetBranchForm}
                        className="shrink-0 px-3.5 py-1.5 border border-zinc-300 hover:border-zinc-950 rounded-lg text-xs font-semibold text-zinc-700"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-name"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Branch Name *
                      </label>
                      <input
                        id="branch-name"
                        type="text"
                        required
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        placeholder="e.g. Pizza House — Autobahn Flagship"
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-city"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        City *
                      </label>
                      <select
                        id="branch-city"
                        required
                        value={branchCity}
                        onChange={(e) => setBranchCity(e.target.value)}
                        className="w-full min-w-0 max-w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg"
                      >
                        <option value="" disabled>
                          Select Pakistani city
                        </option>
                        {Array.from(
                          new Set([
                            ...CITY_OPTIONS,
                            ...(branchCity.trim() && !isDisallowedLocationLabel(branchCity)
                              ? [branchCity.trim()]
                              : []),
                          ]),
                        ).map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <label
                        htmlFor="branch-address"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Complete Branch Address *
                      </label>
                      <input
                        id="branch-address"
                        type="text"
                        required
                        value={branchAddress}
                        onChange={(e) => setBranchAddress(e.target.value)}
                        placeholder="Complete street, block & landmark address"
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-phone"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Phone Number *
                      </label>
                      <input
                        id="branch-phone"
                        type="text"
                        required
                        value={branchPhone}
                        onChange={(e) => setBranchPhone(e.target.value)}
                        placeholder="+92 (22) 382-0148"
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-email"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Branch Email
                      </label>
                      <input
                        id="branch-email"
                        type="email"
                        value={branchEmail}
                        onChange={(e) => setBranchEmail(e.target.value)}
                        placeholder="branch@pizzahouse.pk"
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>

                    <div className="min-w-0">
                      <label
                        htmlFor="branch-opening-time"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Opening Hour *
                      </label>
                      <input
                        id="branch-opening-time"
                        type="time"
                        required
                        value={branchOpeningTime}
                        onChange={(e) => setBranchOpeningTime(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-closing-time"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Closing Hour *
                      </label>
                      <input
                        id="branch-closing-time"
                        type="time"
                        required
                        value={branchClosingTime}
                        onChange={(e) => setBranchClosingTime(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {/* Operating Days */}
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                        Operating Days ({branchOperatingDays.length}/7)
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setBranchOperatingDays([...OPERATING_DAYS_OPTIONS])}
                          className="text-[11px] font-semibold text-red-700 hover:text-red-800"
                        >
                          Every Day
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBranchOperatingDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
                          }
                          className="text-[11px] font-semibold text-zinc-600 hover:text-zinc-950"
                        >
                          Weekdays
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {OPERATING_DAYS_OPTIONS.map((day) => {
                        const selected = branchOperatingDays.includes(day);
                        return (
                          <button
                            key={day}
                            type="button"
                            onClick={() => toggleOperatingDay(day)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                              selected
                                ? 'bg-zinc-950 border-zinc-950 text-white'
                                : 'bg-white border-zinc-300 text-zinc-600 hover:border-zinc-950'
                            }`}
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-zinc-500">
                      Formatted schedule:{' '}
                      <span className="font-medium text-zinc-800">
                        {formatBranchHoursSummary(
                          branchOpeningTime,
                          branchClosingTime,
                          branchOperatingDays,
                        )}
                      </span>
                    </p>
                  </div>

                  {/* Maps URL, Priority, ETA & Optional GPS Coords */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                    <div className="sm:col-span-2 min-w-0">
                      <label
                        htmlFor="branch-maps-url"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Google Maps URL *
                      </label>
                      <input
                        id="branch-maps-url"
                        type="url"
                        required
                        value={branchMapsUrl}
                        onChange={(e) => setBranchMapsUrl(e.target.value)}
                        placeholder="https://maps.google.com/?q=..."
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-est-mins"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Est. Delivery (min)
                      </label>
                      <input
                        id="branch-est-mins"
                        type="number"
                        min="5"
                        max="180"
                        value={branchEstimatedMins}
                        onChange={(e) => setBranchEstimatedMins(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="branch-priority"
                        className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                      >
                        Routing Priority (1 = Top)
                      </label>
                      <input
                        id="branch-priority"
                        type="number"
                        min="1"
                        max="100"
                        value={branchPriority}
                        onChange={(e) => setBranchPriority(e.target.value)}
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 xl:col-span-1 grid grid-cols-2 gap-2 min-w-0">
                      <div className="min-w-0">
                        <label
                          htmlFor="branch-lat"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                        >
                          Lat (Opt.)
                        </label>
                        <input
                          id="branch-lat"
                          type="text"
                          value={branchLat}
                          onChange={(e) => setBranchLat(e.target.value)}
                          placeholder="25.379"
                          className="w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums border border-zinc-300 rounded-lg"
                        />
                      </div>
                      <div className="min-w-0">
                        <label
                          htmlFor="branch-lng"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1"
                        >
                          Lng (Opt.)
                        </label>
                        <input
                          id="branch-lng"
                          type="text"
                          value={branchLng}
                          onChange={(e) => setBranchLng(e.target.value)}
                          placeholder="68.368"
                          className="w-full min-w-0 px-2.5 py-2 text-xs font-mono tabular-nums border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Branch Image / Logo Upload */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-9 min-w-0">
                      <ImageFieldWithUpload
                        label="Branch Image or Logo (Optional)"
                        value={branchImageUrl}
                        onChange={setBranchImageUrl}
                        onUploadError={setErrorBanner}
                      />
                    </div>
                    <div className="md:col-span-3 min-w-0 flex md:justify-end">
                      {branchImageUrl ? (
                        <div className="w-28 h-20 rounded-lg overflow-hidden border border-zinc-200 bg-zinc-950 shrink-0">
                          <SafeImage
                            src={branchImageUrl}
                            alt={branchName || 'Branch preview'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-28 h-20 rounded-lg border border-dashed border-zinc-300 bg-zinc-50 flex items-center justify-center text-[11px] text-zinc-400 shrink-0">
                          No Image
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-6 text-sm text-zinc-700 pt-1">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={branchIsActive}
                        onChange={(e) => setBranchIsActive(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span className="font-medium">Branch Active (Accepting Orders)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={branchDeliveryEnabled}
                        onChange={(e) => setBranchDeliveryEnabled(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Home Delivery Coverage Active</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={branchPrimary}
                        onChange={(e) => setBranchPrimary(e.target.checked)}
                        className="accent-red-600"
                      />
                      <span>Flagship Kitchen</span>
                    </label>
                  </div>

                  {/* Delivery Areas Coverage & Per-Area Fee Manager */}
                  <div className="p-4 sm:p-5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-4 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                          Branch Delivery Areas &amp; Area Charges ({branchZones.length}/40)
                        </p>
                        <p className="text-xs text-zinc-500">
                          Add areas (comma-separated supported), edit area names inline, set individual fees ({settings.currencySymbol}), or enable/disable zones.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                      <input
                        type="text"
                        value={newAreaInput}
                        onChange={(e) => {
                          setNewAreaInput(e.target.value);
                          if (areaWarning) setAreaWarning('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (addDeliveryAreasInput(newAreaInput)) {
                              setNewAreaInput('');
                            }
                          }
                        }}
                        placeholder="Area name(s), e.g. Latifabad, Qasimabad..."
                        className="flex-1 min-w-0 w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-zinc-950"
                      />
                      <input
                        type="number"
                        min="0"
                        step="10"
                        value={newAreaFeeInput}
                        onChange={(e) => setNewAreaFeeInput(e.target.value)}
                        placeholder={`Fee (${settings.currencySymbol} ${settings.deliveryFee})`}
                        className="w-full sm:w-32 shrink-0 min-w-0 px-3 py-2 text-sm font-mono tabular-nums bg-white border border-zinc-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (addDeliveryAreasInput(newAreaInput)) {
                            setNewAreaInput('');
                          }
                        }}
                        className="shrink-0 px-4 py-2 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
                      >
                        Add Area
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 min-w-0">
                      {(
                        PRESET_CITY_AREAS[branchCity.trim()] ??
                        PRESET_CITY_AREAS.Hyderabad
                      ).map((presetArea) => {
                        const presetKey = normalizeAreaKey(presetArea);
                        const alreadyAdded = branchZones.some(
                          (z) => normalizeAreaKey(z.name) === presetKey,
                        );
                        return (
                          <button
                            key={presetArea}
                            type="button"
                            disabled={alreadyAdded}
                            title={
                              alreadyAdded
                                ? `${presetArea} is already added to this branch`
                                : `Add ${presetArea}`
                            }
                            onClick={() => addDeliveryAreasInput(presetArea)}
                            className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                              alreadyAdded
                                ? 'bg-zinc-200 border-zinc-300 text-zinc-500 cursor-not-allowed'
                                : 'bg-white border-zinc-300 text-zinc-800 hover:border-red-600 hover:text-red-700'
                            }`}
                          >
                            {alreadyAdded ? `✓ ${presetArea}` : `+ ${presetArea}`}
                          </button>
                        );
                      })}
                    </div>

                    {areaWarning && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 min-w-0"
                      >
                        <AlertCircle
                          className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 break-words">{areaWarning}</span>
                      </div>
                    )}

                    {branchZones.length > 0 && (
                      <div className="space-y-2 pt-3 border-t border-zinc-200 min-w-0">
                        {branchZones.map((zone) => {
                          const zoneEnabled = zone.enabled !== false;
                          const zoneKey = normalizeAreaKey(zone.name);
                          const isDuplicate =
                            Boolean(zoneKey) &&
                            branchZones.filter((z) => normalizeAreaKey(z.name) === zoneKey)
                              .length > 1;
                          return (
                            <div
                              key={zone.id}
                              className={`flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 min-w-0 w-full px-3 py-2.5 rounded-lg border text-xs ${
                                isDuplicate
                                  ? 'bg-red-50 border-red-300'
                                  : zoneEnabled
                                    ? 'bg-white border-zinc-200'
                                    : 'bg-zinc-100 border-zinc-200 opacity-80'
                              }`}
                            >
                              <input
                                type="text"
                                aria-label={`Edit delivery area name ${zone.name}`}
                                value={zone.name}
                                onChange={(e) =>
                                  updateDeliveryZone(zone.id, { name: e.target.value })
                                }
                                className="flex-1 min-w-0 w-full md:w-auto font-semibold text-zinc-950 bg-transparent border border-transparent hover:border-zinc-200 focus:border-zinc-950 rounded px-2 py-1 focus:outline-none"
                              />
                              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0 max-w-full">
                                {isDuplicate && (
                                  <span className="text-[11px] font-semibold text-red-700">
                                    Duplicate
                                  </span>
                                )}
                                <span className="text-zinc-500">
                                  Fee ({settings.currencySymbol}):
                                </span>
                                <input
                                  type="number"
                                  aria-label={`Delivery fee for ${zone.name}`}
                                  min="0"
                                  step="10"
                                  value={zone.deliveryFee}
                                  onChange={(e) =>
                                    updateDeliveryZone(zone.id, {
                                      deliveryFee: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                  className="w-24 shrink-0 px-2 py-1 text-right font-mono tabular-nums bg-white border border-zinc-300 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDeliveryZone(zone.id, { enabled: !zoneEnabled })
                                  }
                                  className={`shrink-0 px-2.5 py-1 rounded-md font-semibold border whitespace-nowrap ${
                                    zoneEnabled
                                      ? 'border-zinc-300 text-zinc-800 hover:border-zinc-950'
                                      : 'border-red-300 bg-red-50 text-red-700'
                                  }`}
                                >
                                  {zoneEnabled ? 'Enabled' : 'Disabled'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeDeliveryZone(zone.id)}
                                  aria-label={`Delete delivery area ${zone.name}`}
                                  className="shrink-0 p-1.5 text-zinc-400 hover:text-red-700"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                  >
                    {editingBranchId ? 'Update Branch & Zones' : 'Add Branch'}
                  </button>
                </form>

                {/* Existing Branches Directory */}
                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                  {branches.map((branch) => {
                    const zones = resolveBranchZones(branch);
                    const branchEnabled = branch.isActive !== false;
                    const confirmingDelete = confirmDeleteBranchId === branch.id;

                    return (
                      <div
                        key={branch.id}
                        className="py-5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          {branch.imageUrl && (
                            <div className="w-20 h-16 rounded-lg overflow-hidden bg-zinc-950 border border-zinc-200 shrink-0 hidden sm:block">
                              <SafeImage
                                src={branch.imageUrl}
                                alt={branch.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-zinc-950">
                                {branch.name}
                              </p>
                              <span className="text-xs text-zinc-500">&middot; {branch.city}</span>
                              <span className="text-xs font-mono text-zinc-500">
                                &middot; Priority #{branch.priority ?? 1}
                              </span>
                              {!branchEnabled && (
                                <span className="text-xs font-semibold text-red-700">
                                  &middot; Branch Disabled
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-600 break-words">{branch.address}</p>
                            <p className="text-xs text-zinc-500 break-words">
                              {branch.phone}
                              {branch.email ? ` · ${branch.email}` : ''} &middot; {branch.hours}
                            </p>

                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {zones.length > 0 ? (
                                zones.map((zone) => (
                                  <span
                                    key={zone.id}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] max-w-full ${
                                      branchEnabled && branch.deliveryEnabled && zone.enabled
                                        ? 'bg-zinc-50 border-zinc-200 text-zinc-800'
                                        : 'bg-red-50/70 border-red-200 text-red-700 line-through'
                                    }`}
                                  >
                                    <span>{zone.name}:</span>
                                    <span className="font-mono tabular-nums font-semibold">
                                      {formatCurrency(zone.deliveryFee, settings.currencySymbol)}
                                    </span>
                                  </span>
                                ))
                              ) : (
                                <span className="text-xs text-zinc-400">
                                  No delivery zones assigned
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
                          <button
                            type="button"
                            onClick={() => void handleToggleBranchActiveState(branch)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                              branchEnabled
                                ? 'border-zinc-300 text-zinc-800 hover:border-zinc-950'
                                : 'border-red-300 bg-red-50 text-red-700'
                            }`}
                          >
                            {branchEnabled ? 'Disable Branch' : 'Enable Branch'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBranchId(branch.id);
                              setConfirmDeleteBranchId(null);
                              setBranchName(branch.name);
                              setBranchCity(branch.city);
                              setBranchAddress(branch.address);
                              setBranchPhone(branch.phone);
                              setBranchEmail(branch.email ?? '');
                              setBranchOpeningTime(branch.openingTime || '12:00');
                              setBranchClosingTime(branch.closingTime || '01:00');
                              setBranchOperatingDays(
                                branch.operatingDays?.length
                                  ? branch.operatingDays
                                  : [...OPERATING_DAYS_OPTIONS],
                              );
                              setBranchImageUrl(branch.imageUrl ?? '');
                              setBranchMapsUrl(branch.mapsUrl);
                              setBranchPrimary(branch.isPrimary);
                              setBranchIsActive(branch.isActive !== false);
                              setBranchPriority(String(branch.priority ?? (branch.isPrimary ? 1 : 2)));
                              setBranchDeliveryEnabled(branch.deliveryEnabled);
                              setBranchEstimatedMins(String(branch.estimatedDeliveryMins || 30));
                              setBranchLat(typeof branch.lat === 'number' ? String(branch.lat) : '');
                              setBranchLng(typeof branch.lng === 'number' ? String(branch.lng) : '');
                              setBranchZones(resolveBranchZones(branch));
                              setBranchDisabledProductIds(branch.disabledProductIds ?? []);
                              setNewAreaInput('');
                              setNewAreaFeeInput('');
                              setAreaWarning('');
                              window.scrollTo({ top: 180, behavior: 'smooth' });
                            }}
                            aria-label={`Edit ${branch.name}`}
                            className="p-2 text-zinc-600 hover:text-zinc-950 border border-zinc-200 rounded-lg"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>

                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminDeleteBranch(branch.id);
                                  setConfirmDeleteBranchId(null);
                                  if (editingBranchId === branch.id) {
                                    resetBranchForm();
                                  }
                                  await onRefreshStorefront();
                                  notify('Branch deleted.');
                                }}
                                className="px-2.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg"
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBranchId(null)}
                                className="px-2.5 py-1.5 border border-zinc-300 text-xs font-semibold text-zinc-700 rounded-lg"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBranchId(branch.id)}
                              aria-label={`Delete ${branch.name}`}
                              className="p-2 text-zinc-400 hover:text-red-700 border border-zinc-200 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Branch-Specific Product & Drink Availability Control */}
                {branches.length > 0 && (
                  <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
                      <div className="min-w-0">
                        <h3 className="font-display text-xl font-semibold text-zinc-950">
                          Branch-Specific Product Availability
                        </h3>
                        <p className="text-xs text-zinc-500 mt-0.5">
                          Enable or disable individual pizzas, drinks, food items, and deals separately for each branch.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2 w-full sm:w-auto min-w-0">
                        <select
                          aria-label="Select branch for availability control"
                          value={availabilityBranchId}
                          onChange={(e) => setAvailabilityBranchId(e.target.value)}
                          className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-xs font-semibold border border-zinc-300 rounded-lg bg-white"
                        >
                          {branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.city})
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Filter products by category"
                          value={availabilityCategoryFilter}
                          onChange={(e) => setAvailabilityCategoryFilter(e.target.value)}
                          className="w-full sm:w-auto max-w-full min-w-0 px-3 py-2 text-xs border border-zinc-300 rounded-lg bg-white"
                        >
                          <option value="all">All Categories</option>
                          {[...categories]
                            .sort((a, b) => a.sortOrder - b.sortOrder)
                            .map((cat) => (
                              <option key={cat.id} value={cat.id}>
                                {cat.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    {(() => {
                      const targetBranch =
                        branches.find((b) => b.id === availabilityBranchId) ?? branches[0];
                      if (!targetBranch) return null;
                      const disabledIds = new Set(targetBranch.disabledProductIds ?? []);
                      const matchingProducts = pizzas.filter(
                        (p) =>
                          availabilityCategoryFilter === 'all' ||
                          p.categoryId === availabilityCategoryFilter,
                      );
                      return (
                        <div className="divide-y divide-zinc-200 max-h-[420px] overflow-y-auto pr-1 min-w-0">
                          {matchingProducts.map((product) => {
                            const disabledHere = disabledIds.has(product.id);
                            return (
                              <div
                                key={product.id}
                                className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 min-w-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-semibold text-zinc-950 truncate">
                                    {product.name}
                                  </p>
                                  <p className="text-xs text-zinc-500">
                                    {product.categoryName} &middot;{' '}
                                    <span className="font-mono tabular-nums">
                                      {formatCurrency(product.price, settings.currencySymbol)}
                                    </span>
                                    {!product.isAvailable ? ' · Disabled Globally' : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleBranchProductAvailability(
                                      targetBranch,
                                      product,
                                    )
                                  }
                                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 transition-colors ${
                                    disabledHere
                                      ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                                      : 'border-zinc-300 bg-white text-zinc-800 hover:border-zinc-950'
                                  }`}
                                >
                                  {disabledHere
                                    ? 'Disabled at Branch'
                                    : 'Available at Branch'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* OFFERS & INQUIRIES TAB */}
            {activeTab === 'offers' && (
              <div className="min-w-0 w-full space-y-6">
                <form
                  onSubmit={handleSaveOffer}
                  className="min-w-0 w-full bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="font-display text-2xl font-semibold text-zinc-950">
                    {editingOfferId ? 'Edit Offer' : 'Create Website Offer'}
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      required
                      value={offerTitle}
                      onChange={(e) => setOfferTitle(e.target.value)}
                      placeholder="Offer Title"
                      className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={offerDiscount}
                      onChange={(e) => setOfferDiscount(e.target.value)}
                      placeholder="Discount Label (e.g. Save 15%)"
                      className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                    />
                    <input
                      type="text"
                      required
                      value={offerPromo}
                      onChange={(e) => setOfferPromo(e.target.value)}
                      placeholder="PROMOCODE"
                      className="w-full min-w-0 px-3 py-2 text-sm font-mono uppercase border border-zinc-300 rounded-lg"
                    />
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <input
                        type="number"
                        min="0"
                        max="80"
                        value={offerDiscountPercent}
                        onChange={(e) => setOfferDiscountPercent(e.target.value)}
                        placeholder="% Off (0-80)"
                        className="w-28 min-w-0 px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                      />
                      <label className="inline-flex items-center gap-2 text-sm text-zinc-700">
                        <input
                          type="checkbox"
                          checked={offerActive}
                          onChange={(e) => setOfferActive(e.target.checked)}
                          className="accent-red-600"
                        />
                        <span>Active</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      required
                      value={offerSubtitle}
                      onChange={(e) => setOfferSubtitle(e.target.value)}
                      placeholder="Offer description..."
                      className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg sm:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                  >
                    {editingOfferId ? 'Update Offer' : 'Save Offer'}
                  </button>
                </form>

                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 divide-y divide-zinc-200">
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="py-3.5 flex items-center justify-between gap-4 min-w-0"
                    >
                      <div className="min-w-0 flex-1 break-words">
                        <p className="text-sm font-semibold text-zinc-950">
                          {offer.title} &middot;{' '}
                          <span className="font-mono text-xs text-red-700">
                            {offer.promoCode}
                          </span>
                        </p>
                        <p className="text-xs text-zinc-500">
                          {offer.discountText}
                          {offer.discountPercent ? ` (${offer.discountPercent}% off)` : ''} &middot;{' '}
                          {offer.isActive ? 'Active' : 'Paused'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingOfferId(offer.id);
                            setOfferTitle(offer.title);
                            setOfferSubtitle(offer.subtitle);
                            setOfferPromo(offer.promoCode);
                            setOfferDiscount(offer.discountText);
                            setOfferDiscountPercent(String(offer.discountPercent ?? 0));
                            setOfferActive(offer.isActive);
                          }}
                          aria-label={`Edit ${offer.title}`}
                          className="p-2 text-zinc-500 hover:text-zinc-950"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteOffer(offer.id);
                            await onRefreshStorefront();
                            notify('Offer deleted.');
                          }}
                          aria-label={`Delete ${offer.title}`}
                          className="p-2 text-zinc-400 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Customer Contact Messages */}
                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-4">
                  <h3 className="font-display text-xl font-semibold text-zinc-950">
                    Customer Contact Inquiries ({messages.length})
                  </h3>
                  {messages.length === 0 ? (
                    <p className="text-sm text-zinc-500">
                      No contact messages received yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-200">
                      {messages.map((msg) => (
                        <div
                          key={msg.id}
                          className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 min-w-0"
                        >
                          <div className="space-y-1 min-w-0 flex-1 break-words">
                            <p className="text-sm font-semibold text-zinc-950">
                              {msg.subject} &middot;{' '}
                              <span className="font-normal text-zinc-600">
                                {msg.name} ({msg.email})
                              </span>
                            </p>
                            <p className="text-sm text-zinc-700">{msg.message}</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const next = msg.status === 'unread' ? 'resolved' : 'unread';
                              await adminUpdateMessageStatus(msg.id, next);
                              setMessages((prev) =>
                                prev.map((m) => (m.id === msg.id ? { ...m, status: next } : m)),
                              );
                            }}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border shrink-0 ${
                              msg.status === 'unread'
                                ? 'border-red-300 bg-red-50 text-red-800'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                            }`}
                          >
                            {msg.status === 'unread' ? 'Mark Resolved' : 'Resolved'}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* BRAND, LOGO & HERO BANNERS TAB */}
            {activeTab === 'settings' && (
              <form
                onSubmit={handleSaveSettings}
                className="min-w-0 w-full space-y-6"
              >
                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-zinc-950">
                      Restaurant Branding, Colors &amp; Contact Settings
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Customize the restaurant name, logo, colors, currency, opening hours,
                      contact channels, and default delivery fees — reusable for any commercial demo.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Restaurant Brand Name
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.brandName}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, brandName: e.target.value }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Tagline
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.tagline}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, tagline: e.target.value }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>

                    <div className="sm:col-span-2 min-w-0">
                      <ImageFieldWithUpload
                        label="Restaurant Logo (Optional)"
                        value={settingsDraft.logoUrl}
                        onChange={(url) =>
                          setSettingsDraft((s) => ({ ...s, logoUrl: url }))
                        }
                        onUploadError={setErrorBanner}
                      />
                    </div>

                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Primary Brand Color
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="color"
                          value={settingsDraft.primaryColor || '#dc2626'}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({ ...s, primaryColor: e.target.value }))
                          }
                          className="h-10 w-14 shrink-0 rounded border border-zinc-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={settingsDraft.primaryColor || '#dc2626'}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({ ...s, primaryColor: e.target.value }))
                          }
                          className="flex-1 min-w-0 w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Dark Accent Color
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="color"
                          value={settingsDraft.accentColor || '#09090b'}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({ ...s, accentColor: e.target.value }))
                          }
                          className="h-10 w-14 shrink-0 rounded border border-zinc-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={settingsDraft.accentColor || '#09090b'}
                          onChange={(e) =>
                            setSettingsDraft((s) => ({ ...s, accentColor: e.target.value }))
                          }
                          className="flex-1 min-w-0 w-full px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Opening Hours
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.openingHours}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, openingHours: e.target.value }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Currency Symbol
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.currencySymbol}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, currencySymbol: e.target.value }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        WhatsApp Number
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.whatsappNumber}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            whatsappNumber: e.target.value,
                          }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Support Email
                      </label>
                      <input
                        type="email"
                        required
                        value={settingsDraft.supportEmail}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            supportEmail: e.target.value,
                          }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2 min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Headquarters / Main Address
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsDraft.hqAddress}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({ ...s, hqAddress: e.target.value }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Default Delivery Fee
                      </label>
                      <input
                        type="number"
                        step="10"
                        min="0"
                        value={settingsDraft.deliveryFee}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            deliveryFee: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 mb-1">
                        Free Delivery Threshold
                      </label>
                      <input
                        type="number"
                        step="50"
                        min="0"
                        value={settingsDraft.freeDeliveryThreshold}
                        onChange={(e) =>
                          setSettingsDraft((s) => ({
                            ...s,
                            freeDeliveryThreshold: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-full min-w-0 px-3 py-2 text-sm font-mono tabular-nums border border-zinc-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Homepage Hero Slides Editor */}
                <div className="min-w-0 bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4 min-w-0">
                    <div className="min-w-0">
                      <h3 className="font-display text-xl font-semibold text-zinc-950">
                        Homepage Hero Banners ({settingsDraft.heroSlides?.length ?? 0})
                      </h3>
                      <p className="text-xs text-zinc-500">
                        Edit promotional headings, descriptions, and side photography in the hero slider.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsDraft((s) => ({
                          ...s,
                          heroSlides: [
                            ...(s.heroSlides ?? []),
                            {
                              id: generateDocId('slide'),
                              kicker: 'Featured Promotion',
                              heading: 'New Seasonal Feast',
                              description: 'Crafted fresh daily with signature sauces and hand-stretched dough.',
                              offerNote: 'Order Online Now',
                              leftImage: STUDIO_IMAGE_LIBRARY[0].url,
                              leftAlt: 'Left showcase dish',
                              rightImage: STUDIO_IMAGE_LIBRARY[1].url,
                              rightAlt: 'Right showcase pizza',
                              accentTone: 'crimson',
                            },
                          ],
                        }))
                      }
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 bg-zinc-950 text-white text-xs font-semibold rounded-lg"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add Slide</span>
                    </button>
                  </div>

                  <div className="space-y-4 min-w-0">
                    {(settingsDraft.heroSlides ?? []).map((slide, idx) => (
                      <div
                        key={slide.id}
                        className="min-w-0 p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                            Slide 0{idx + 1}
                          </span>
                          {(settingsDraft.heroSlides?.length ?? 0) > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSettingsDraft((s) => ({
                                  ...s,
                                  heroSlides: s.heroSlides.filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-xs text-red-700 hover:underline"
                            >
                              Remove Slide
                            </button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="text"
                            value={slide.kicker}
                            onChange={(e) => updateHeroSlide(idx, { kicker: e.target.value })}
                            placeholder="Kicker line"
                            className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                          />
                          <input
                            type="text"
                            value={slide.heading}
                            onChange={(e) => updateHeroSlide(idx, { heading: e.target.value })}
                            placeholder="Slide Heading"
                            className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg font-semibold"
                          />
                          <input
                            type="text"
                            value={slide.description}
                            onChange={(e) => updateHeroSlide(idx, { description: e.target.value })}
                            placeholder="Description"
                            className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg sm:col-span-2"
                          />
                          <input
                            type="text"
                            value={slide.offerNote}
                            onChange={(e) => updateHeroSlide(idx, { offerNote: e.target.value })}
                            placeholder="Offer highlight note"
                            className="w-full min-w-0 px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                          />
                          <select
                            value={slide.accentTone}
                            onChange={(e) =>
                              updateHeroSlide(idx, {
                                accentTone: e.target.value === 'obsidian' ? 'obsidian' : 'crimson',
                              })
                            }
                            className="w-full min-w-0 max-w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
                          >
                            <option value="crimson">Crimson Theme</option>
                            <option value="obsidian">Obsidian Theme</option>
                          </select>
                        </div>

                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 pt-1 min-w-0">
                          <ImageFieldWithUpload
                            label="Left Slide Image"
                            value={slide.leftImage}
                            onChange={(url) => updateHeroSlide(idx, { leftImage: url })}
                            onUploadError={setErrorBanner}
                          />
                          <ImageFieldWithUpload
                            label="Right Slide Image"
                            value={slide.rightImage}
                            onChange={(url) => updateHeroSlide(idx, { rightImage: url })}
                            onUploadError={setErrorBanner}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-6 py-3 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg"
                >
                  Save All Brand &amp; Banner Settings
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

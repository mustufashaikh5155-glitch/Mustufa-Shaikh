// Synchronized validation bounds matching firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugPattern: /^[a-z0-9-]+$/,
  promoPattern: /^[A-Z0-9_-]+$/,
  orderNumberPattern: /^[A-Z0-9-]+$/,
  categoryName: { min: 2, max: 40 },
  categoryDesc: { min: 0, max: 200 },
  bannerTitle: { min: 2, max: 100 },
  bannerDesc: { min: 0, max: 240 },
  pizzaName: { min: 2, max: 80 },
  pizzaDesc: { min: 5, max: 400 },
  imageUrl: { min: 1, max: 500 },
  offerTitle: { min: 2, max: 80 },
  offerSubtitle: { min: 4, max: 180 },
  promoCode: { min: 2, max: 24 },
  discountText: { min: 2, max: 40 },
  branchName: { min: 2, max: 80 },
  branchCity: { min: 2, max: 60 },
  branchAddress: { min: 5, max: 200 },
  phone: { min: 5, max: 30 },
  hours: { min: 2, max: 80 },
  mapsUrl: { min: 10, max: 400 },
  customerName: { min: 2, max: 80 },
  deliveryAddress: { min: 5, max: 240 },
  notes: { min: 0, max: 300 },
  email: { min: 5, max: 120 },
  subject: { min: 2, max: 100 },
  message: { min: 5, max: 1000 },
} as const;

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.includes('..')) return false;
  if (trimmed.startsWith('/src/assets/')) return true;
  if (trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, FIELD_LIMITS.categoryName.max);
}

export function generateDocId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36);
  return `${prefix}-${stamp}-${random}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export const ALLOWED_BANNER_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;
export const ALLOWED_BANNER_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_BANNER_FILE_BYTES = 5 * 1024 * 1024;
export const MIN_BANNER_WIDTH = 300;
export const MIN_BANNER_HEIGHT = 150;
export const RECOMMENDED_BANNER_LABEL = '1200 × 600 px (2:1 or 16:9)';

export interface BannerImageValidationResult {
  valid: boolean;
  width?: number;
  height?: number;
  error?: string;
  warning?: string;
}

export function validateBannerImageFile(file: File): Promise<BannerImageValidationResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const hasAllowedExt = (ALLOWED_BANNER_EXTENSIONS as readonly string[]).includes(ext);
  const hasAllowedMime = (ALLOWED_BANNER_MIME_TYPES as readonly string[]).includes(file.type.toLowerCase());

  if (!hasAllowedExt || (file.type && !hasAllowedMime)) {
    return Promise.resolve({
      valid: false,
      error: 'Please upload a valid JPG, JPEG, PNG, or WEBP image.',
    });
  }

  if (file.size === 0 || file.size > MAX_BANNER_FILE_BYTES) {
    return Promise.resolve({
      valid: false,
      error: 'Image size must be between 1 KB and 5 MB.',
    });
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(objectUrl);

      if (!width || !height || width < MIN_BANNER_WIDTH || height < MIN_BANNER_HEIGHT) {
        resolve({
          valid: false,
          width,
          height,
          error: `Image is too small (${width} × ${height} px). Minimum size is ${MIN_BANNER_WIDTH} × ${MIN_BANNER_HEIGHT} px. Recommended: ${RECOMMENDED_BANNER_LABEL}.`,
        });
        return;
      }

      const ratio = width / height;
      const warning =
        ratio < 1.15 || ratio > 3.5
          ? `Uploaded image is ${width} × ${height} px. It will be cropped neatly to fit the banner container; ${RECOMMENDED_BANNER_LABEL} gives the best framing.`
          : undefined;

      resolve({ valid: true, width, height, warning });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        valid: false,
        error: 'Could not read image dimensions. Please choose a valid JPG, JPEG, PNG, or WEBP file.',
      });
    };
    img.src = objectUrl;
  });
}

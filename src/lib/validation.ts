// Synchronized validation bounds matching firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  slugPattern: /^[a-z0-9-]+$/,
  promoPattern: /^[A-Z0-9_-]+$/,
  orderNumberPattern: /^[A-Z0-9-]+$/,
  categoryName: { min: 2, max: 40 },
  categoryDesc: { min: 0, max: 200 },
  pizzaName: { min: 2, max: 80 },
  pizzaDesc: { min: 5, max: 320 },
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
  if (trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_HERO_SLIDES,
  DEFAULT_SETTINGS,
  INITIAL_BRANCHES,
  INITIAL_OFFERS,
  INITIAL_PIZZAS,
} from './src/data/seedCatalog';
import {
  checkDeliveryCoverage,
  formatBranchHoursSummary,
  getAreasForCity,
  getAvailableCities,
  isDisallowedLocationLabel,
  isValidLocationSelection,
  normalizeAreaDisplay,
  normalizeAreaKey,
  OPERATING_DAYS_OPTIONS,
  resolveBranchZones,
} from './src/lib/locationCoverage';
import { calculateAuthoritativeQuote } from './src/lib/pricing';
import type {
  Branch,
  CustomerAccount,
  CustomizationOption,
  DeliveryZone,
  HeroSlide,
  MenuItemType,
  Offer,
  OtpChannel,
  Pizza,
  SelectedCustomization,
  StorefrontSettings,
} from './src/types/restaurant';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const BOOTSTRAP_ADMIN_EMAIL = 'mustufashaikh5155@gmail.com';
const UPLOAD_DIR = path.resolve(__dirname, 'public', 'uploads');
const DATA_DIR = path.resolve(__dirname, 'data');
const CUSTOMERS_FILE = path.resolve(DATA_DIR, 'customers.json');
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Server-only signing keys (never exposed to browser)
const SIGNING_SECRET =
  process.env.ORDER_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_SECRET =
  process.env.OTP_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_SECRET =
  process.env.SESSION_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const CUSTOMER_SESSION_COOKIE = 'ph_customer_session';
const CUSTOMER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const PHONE_OTP_TTL_MS = 5 * 60 * 1000;
const EMAIL_OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const PHONE_PROOF_TTL_MS = 30 * 60 * 1000;

interface FirebaseConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseConfig | null {
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<FirebaseConfig>;
    if (!raw.projectId || !raw.apiKey) return null;
    return {
      projectId: raw.projectId,
      apiKey: raw.apiKey,
      firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
    };
  } catch {
    return null;
  }
}

const FIREBASE_CONFIG = loadFirebaseConfig();

// ==========================================
// SERVER-SIDE CUSTOMER STORE (PASSWORDLESS)
// ==========================================
interface StoredCustomerRecord extends CustomerAccount {
  lastLoginAtMs: number;
}

function loadCustomersMap(): Map<string, StoredCustomerRecord> {
  const map = new Map<string, StoredCustomerRecord>();
  try {
    if (!CUSTOMERS_FILE.startsWith(DATA_DIR + path.sep)) return map;
    if (!fs.existsSync(CUSTOMERS_FILE)) return map;
    const raw = JSON.parse(fs.readFileSync(CUSTOMERS_FILE, 'utf8')) as StoredCustomerRecord[];
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec?.email && rec?.id) {
          map.set(rec.email.toLowerCase(), rec);
        }
      }
    }
  } catch {
    // ignore corrupt/empty store
  }
  return map;
}

const customersByEmail = loadCustomersMap();

function persistCustomersMap(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!CUSTOMERS_FILE.startsWith(DATA_DIR + path.sep)) return;
    const list = Array.from(customersByEmail.values());
    fs.writeFileSync(CUSTOMERS_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist customers store:', err);
  }
}

// ==========================================
// OTP CHALLENGES, RATE LIMITERS & PROOFS
// ==========================================
interface OtpChallenge {
  id: string;
  kind: 'phone' | 'email_register' | 'email_login';
  channel: OtpChannel | 'email';
  target: string;
  pendingName?: string;
  otpHash: string;
  attempts: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  consumed: boolean;
}

interface VerifiedPhoneNonce {
  phone: string;
  channel: OtpChannel;
  expiresAtMs: number;
  consumed: boolean;
}

const otpChallenges = new Map<string, OtpChallenge>();
const targetCooldowns = new Map<string, number>();
const rateLimitBuckets = new Map<string, number[]>();
const verifiedPhoneNonces = new Map<string, VerifiedPhoneNonce>();

function cleanupExpiredOtpState(): void {
  const now = Date.now();
  for (const [id, ch] of otpChallenges.entries()) {
    if (ch.consumed || ch.expiresAtMs < now - 60_000) {
      otpChallenges.delete(id);
    }
  }
  for (const [key, until] of targetCooldowns.entries()) {
    if (until < now) targetCooldowns.delete(key);
  }
  for (const [nonce, entry] of verifiedPhoneNonces.entries()) {
    if (entry.consumed || entry.expiresAtMs < now - 60_000) {
      verifiedPhoneNonces.delete(nonce);
    }
  }
  for (const [bucketKey, stamps] of rateLimitBuckets.entries()) {
    const fresh = stamps.filter((t) => t > now - 15 * 60_000);
    if (fresh.length === 0) rateLimitBuckets.delete(bucketKey);
    else rateLimitBuckets.set(bucketKey, fresh);
  }
}

function checkRateLimit(bucketKey: string, maxRequests: number, windowMs: number): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const prev = (rateLimitBuckets.get(bucketKey) ?? []).filter((t) => t > now - windowMs);
  if (prev.length >= maxRequests) {
    const oldest = prev[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateLimitBuckets.set(bucketKey, prev);
    return { allowed: false, retryAfterSeconds };
  }
  prev.push(now);
  rateLimitBuckets.set(bucketKey, prev);
  return { allowed: true, retryAfterSeconds: 0 };
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function normalizePhone(raw: string): string | null {
  const stripped = raw.replace(/[\s\-().]/g, '').trim();
  if (!stripped) return null;
  if (stripped.startsWith('00')) {
    const candidate = `+${stripped.slice(2)}`;
    return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
  }
  if (/^03\d{9}$/.test(stripped)) {
    return `+92${stripped.slice(1)}`;
  }
  if (/^92\d{10}$/.test(stripped)) {
    return `+${stripped}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(stripped)) {
    return stripped;
  }
  return null;
}

function normalizeEmail(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 120) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return null;
  return clean;
}

function maskPhone(e164: string): string {
  if (e164.length <= 6) return '***';
  return `${e164.slice(0, 4)}••••${e164.slice(-3)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}•••@${domain}`;
}

function hashOtp(challengeId: string, target: string, otp: string): string {
  return crypto
    .createHmac('sha256', OTP_SECRET)
    .update(`${challengeId}:${target}:${otp}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function signTokenPayload(payload: object, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTokenPayload<T>(token: string, secret: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!safeEqualHex(sig, expectedSig)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setCustomerSessionCookie(res: Response, customerEmail: string): void {
  const token = signTokenPayload(
    {
      email: customerEmail,
      iat: Date.now(),
      exp: Date.now() + CUSTOMER_SESSION_TTL_MS,
    },
    SESSION_SECRET,
  );
  const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(
      token,
    )}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearCustomerSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${CUSTOMER_SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

// ==========================================
// REAL OTP PROVIDER DISPATCHERS
// ==========================================
function getProviderAvailability() {
  const smsAvailable = Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_FROM_NUMBER || process.env.TWILIO_MESSAGING_SERVICE_SID),
  );
  const whatsappAvailable = Boolean(
    (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) ||
      (process.env.TWILIO_ACCOUNT_SID &&
        process.env.TWILIO_AUTH_TOKEN &&
        process.env.TWILIO_WHATSAPP_FROM),
  );
  const emailOtpAvailable = Boolean(
    process.env.RESEND_API_KEY || process.env.BREVO_API_KEY || process.env.SENDGRID_API_KEY,
  );
  return { smsAvailable, whatsappAvailable, emailOtpAvailable };
}

async function sendRealSmsOtp(toE164: string, otp: string, brandName: string): Promise<void> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_FROM_NUMBER;
  const serviceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;

  if (!accountSid || !authToken || (!fromNumber && !serviceSid)) {
    throw new Error('SMS OTP provider credentials are not configured on the server.');
  }

  const form = new URLSearchParams();
  form.set('To', toE164);
  if (serviceSid) form.set('MessagingServiceSid', serviceSid);
  else if (fromNumber) form.set('From', fromNumber);
  form.set(
    'Body',
    `${brandName}: Your mobile verification code is ${otp}. It expires in 5 minutes. Never share this code.`,
  );

  const authHeader = Buffer.from(`${accountSid}:${authToken}`, 'utf8').toString('base64');
  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    console.error('Twilio SMS error:', res.status, errText);
    throw new Error('Unable to deliver SMS verification code via Twilio. Please check number format.');
  }
}

async function sendRealWhatsAppOtp(toE164: string, otp: string, brandName: string): Promise<void> {
  const waToken = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waTemplateName = process.env.WHATSAPP_OTP_TEMPLATE_NAME;
  const waTemplateLang = process.env.WHATSAPP_OTP_TEMPLATE_LANG || 'en_US';

  if (waToken && waPhoneId) {
    const toDigits = toE164.replace(/^\+/, '');
    const payload = waTemplateName
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'template',
          template: {
            name: waTemplateName,
            language: { code: waTemplateLang },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: otp }],
              },
              {
                type: 'button',
                sub_type: 'url',
                index: '0',
                parameters: [{ type: 'text', text: otp }],
              },
            ],
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: toDigits,
          type: 'text',
          text: {
            body: `${brandName}: Your WhatsApp verification code is *${otp}*. Valid for 5 minutes.`,
          },
        };

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(waPhoneId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      console.error('WhatsApp Cloud API error:', res.status, errText);
      throw new Error('Unable to deliver WhatsApp verification code via WhatsApp Business API.');
    }
    return;
  }

  // Fallback to Twilio WhatsApp Business if configured
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const waFrom = process.env.TWILIO_WHATSAPP_FROM;
  if (accountSid && authToken && waFrom) {
    const fromFormatted = waFrom.startsWith('whatsapp:') ? waFrom : `whatsapp:${waFrom}`;
    const form = new URLSearchParams();
    form.set('From', fromFormatted);
    form.set('To', `whatsapp:${toE164}`);
    form.set(
      'Body',
      `${brandName}: Your WhatsApp verification code is ${otp}. It expires in 5 minutes.`,
    );
    const authHeader = Buffer.from(`${accountSid}:${authToken}`, 'utf8').toString('base64');
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      console.error('Twilio WhatsApp error:', res.status, errText);
      throw new Error('Unable to deliver WhatsApp verification code via Twilio.');
    }
    return;
  }

  throw new Error('WhatsApp Business OTP provider credentials are not configured on the server.');
}

async function sendRealEmailOtp(params: {
  toEmail: string;
  otp: string;
  brandName: string;
  customerName?: string;
  mode: 'register' | 'login';
}): Promise<void> {
  const fromAddress = process.env.EMAIL_FROM || 'no-reply@pizzahouse.local';
  const subject =
    params.mode === 'register'
      ? `Verify your ${params.brandName} account (${params.otp})`
      : `Your ${params.brandName} sign-in code (${params.otp})`;
  const greeting = params.customerName ? `Hello ${params.customerName},` : 'Hello,';
  const textBody = `${greeting}\n\nYour one-time verification code for ${params.brandName} is: ${params.otp}\n\nThis code expires in 10 minutes and can only be used once. No password is needed.`;

  if (process.env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [params.toEmail],
        subject,
        text: textBody,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('Resend API error:', res.status, await res.text());
      throw new Error('Failed to send email verification code.');
    }
    return;
  }

  if (process.env.BREVO_API_KEY) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { email: fromAddress, name: params.brandName },
        to: [{ email: params.toEmail, name: params.customerName || params.toEmail }],
        subject,
        textContent: textBody,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('Brevo API error:', res.status, await res.text());
      throw new Error('Failed to send email verification code.');
    }
    return;
  }

  if (process.env.SENDGRID_API_KEY) {
    const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: params.toEmail }] }],
        from: { email: fromAddress, name: params.brandName },
        subject,
        content: [{ type: 'text/plain', value: textBody }],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('SendGrid API error:', res.status, await res.text());
      throw new Error('Failed to send email verification code.');
    }
    return;
  }

  throw new Error('Email OTP provider is not configured on the server.');
}

// ==========================================
// FIRESTORE REST CATALOG DECODER
// ==========================================
type FirestoreValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
};

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if (val.stringValue !== undefined) return val.stringValue;
  if (val.integerValue !== undefined) return Number(val.integerValue);
  if (val.doubleValue !== undefined) return Number(val.doubleValue);
  if (val.booleanValue !== undefined) return val.booleanValue;
  if (val.arrayValue) {
    return (val.arrayValue.values ?? []).map(decodeFirestoreValue);
  }
  if (val.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeDocument(docObj: {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}): Record<string, unknown> & { id: string } {
  const id = (docObj.name ?? '').split('/').pop() ?? '';
  const out: Record<string, unknown> & { id: string } = { id };
  for (const [k, v] of Object.entries(docObj.fields ?? {})) {
    out[k] = decodeFirestoreValue(v);
  }
  return out;
}

function parseOptionArray(raw: unknown): CustomizationOption[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: String(item.id ?? `opt-${idx}`),
      label: String(item.label ?? ''),
      extraPrice: Number(item.extraPrice ?? 0),
      enabled: item.enabled !== false,
    }))
    .filter((item) => item.label.trim().length > 0);
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((v) => String(v ?? '').trim()).filter(Boolean);
}

function parseAreaFees(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(v);
    if (k.trim() && Number.isFinite(num) && num >= 0) {
      result[k.trim()] = num;
    }
  }
  return result;
}

function parseDeliveryZones(raw: unknown): DeliveryZone[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: DeliveryZone[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = normalizeAreaDisplay(String(rec.name ?? ''));
    const key = normalizeAreaKey(name);
    if (!name || !key || seen.has(key)) continue;
    seen.add(key);
    const feeNum = Number(rec.deliveryFee ?? 0);
    out.push({
      id: String(rec.id ?? `zone-${out.length + 1}`),
      name,
      deliveryFee: Number.isFinite(feeNum) && feeNum >= 0 ? feeNum : 0,
      enabled: rec.enabled !== false,
    });
  }
  return out;
}

function parseHeroSlides(raw: unknown): HeroSlide[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_HERO_SLIDES;
  return raw
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      id: String(s.id ?? `slide-${idx}`),
      kicker: String(s.kicker ?? ''),
      heading: String(s.heading ?? ''),
      description: String(s.description ?? ''),
      offerNote: String(s.offerNote ?? ''),
      leftImage: String(s.leftImage ?? DEFAULT_HERO_SLIDES[0].leftImage),
      leftAlt: String(s.leftAlt ?? 'Artisan pizza'),
      rightImage: String(s.rightImage ?? DEFAULT_HERO_SLIDES[0].rightImage),
      rightAlt: String(s.rightAlt ?? 'Wood-fired dish'),
      accentTone: (s.accentTone === 'obsidian' ? 'obsidian' : 'crimson') as 'crimson' | 'obsidian',
    }));
}

async function fetchCollectionRest(collectionName: string): Promise<(Record<string, unknown> & { id: string })[]> {
  if (!FIREBASE_CONFIG) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CONFIG.projectId,
  )}/databases/${encodeURIComponent(
    FIREBASE_CONFIG.firestoreDatabaseId,
  )}/documents:runQuery`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        limit: 250,
      },
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return [];
  const rows = (await res.json()) as {
    document?: { name?: string; fields?: Record<string, FirestoreValue> };
  }[];
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row): row is { document: { name?: string; fields?: Record<string, FirestoreValue> } } =>
      Boolean(row?.document),
    )
    .map((row) => decodeDocument(row.document));
}

async function fetchDocumentRest(docPath: string): Promise<Record<string, unknown> | null> {
  if (!FIREBASE_CONFIG) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    FIREBASE_CONFIG.projectId,
  )}/databases/${encodeURIComponent(
    FIREBASE_CONFIG.firestoreDatabaseId,
  )}/documents/${docPath}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
  if (!res.ok) return null;
  const docObj = (await res.json()) as {
    name?: string;
    fields?: Record<string, FirestoreValue>;
  };
  return decodeDocument(docObj);
}

async function fetchLiveAuthoritativeCatalog(): Promise<{
  pizzas: Pizza[];
  branches: Branch[];
  offers: Offer[];
  settings: StorefrontSettings;
}> {
  try {
    const [rawPizzas, rawBranches, rawOffers, rawSettings] = await Promise.all([
      fetchCollectionRest('pizzas'),
      fetchCollectionRest('branches'),
      fetchCollectionRest('offers'),
      fetchDocumentRest('settings/storefront'),
    ]);

    const pizzas: Pizza[] =
      rawPizzas.length > 0
        ? rawPizzas.map((d) => {
            const rawDiscount = Number(d.discountPrice);
            const itemType: MenuItemType =
              d.itemType === 'deal' || d.itemType === 'item' ? d.itemType : 'pizza';
            return {
              id: d.id,
              name: String(d.name ?? ''),
              description: String(d.description ?? ''),
              price: Number(d.price ?? 0),
              discountPrice:
                Number.isFinite(rawDiscount) && rawDiscount > 0 ? rawDiscount : undefined,
              itemType,
              categoryId: String(d.categoryId ?? ''),
              categoryName: String(d.categoryName ?? ''),
              imageUrl: String(d.imageUrl ?? ''),
              prepTimeMinutes: Number(d.prepTimeMinutes ?? 15),
              isFeatured: Boolean(d.isFeatured),
              isBestSeller: Boolean(d.isBestSeller),
              isAvailable: d.isAvailable !== undefined ? Boolean(d.isAvailable) : true,
              customizable: d.customizable !== undefined ? Boolean(d.customizable) : true,
              includedItems: parseStringArray(d.includedItems),
              pizzaSlots: Math.max(0, Math.min(6, Number(d.pizzaSlots ?? 0))),
              availableFlavors: parseStringArray(d.availableFlavors),
              sizeOptions: parseOptionArray(d.sizeOptions),
              crustOptions: parseOptionArray(d.crustOptions),
              toppingOptions: parseOptionArray(d.toppingOptions),
              addonOptions: parseOptionArray(d.addonOptions),
              drinkOptions: parseStringArray(d.drinkOptions),
            };
          })
        : INITIAL_PIZZAS;

    const isLiveSeeded = Boolean(rawSettings?.seeded);

    const branches: Branch[] =
      isLiveSeeded || rawBranches.length > 0
        ? rawBranches.map((d) => {
            const parsedZones = parseDeliveryZones(d.deliveryZones);
            const fallbackAreas = parseStringArray(d.deliveryAreas);
            const fallbackFees = parseAreaFees(d.areaDeliveryFees);
            const deliveryZones = resolveBranchZones({
              deliveryZones: parsedZones,
              deliveryAreas: fallbackAreas,
              areaDeliveryFees: fallbackFees,
            });
            const enabledZones = deliveryZones.filter((z) => z.enabled !== false);
            const derivedAreas = enabledZones.map((z) => z.name);
            const derivedFees: Record<string, number> = {};
            for (const z of enabledZones) {
              derivedFees[z.name] = z.deliveryFee;
            }
            const openingTime = String(d.openingTime ?? '12:00');
            const closingTime = String(d.closingTime ?? '01:00');
            const operatingDaysRaw = parseStringArray(d.operatingDays);
            const operatingDays =
              operatingDaysRaw.length > 0
                ? operatingDaysRaw
                : [...OPERATING_DAYS_OPTIONS];
            const rawHours = String(d.hours ?? '');
            const latNum = Number(d.lat);
            const lngNum = Number(d.lng);
            const priorityNum = Number(d.priority);

            return {
              id: d.id,
              name: String(d.name ?? ''),
              city: String(d.city ?? ''),
              address: String(d.address ?? ''),
              phone: String(d.phone ?? ''),
              email: String(d.email ?? ''),
              hours:
                rawHours ||
                formatBranchHoursSummary(openingTime, closingTime, operatingDays),
              openingTime,
              closingTime,
              operatingDays,
              imageUrl: String(d.imageUrl ?? ''),
              mapsUrl: String(d.mapsUrl ?? ''),
              isActive: d.isActive !== undefined ? Boolean(d.isActive) : true,
              isPrimary: Boolean(d.isPrimary),
              priority:
                Number.isFinite(priorityNum) && priorityNum >= 1
                  ? priorityNum
                  : d.isPrimary
                    ? 1
                    : 2,
              deliveryEnabled: Boolean(d.deliveryEnabled ?? true),
              deliveryZones,
              deliveryAreas: derivedAreas,
              areaDeliveryFees: derivedFees,
              estimatedDeliveryMins: Number(d.estimatedDeliveryMins ?? 35),
              lat: Number.isFinite(latNum) && d.lat !== undefined ? latNum : undefined,
              lng: Number.isFinite(lngNum) && d.lng !== undefined ? lngNum : undefined,
              disabledProductIds: parseStringArray(d.disabledProductIds),
            };
          })
        : INITIAL_BRANCHES;

    const offers: Offer[] =
      rawOffers.length > 0
        ? rawOffers.map((d) => {
            const pct = Number(d.discountPercent);
            return {
              id: d.id,
              title: String(d.title ?? ''),
              subtitle: String(d.subtitle ?? ''),
              promoCode: String(d.promoCode ?? ''),
              discountText: String(d.discountText ?? ''),
              discountPercent: Number.isFinite(pct) && pct > 0 ? pct : undefined,
              isActive: Boolean(d.isActive ?? true),
            };
          })
        : INITIAL_OFFERS;

    const settings: StorefrontSettings = rawSettings
      ? {
          brandName: String(rawSettings.brandName ?? DEFAULT_SETTINGS.brandName),
          tagline: String(rawSettings.tagline ?? DEFAULT_SETTINGS.tagline),
          logoUrl: String(rawSettings.logoUrl ?? ''),
          primaryColor: String(rawSettings.primaryColor ?? DEFAULT_SETTINGS.primaryColor),
          accentColor: String(rawSettings.accentColor ?? DEFAULT_SETTINGS.accentColor),
          openingHours: String(rawSettings.openingHours ?? DEFAULT_SETTINGS.openingHours),
          whatsappNumber: String(rawSettings.whatsappNumber ?? DEFAULT_SETTINGS.whatsappNumber),
          supportEmail: String(rawSettings.supportEmail ?? DEFAULT_SETTINGS.supportEmail),
          hqAddress: String(rawSettings.hqAddress ?? DEFAULT_SETTINGS.hqAddress),
          deliveryFee: Number(rawSettings.deliveryFee ?? DEFAULT_SETTINGS.deliveryFee),
          freeDeliveryThreshold: Number(
            rawSettings.freeDeliveryThreshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold,
          ),
          currencySymbol: String(rawSettings.currencySymbol ?? DEFAULT_SETTINGS.currencySymbol),
          heroSlides: parseHeroSlides(rawSettings.heroSlides),
          seeded: Boolean(rawSettings.seeded),
        }
      : DEFAULT_SETTINGS;

    return { pizzas, branches, offers, settings };
  } catch {
    return {
      pizzas: INITIAL_PIZZAS,
      branches: INITIAL_BRANCHES,
      offers: INITIAL_OFFERS,
      settings: DEFAULT_SETTINGS,
    };
  }
}

async function verifyAdminBearerToken(authHeader: string | undefined): Promise<boolean> {
  if (!FIREBASE_CONFIG || !authHeader?.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) return false;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        FIREBASE_CONFIG.apiKey,
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!lookupRes.ok) return false;
    const payload = (await lookupRes.json()) as {
      users?: { localId?: string; email?: string; emailVerified?: boolean }[];
    };
    const account = payload.users?.[0];
    if (!account?.localId || !account.emailVerified) return false;
    if (account.email === BOOTSTRAP_ADMIN_EMAIL) return true;

    const adminCheckRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_CONFIG.projectId,
      )}/databases/${encodeURIComponent(
        FIREBASE_CONFIG.firestoreDatabaseId,
      )}/documents/admins/${encodeURIComponent(account.localId)}`,
      {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(3500),
      },
    );
    return adminCheckRes.ok;
  } catch {
    return false;
  }
}

function detectImageExtension(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function verifySameOriginOrHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'PizzaHouse') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

async function startServer() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o755 });
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  // Public non-secret OTP provider availability
  app.get('/api/otp/providers', (_req: Request, res: Response) => {
    res.json(getProviderAvailability());
  });

  // Public dynamic delivery cities, areas, and branch coverage from Admin branch records
  app.get('/api/locations', async (_req: Request, res: Response) => {
    try {
      const catalog = await fetchLiveAuthoritativeCatalog();
      const cities = getAvailableCities(catalog.branches).map((city) => {
        const areas = getAreasForCity(city, catalog.branches).map((area) => {
          const coverage = checkDeliveryCoverage(city, area, catalog.branches);
          const primaryBranch = coverage.matchingBranches[0];
          const areaKey = normalizeAreaKey(area);
          const zone = primaryBranch
            ? resolveBranchZones(primaryBranch).find(
                (z) => z.enabled !== false && normalizeAreaKey(z.name) === areaKey,
              )
            : undefined;
          return {
            name: area,
            deliveryAvailable: coverage.isCovered,
            branchId: primaryBranch?.id ?? null,
            branchName: primaryBranch?.name ?? null,
            deliveryFee: zone ? zone.deliveryFee : null,
            estimatedDeliveryMins: primaryBranch?.estimatedDeliveryMins ?? coverage.estimatedMinutes,
          };
        });
        return {
          name: city,
          areas,
        };
      });
      res.json({
        cities,
        currencySymbol: catalog.settings.currencySymbol,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load active delivery locations.' });
    }
  });

  // ==========================================
  // PASSWORDLESS EMAIL AUTHENTICATION ROUTES
  // ==========================================
  app.get('/api/auth/session', (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[CUSTOMER_SESSION_COOKIE];
    if (!token) {
      res.json({ authenticated: false, customer: null });
      return;
    }
    const parsed = verifyTokenPayload<{ email: string; exp: number }>(
      token,
      SESSION_SECRET,
    );
    if (!parsed || parsed.exp < Date.now()) {
      clearCustomerSessionCookie(res);
      res.json({ authenticated: false, customer: null });
      return;
    }
    const customer = customersByEmail.get(parsed.email.toLowerCase());
    if (!customer) {
      clearCustomerSessionCookie(res);
      res.json({ authenticated: false, customer: null });
      return;
    }
    res.json({ authenticated: true, customer });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    if (!verifySameOriginOrHeader(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
    clearCustomerSessionCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/auth/email/send-otp', async (req: Request, res: Response) => {
    cleanupExpiredOtpState();
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`email-send-ip:${ip}`, 15, 15 * 60_000);
    if (!ipLimit.allowed) {
      res.status(429).json({
        error: `Too many requests. Please wait ${ipLimit.retryAfterSeconds}s before trying again.`,
      });
      return;
    }

    const body = req.body as { mode?: unknown; name?: unknown; email?: unknown };
    const mode = body?.mode === 'register' ? 'register' : 'login';
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : null;
    const rawName = typeof body?.name === 'string' ? body.name.trim() : '';

    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (mode === 'register' && (rawName.length < 2 || rawName.length > 80)) {
      res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
      return;
    }

    const existingCustomer = customersByEmail.get(email);
    if (mode === 'register' && existingCustomer) {
      res.status(409).json({
        error: 'An account with this email already exists. Switch to Sign In to receive a one-time login code.',
      });
      return;
    }
    if (mode === 'login' && !existingCustomer) {
      res.status(404).json({
        error: 'No account found for this email address. Please create a passwordless account first.',
      });
      return;
    }

    const { emailOtpAvailable } = getProviderAvailability();
    if (!emailOtpAvailable) {
      res.status(503).json({
        providerConfigured: false,
        error:
          'Email OTP provider is not configured on the server yet. Use Continue with Google, or configure RESEND_API_KEY, BREVO_API_KEY, or SENDGRID_API_KEY in server secrets.',
      });
      return;
    }

    const cooldownKey = `email:${email}`;
    const cooldownUntil = targetCooldowns.get(cooldownKey) ?? 0;
    const now = Date.now();
    if (cooldownUntil > now) {
      const waitSec = Math.ceil((cooldownUntil - now) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before requesting a new email verification code.`,
        retryAfterSeconds: waitSec,
      });
      return;
    }

    const targetLimit = checkRateLimit(`email-send-target:${email}`, 5, 15 * 60_000);
    if (!targetLimit.allowed) {
      res.status(429).json({
        error: `Too many codes sent to this email. Please wait ${targetLimit.retryAfterSeconds}s.`,
      });
      return;
    }

    // Invalidate any prior unconsumed challenge for this email
    for (const ch of otpChallenges.values()) {
      if (ch.target === email && ch.channel === 'email' && !ch.consumed) {
        ch.consumed = true;
      }
    }

    const challengeId = crypto.randomUUID();
    const otp = String(crypto.randomInt(100000, 1000000));
    const challenge: OtpChallenge = {
      id: challengeId,
      kind: mode === 'register' ? 'email_register' : 'email_login',
      channel: 'email',
      target: email,
      pendingName: mode === 'register' ? rawName : existingCustomer?.name,
      otpHash: hashOtp(challengeId, email, otp),
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      createdAtMs: now,
      expiresAtMs: now + EMAIL_OTP_TTL_MS,
      consumed: false,
    };

    try {
      const catalog = await fetchLiveAuthoritativeCatalog();
      await sendRealEmailOtp({
        toEmail: email,
        otp,
        brandName: catalog.settings.brandName,
        customerName: challenge.pendingName,
        mode,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to send email OTP.';
      res.status(502).json({ error: message });
      return;
    }

    otpChallenges.set(challengeId, challenge);
    targetCooldowns.set(cooldownKey, now + OTP_RESEND_COOLDOWN_MS);

    res.json({
      challengeId,
      maskedTarget: maskEmail(email),
      channel: 'email',
      expiresInSeconds: Math.floor(EMAIL_OTP_TTL_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  });

  app.post('/api/auth/email/verify-otp', (req: Request, res: Response) => {
    cleanupExpiredOtpState();
    const ip = getClientIp(req);
    const verifyIpLimit = checkRateLimit(`email-verify-ip:${ip}`, 20, 15 * 60_000);
    if (!verifyIpLimit.allowed) {
      res.status(429).json({
        error: `Too many verification attempts. Try again in ${verifyIpLimit.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as { challengeId?: unknown; email?: unknown; otp?: unknown };
    const challengeId = typeof body?.challengeId === 'string' ? body.challengeId.trim() : '';
    const email = typeof body?.email === 'string' ? normalizeEmail(body.email) : null;
    const otp = typeof body?.otp === 'string' ? body.otp.replace(/\s+/g, '') : '';

    if (!challengeId || !email || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }

    const challenge = otpChallenges.get(challengeId);
    if (!challenge || challenge.channel !== 'email' || challenge.target !== email) {
      res.status(400).json({ error: 'Verification code is invalid. Request a new code.' });
      return;
    }
    if (challenge.consumed) {
      res.status(400).json({ error: 'This code has already been used. Request a new code.' });
      return;
    }
    if (Date.now() > challenge.expiresAtMs) {
      challenge.consumed = true;
      res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
      return;
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.consumed = true;
      res.status(429).json({ error: 'Maximum verification attempts reached. Request a new code.' });
      return;
    }

    challenge.attempts += 1;
    const candidateHash = hashOtp(challenge.id, challenge.target, otp);
    if (!safeEqualHex(challenge.otpHash, candidateHash)) {
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      if (remaining === 0) challenge.consumed = true;
      res.status(400).json({
        error:
          remaining > 0
            ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
            : 'Incorrect code. Maximum attempts exceeded; please request a new code.',
      });
      return;
    }

    // Consume immediately to prevent reuse
    challenge.consumed = true;
    const now = Date.now();
    let customer = customersByEmail.get(email);

    if (challenge.kind === 'email_register' || !customer) {
      customer = {
        id: `cust-${crypto.randomUUID()}`,
        name: (challenge.pendingName || email.split('@')[0]).slice(0, 80),
        email,
        authMethod: 'email',
        emailVerified: true,
        createdAtMs: now,
        lastLoginAtMs: now,
      };
    } else {
      customer = {
        ...customer,
        emailVerified: true,
        lastLoginAtMs: now,
      };
    }

    customersByEmail.set(email, customer);
    persistCustomersMap();
    setCustomerSessionCookie(res, customer.email);

    res.json({
      verified: true,
      customer,
    });
  });

  // ==========================================
  // MOBILE NUMBER OTP ROUTES (SMS & WHATSAPP)
  // ==========================================
  app.post('/api/otp/send', async (req: Request, res: Response) => {
    cleanupExpiredOtpState();
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`phone-send-ip:${ip}`, 15, 15 * 60_000);
    if (!ipLimit.allowed) {
      res.status(429).json({
        error: `Too many OTP requests from this network. Try again in ${ipLimit.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as { phone?: unknown; channel?: unknown };
    const channel: OtpChannel = body?.channel === 'whatsapp' ? 'whatsapp' : 'sms';
    const normalizedPhone =
      typeof body?.phone === 'string' ? normalizePhone(body.phone) : null;

    if (!normalizedPhone) {
      res.status(400).json({
        error:
          'Enter a valid mobile number with country code (e.g. +92 300 5550199 or 0300 5550199).',
      });
      return;
    }

    const providers = getProviderAvailability();
    if (channel === 'sms' && !providers.smsAvailable) {
      res.status(503).json({
        providerConfigured: false,
        error:
          'SMS OTP provider is not configured on the server. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in environment secrets.',
      });
      return;
    }
    if (channel === 'whatsapp' && !providers.whatsappAvailable) {
      res.status(503).json({
        providerConfigured: false,
        error:
          'WhatsApp Business OTP provider is not configured on the server. Add WHATSAPP_CLOUD_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID (or TWILIO_WHATSAPP_FROM) in environment secrets.',
      });
      return;
    }

    const cooldownKey = `phone:${normalizedPhone}`;
    const cooldownUntil = targetCooldowns.get(cooldownKey) ?? 0;
    const now = Date.now();
    if (cooldownUntil > now) {
      const waitSec = Math.ceil((cooldownUntil - now) / 1000);
      res.status(429).json({
        error: `Please wait ${waitSec}s before resending a verification code.`,
        retryAfterSeconds: waitSec,
      });
      return;
    }

    const phoneLimit = checkRateLimit(`phone-send-target:${normalizedPhone}`, 5, 15 * 60_000);
    if (!phoneLimit.allowed) {
      res.status(429).json({
        error: `Too many OTP requests for this phone number. Please wait ${phoneLimit.retryAfterSeconds}s.`,
      });
      return;
    }

    // Invalidate any prior active challenges for this phone
    for (const ch of otpChallenges.values()) {
      if (ch.kind === 'phone' && ch.target === normalizedPhone && !ch.consumed) {
        ch.consumed = true;
      }
    }

    const challengeId = crypto.randomUUID();
    const otp = String(crypto.randomInt(100000, 1000000));
    const challenge: OtpChallenge = {
      id: challengeId,
      kind: 'phone',
      channel,
      target: normalizedPhone,
      otpHash: hashOtp(challengeId, normalizedPhone, otp),
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      createdAtMs: now,
      expiresAtMs: now + PHONE_OTP_TTL_MS,
      consumed: false,
    };

    try {
      const catalog = await fetchLiveAuthoritativeCatalog();
      if (channel === 'whatsapp') {
        await sendRealWhatsAppOtp(normalizedPhone, otp, catalog.settings.brandName);
      } else {
        await sendRealSmsOtp(normalizedPhone, otp, catalog.settings.brandName);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to send phone verification code.';
      res.status(502).json({ error: message });
      return;
    }

    otpChallenges.set(challengeId, challenge);
    targetCooldowns.set(cooldownKey, now + OTP_RESEND_COOLDOWN_MS);

    res.json({
      challengeId,
      maskedTarget: maskPhone(normalizedPhone),
      channel,
      expiresInSeconds: Math.floor(PHONE_OTP_TTL_MS / 1000),
      resendCooldownSeconds: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  });

  app.post('/api/otp/verify', (req: Request, res: Response) => {
    cleanupExpiredOtpState();
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit(`phone-verify-ip:${ip}`, 20, 15 * 60_000);
    if (!ipLimit.allowed) {
      res.status(429).json({
        error: `Too many verification attempts. Please try again in ${ipLimit.retryAfterSeconds}s.`,
      });
      return;
    }

    const body = req.body as { challengeId?: unknown; phone?: unknown; otp?: unknown };
    const challengeId = typeof body?.challengeId === 'string' ? body.challengeId.trim() : '';
    const normalizedPhone =
      typeof body?.phone === 'string' ? normalizePhone(body.phone) : null;
    const otp = typeof body?.otp === 'string' ? body.otp.replace(/\s+/g, '') : '';

    if (!challengeId || !normalizedPhone || !/^\d{6}$/.test(otp)) {
      res.status(400).json({ error: 'Enter the 6-digit verification code sent to your mobile number.' });
      return;
    }

    const challenge = otpChallenges.get(challengeId);
    if (!challenge || challenge.kind !== 'phone' || challenge.target !== normalizedPhone) {
      res.status(400).json({ error: 'Verification session is invalid. Request a new code.' });
      return;
    }
    if (challenge.consumed) {
      res.status(400).json({ error: 'This code was already used. Request a new code.' });
      return;
    }
    if (Date.now() > challenge.expiresAtMs) {
      challenge.consumed = true;
      res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
      return;
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.consumed = true;
      res.status(429).json({ error: 'Too many incorrect attempts. Request a new verification code.' });
      return;
    }

    challenge.attempts += 1;
    const candidateHash = hashOtp(challenge.id, challenge.target, otp);
    if (!safeEqualHex(challenge.otpHash, candidateHash)) {
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      if (remaining === 0) challenge.consumed = true;
      res.status(400).json({
        error:
          remaining > 0
            ? `Incorrect OTP code. ${remaining} attempt(s) remaining.`
            : 'Maximum verification attempts exceeded. Please request a new OTP.',
      });
      return;
    }

    // Consume OTP challenge so it cannot be reused
    challenge.consumed = true;

    const now = Date.now();
    const nonce = crypto.randomUUID();
    const expiresAtMs = now + PHONE_PROOF_TTL_MS;
    const phoneChannel = challenge.channel === 'whatsapp' ? 'whatsapp' : 'sms';

    verifiedPhoneNonces.set(nonce, {
      phone: normalizedPhone,
      channel: phoneChannel,
      expiresAtMs,
      consumed: false,
    });

    const phoneVerificationToken = signTokenPayload(
      {
        phone: normalizedPhone,
        channel: phoneChannel,
        nonce,
        iat: now,
        exp: expiresAtMs,
      },
      SIGNING_SECRET,
    );

    res.json({
      verified: true,
      phone: normalizedPhone,
      channel: phoneChannel,
      phoneVerificationToken,
      expiresAtMs,
    });
  });

  // ==========================================
  // AUTHORITATIVE ORDER VERIFICATION
  // ==========================================
  app.post('/api/orders/verify', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        items?: {
          pizzaId?: unknown;
          quantity?: unknown;
          customization?: Partial<SelectedCustomization>;
        }[];
        branchName?: unknown;
        city?: unknown;
        area?: unknown;
        fulfillmentMode?: unknown;
        promoCode?: unknown;
        customerPhone?: unknown;
        phoneVerificationToken?: unknown;
        requirePhoneVerification?: unknown;
        customerCoords?: { lat?: unknown; lng?: unknown };
      };

      if (!Array.isArray(body?.items) || body.items.length === 0) {
        res.status(400).json({ verified: false, error: 'Cart must contain at least one item.' });
        return;
      }

      const requestedItems = body.items.slice(0, 25).map((item) => ({
        pizzaId: String(item.pizzaId ?? ''),
        quantity: Number(item.quantity ?? 1),
        customization: item.customization,
      }));

      const catalog = await fetchLiveAuthoritativeCatalog();
      const fulfillmentMode = body.fulfillmentMode === 'pickup' ? 'pickup' : 'delivery';
      const cityInput = typeof body.city === 'string' ? body.city.trim() : '';
      const areaInput = typeof body.area === 'string' ? body.area.trim() : '';
      const branchNameInput = typeof body.branchName === 'string' ? body.branchName.trim() : '';
      const rawCoords = body.customerCoords;
      const customerCoords =
        rawCoords &&
        typeof rawCoords.lat === 'number' &&
        typeof rawCoords.lng === 'number' &&
        Number.isFinite(rawCoords.lat) &&
        Number.isFinite(rawCoords.lng)
          ? { lat: rawCoords.lat, lng: rawCoords.lng }
          : undefined;

      const matchedBranch = branchNameInput
        ? catalog.branches.find(
            (b) => b.name.trim().toLowerCase() === branchNameInput.toLowerCase(),
          )
        : undefined;

      if (branchNameInput && (!matchedBranch || matchedBranch.isActive === false)) {
        res.status(400).json({
          verified: false,
          error: 'The selected branch is currently disabled or unavailable for orders.',
        });
        return;
      }

      if (
        (cityInput && isDisallowedLocationLabel(cityInput)) ||
        (areaInput && isDisallowedLocationLabel(areaInput))
      ) {
        res.status(400).json({
          verified: false,
          error: 'Please select an active city and delivery area from our available locations.',
        });
        return;
      }

      let resolvedBranchName = branchNameInput;
      if (fulfillmentMode === 'delivery') {
        if (
          !cityInput ||
          !areaInput ||
          !isValidLocationSelection(cityInput, areaInput, catalog.branches)
        ) {
          res.status(400).json({
            verified: false,
            error: "Sorry! We currently don't deliver to your selected city or area.",
          });
          return;
        }
        const coverage = checkDeliveryCoverage(
          cityInput,
          areaInput,
          catalog.branches,
          customerCoords,
        );
        if (!coverage.isCovered) {
          res.status(400).json({
            verified: false,
            error: "Sorry! We currently don't deliver to your selected location.",
          });
          return;
        }
        if (branchNameInput) {
          const selectedBranchCoversArea = coverage.matchingBranches.some(
            (b) => b.name.trim().toLowerCase() === branchNameInput.toLowerCase(),
          );
          if (!selectedBranchCoversArea) {
            res.status(400).json({
              verified: false,
              error: 'The selected branch or delivery area is currently disabled or unavailable.',
            });
            return;
          }
        } else {
          resolvedBranchName = coverage.matchingBranches[0]?.name ?? '';
        }
      } else {
        const activeBranches = catalog.branches.filter((b) => b.isActive !== false);
        if (activeBranches.length === 0) {
          res.status(400).json({
            verified: false,
            error: 'No active restaurant branch is currently available for pickup orders.',
          });
          return;
        }
        if (!resolvedBranchName) {
          resolvedBranchName = activeBranches[0].name;
        }
      }

      const quote = calculateAuthoritativeQuote({
        requestedItems,
        catalogPizzas: catalog.pizzas,
        branches: catalog.branches,
        offers: catalog.offers,
        settings: catalog.settings,
        branchName: resolvedBranchName,
        area: areaInput,
        fulfillmentMode,
        promoCode: typeof body.promoCode === 'string' ? body.promoCode : '',
      });

      const quoteBranch = catalog.branches.find(
        (b) => resolvedBranchName && b.name.trim().toLowerCase() === resolvedBranchName.toLowerCase(),
      );
      if (quoteBranch?.disabledProductIds?.length) {
        const disabledSet = new Set(quoteBranch.disabledProductIds);
        const unavailableAtBranch = quote.items.find((item) => disabledSet.has(item.pizzaId));
        if (unavailableAtBranch) {
          res.status(400).json({
            verified: false,
            error: `${unavailableAtBranch.name} is currently unavailable at ${quoteBranch.name}.`,
          });
          return;
        }
      }

      let phoneVerified = false;
      let verifiedPhone = '';
      let phoneVerificationChannel: OtpChannel | undefined;
      let phoneVerificationProof = '';

      if (body.requirePhoneVerification === true) {
        const normalizedPhone =
          typeof body.customerPhone === 'string' ? normalizePhone(body.customerPhone) : null;
        const token =
          typeof body.phoneVerificationToken === 'string'
            ? body.phoneVerificationToken.trim()
            : '';

        if (!normalizedPhone || !token) {
          res.status(403).json({
            verified: false,
            error: 'Mobile number verification is required before confirming this order.',
          });
          return;
        }

        const tokenPayload = verifyTokenPayload<{
          phone: string;
          channel: OtpChannel;
          nonce: string;
          exp: number;
        }>(token, SIGNING_SECRET);

        if (
          !tokenPayload ||
          tokenPayload.exp < Date.now() ||
          tokenPayload.phone !== normalizedPhone
        ) {
          res.status(403).json({
            verified: false,
            error: 'Phone verification has expired or does not match the mobile number entered.',
          });
          return;
        }

        const nonceRecord = verifiedPhoneNonces.get(tokenPayload.nonce);
        if (
          !nonceRecord ||
          nonceRecord.consumed ||
          nonceRecord.expiresAtMs < Date.now() ||
          nonceRecord.phone !== normalizedPhone
        ) {
          res.status(403).json({
            verified: false,
            error: 'Phone verification token was already used or expired. Please verify your mobile number again.',
          });
          return;
        }

        nonceRecord.consumed = true;
        phoneVerified = true;
        verifiedPhone = normalizedPhone;
        phoneVerificationChannel = nonceRecord.channel;
        phoneVerificationProof = crypto
          .createHmac('sha256', SIGNING_SECRET)
          .update(`${normalizedPhone}:${nonceRecord.channel}:${tokenPayload.nonce}:${quote.totalAmount}`)
          .digest('hex')
          .slice(0, 32);

        // If customer has an active email session, store their verified phone on profile
        const cookies = parseCookies(req.headers.cookie);
        const sessionCookie = cookies[CUSTOMER_SESSION_COOKIE];
        if (sessionCookie) {
          const parsedSession = verifyTokenPayload<{ email: string; exp: number }>(
            sessionCookie,
            SESSION_SECRET,
          );
          if (parsedSession && parsedSession.exp > Date.now()) {
            const cust = customersByEmail.get(parsedSession.email.toLowerCase());
            if (cust) {
              cust.phone = normalizedPhone;
              cust.phoneVerified = true;
              persistCustomersMap();
            }
          }
        }
      }

      const signaturePayload = `${quote.subtotal}:${quote.deliveryFee}:${quote.discountAmount}:${quote.totalAmount}:${quote.items.length}`;
      const quoteSignature = crypto
        .createHmac('sha256', SIGNING_SECRET)
        .update(signaturePayload)
        .digest('hex');

      res.json({
        ...quote,
        quoteSignature,
        phoneVerified,
        verifiedPhone,
        phoneVerificationChannel,
        phoneVerificationProof,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to verify order totals.';
      res.status(400).json({ verified: false, error: message });
    }
  });

  // Authenticated Admin Image Upload
  app.post('/api/upload', async (req: Request, res: Response) => {
    const isAdmin = await verifyAdminBearerToken(req.headers.authorization);
    if (!isAdmin) {
      res.status(403).json({ error: 'Administrator authentication required to upload images.' });
      return;
    }

    const body = req.body as { dataUrl?: unknown };
    if (typeof body?.dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing image payload.' });
      return;
    }

    const match = body.dataUrl.match(
      /^data:(?:image\/[a-zA-Z0-9.+-]+|application\/octet-stream);base64,([A-Za-z0-9+/=\s]+)$/i,
    );
    if (!match) {
      res.status(400).json({ error: 'Only JPG, JPEG, PNG, and WEBP image files are supported.' });
      return;
    }

    const cleanBase64 = match[1].replace(/\s+/g, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Image file size must be between 1 byte and 5 MB.' });
      return;
    }

    const ext = detectImageExtension(buffer);
    if (!ext) {
      res.status(400).json({ error: 'Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WEBP.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${ext}`;
    const resolvedTarget = path.resolve(UPLOAD_DIR, filename);
    if (!resolvedTarget.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid file destination.' });
      return;
    }

    try {
      await fs.promises.mkdir(UPLOAD_DIR, { recursive: true, mode: 0o755 });
      await fs.promises.writeFile(resolvedTarget, buffer);
      res.json({ url: `/uploads/${filename}` });
    } catch (err) {
      console.error('Failed to write uploaded image:', err);
      res.status(500).json({ error: 'Server failed to store the uploaded image. Please try again.' });
    }
  });

  app.use(
    '/uploads',
    express.static(UPLOAD_DIR, {
      dotfiles: 'deny',
      index: false,
      maxAge: '7d',
    }),
  );

  app.use('/data', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Serve Vite in dev or built dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req: Request, res: Response, next: NextFunction) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        next();
      }
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number })?.status;
    if (status === 413) {
      res.status(413).json({ error: 'Image file is too large for upload (max 5 MB).' });
      return;
    }
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

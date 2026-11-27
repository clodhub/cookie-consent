import { rawSettings } from "./settings.ts";

// What the visitor chose: essential cookies are always allowed, every other category is true or false.
export type Consent = { essential: true } & Record<string, boolean>;

export type CookieConsentSettings = { cookieName: string; maxAgeDays: number; categories: string[] };

export const DEFAULT_SETTINGS: CookieConsentSettings = { cookieName: "shop_cookie_consent", maxAgeDays: 365, categories: ["analytics", "marketing"] };

// Browsers keep a cookie for at most 400 days whatever it asks for.
export const MAXIMUM_DAYS = 400;
const DAY_SECONDS = 86_400;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const CATEGORY = /^[a-z][a-z0-9-]{0,31}$/;

// A value still in its {{name}} form (the source, before installation renders it) takes the default.
const unrendered = (value: unknown) => typeof value === "string" && /^\{\{[A-Za-z][A-Za-z0-9_.-]*\}\}$/.test(value);

function checkName(name: unknown): string {
  if (typeof name !== "string" || !NAME.test(name)) throw new RangeError("a consent cookie name is letters, digits and underscores, starting with a letter");
  return name;
}

function checkDays(days: unknown): number {
  if (typeof days !== "number" || !Number.isInteger(days) || days < 1 || days > MAXIMUM_DAYS) throw new RangeError(`maxAgeDays is a whole number from 1 to ${MAXIMUM_DAYS}`);
  return days;
}

// Category names: lower-case words; "essential" is always allowed and cannot be a category.
export function checkCategories(categories: readonly unknown[]): string[] {
  const seen = new Set<string>();
  for (const category of categories) {
    if (typeof category !== "string" || !CATEGORY.test(category)) throw new RangeError(`category ${JSON.stringify(category)} is not a lower-case word`);
    if (category === "essential") throw new RangeError("essential cookies need no consent; essential cannot be a category");
    if (seen.has(category)) throw new RangeError(`category ${category} is listed twice`);
    seen.add(category);
  }
  return [...seen];
}

export function settingsFrom(raw: { cookieName?: unknown; maxAgeDays?: unknown; categories?: unknown }): CookieConsentSettings {
  const pick = <K extends keyof CookieConsentSettings>(key: K): unknown => (raw[key] === undefined || unrendered(raw[key]) ? DEFAULT_SETTINGS[key] : raw[key]);
  const days = pick("maxAgeDays");
  const categories = pick("categories");
  let list: unknown[];
  if (typeof categories === "string") list = categories.trim() === "none" ? [] : categories.split(" ").filter((word) => word !== "");
  else if (Array.isArray(categories)) list = categories;
  else throw new RangeError('categories is a space-separated list of words, or "none"');
  return {
    cookieName: checkName(pick("cookieName")),
    maxAgeDays: checkDays(typeof days === "string" && /^[0-9]{1,3}$/.test(days) ? Number(days) : days),
    categories: checkCategories(list),
  };
}

export const installedSettings = (): CookieConsentSettings => settingsFrom(rawSettings);

// The cookies of a document.cookie string or a Cookie header, in order, values as written.
function cookiePairs(text: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  for (const part of text.split(";")) {
    const at = part.indexOf("=");
    if (at > 0) pairs.push([part.slice(0, at).trim(), part.slice(at + 1).trim()]);
  }
  return pairs;
}

function consentOf(value: unknown): Consent | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const consent: Record<string, boolean> = { essential: true };
  for (const [key, entry] of Object.entries(value)) {
    if (key === "essential") continue;
    if (!CATEGORY.test(key) || typeof entry !== "boolean") return null;
    consent[key] = entry;
  }
  return consent as Consent;
}

// The consent stored in the named cookie, or null when there is none or it cannot be read. With two cookies of the name
// (the parent-domain one and the host-only one), the first that reads wins: browsers list the one created first first,
// and consentCookies writes the parent-domain cookie first.
export function readConsent(cookieText: string | null | undefined, name: string): Consent | null {
  checkName(name);
  if (typeof cookieText !== "string") return null;
  for (const [key, value] of cookiePairs(cookieText)) {
    if (key !== name) continue;
    try {
      const consent = consentOf(JSON.parse(decodeURIComponent(value)));
      if (consent) return consent;
    } catch {
      // A cookie that does not decode is passed over.
    }
  }
  return null;
}

const IPV4 = /^[0-9]{1,3}(\.[0-9]{1,3}){3}$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

// The domain one level above the host, which its sibling sites share (shop.example.com and www.example.com share
// example.com). Null for localhost, IP addresses, single-label hosts and hosts directly under a top-level domain.
// Browsers refuse a parent that is a public suffix (netlify.app, co.uk); the host-only cookie still records consent there.
export function parentDomain(hostname: string | null | undefined): string | null {
  if (typeof hostname !== "string") return null;
  const host = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (host === "" || host.includes(":") || host.startsWith("[") || IPV4.test(host)) return null;
  const labels = host.split(".");
  if (!labels.every((label) => LABEL.test(label)) || !/[a-z]/.test(labels[labels.length - 1])) return null;
  if (labels[labels.length - 1] === "localhost" || labels.length < 3) return null;
  return labels.slice(1).join(".");
}

function checkConsent(consent: unknown): Consent {
  const checked = consentOf(consent);
  if (!checked || (consent as { essential?: unknown }).essential === false) throw new RangeError("a consent maps categories to true or false, with essential true");
  return checked;
}

// The strings to assign to document.cookie (or send as Set-Cookie): one for the host's parent domain when it has one, then
// one for the host alone.
export function consentCookies(consent: Consent, options: { name: string; maxAgeDays: number; hostname?: string | null }): string[] {
  const name = checkName(options.name);
  const maxAge = checkDays(options.maxAgeDays) * DAY_SECONDS;
  const value = `${name}=${encodeURIComponent(JSON.stringify(checkConsent(consent)))}`;
  const tail = `Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  const parent = parentDomain(options.hostname);
  return parent ? [`${value}; Domain=${parent}; ${tail}`, `${value}; ${tail}`] : [`${value}; ${tail}`];
}

export function acceptAll(categories: readonly string[]): Consent {
  return Object.fromEntries([["essential", true], ...checkCategories(categories).map((category) => [category, true])]) as Consent;
}

export function rejectAll(categories: readonly string[]): Consent {
  return { essential: true, ...Object.fromEntries(checkCategories(categories).map((category) => [category, false])) } as Consent;
}

// Whether cookies of the category may be set: essential always, any other only when the visitor said yes.
export function allows(consent: Consent | null | undefined, category: string): boolean {
  if (category === "essential") return true;
  return consent?.[category] === true;
}

export type ConsentStore = {
  // The stored consent when it answers every category, else null (the banner shows). The same object until the cookie changes.
  current(): Consent | null;
  // Stores the answer for each configured category: true only where the consent says true. Returns what was stored.
  save(consent: Consent): Consent;
  subscribe(listener: () => void): () => void;
};

export type ConsentStoreOptions = {
  document: { cookie: string };
  name: string;
  categories: readonly string[];
  maxAgeDays: number;
  hostname?: string | null;
};

export function createConsentStore(options: ConsentStoreOptions): ConsentStore {
  const name = checkName(options.name);
  const categories = checkCategories(options.categories);
  const maxAgeDays = checkDays(options.maxAgeDays);
  const hostname = options.hostname === undefined ? (globalThis as { location?: { hostname?: string } }).location?.hostname ?? null : options.hostname;
  const listeners = new Set<() => void>();
  let seen: string | null = null;
  let snapshot: Consent | null = null;
  const decided = (consent: Consent | null) => (consent && categories.every((category) => typeof consent[category] === "boolean") ? consent : null);
  return {
    current() {
      const text = options.document.cookie;
      if (text !== seen) {
        seen = text;
        snapshot = categories.length === 0 ? { essential: true } : decided(readConsent(text, name));
      }
      return snapshot;
    },
    save(consent) {
      const checked = checkConsent(consent);
      const stored = { essential: true, ...Object.fromEntries(categories.map((category) => [category, checked[category] === true])) } as Consent;
      for (const cookie of consentCookies(stored, { name, maxAgeDays, hostname })) options.document.cookie = cookie;
      for (const listener of [...listeners]) listener();
      return stored;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

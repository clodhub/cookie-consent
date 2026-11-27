// The entry module of cookie-consent's web code: everything code outside the component may use.
export {
  DEFAULT_SETTINGS, MAXIMUM_DAYS, acceptAll, allows, consentCookies, createConsentStore, installedSettings, parentDomain, readConsent, rejectAll,
  settingsFrom,
} from "./consent.ts";
export type { Consent, ConsentStore, ConsentStoreOptions, CookieConsentSettings } from "./consent.ts";

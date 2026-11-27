import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SETTINGS, MAXIMUM_DAYS, acceptAll, allows, consentCookies, createConsentStore, installedSettings, parentDomain, readConsent, rejectAll, settingsFrom,
} from "../implementation/web/index.ts";
import { consentBanner } from "../examples/consumer.ts";
import { importRendered, placeholders } from "./render.ts";

const template = new URL("../implementation/web/settings.ts", import.meta.url);
const categories = ["analytics", "marketing"];

// A document.cookie that records what is written to it and lists what a browser on `host` would send back.
function page(host: string) {
  const written: string[] = [];
  const jar = new Map<string, string>();
  return {
    written,
    document: {
      get cookie() {
        return [...jar.entries()].map(([key, value]) => `${key.split("|")[0]}=${value}`).join("; ");
      },
      set cookie(text: string) {
        written.push(text);
        const [pair, ...attributes] = text.split("; ");
        const [name, value] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
        const domain = attributes.find((item) => item.startsWith("Domain="))?.slice(7) ?? host;
        if (host !== domain && !host.endsWith("." + domain)) return;
        jar.set(`${name}|${domain}`, value);
      },
    },
  };
}

test("the settings template renders to the defaults; categories are a space-separated list or none", async () => {
  assert.deepEqual(placeholders(template).sort(), ["categories", "cookieName", "maxAgeDays"]);
  // The defaults declared in authoring/spec.json collect.
  const rendered = await importRendered<{ rawSettings: Record<string, string> }>(template, { cookieName: "shop_cookie_consent", maxAgeDays: 365, categories: "analytics marketing" });
  assert.deepEqual(settingsFrom(rendered.rawSettings), DEFAULT_SETTINGS);
  assert.deepEqual(installedSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(settingsFrom({ categories: "none" }).categories, []);
  assert.deepEqual(settingsFrom({ categories: "  analytics   functional " }).categories, ["analytics", "functional"]);
  assert.deepEqual(settingsFrom({ categories: ["marketing"] }).categories, ["marketing"]);
  assert.equal(settingsFrom({ maxAgeDays: String(MAXIMUM_DAYS) }).maxAgeDays, 400);
  for (const bad of [{ maxAgeDays: "401" }, { maxAgeDays: 0 }, { maxAgeDays: "1y" }, { cookieName: "1consent" }, { cookieName: "a-b" }, { categories: "essential" },
    { categories: "Marketing" }, { categories: "analytics analytics" }, { categories: 7 }]) {
    assert.throws(() => settingsFrom(bad), RangeError, JSON.stringify(bad));
  }
});

test("the consent model: essential always, other categories only on a yes", () => {
  assert.deepEqual(acceptAll(categories), { essential: true, analytics: true, marketing: true });
  assert.deepEqual(rejectAll(categories), { essential: true, analytics: false, marketing: false });
  assert.equal(allows(null, "essential"), true);
  assert.equal(allows(undefined, "analytics"), false);
  assert.equal(allows(acceptAll(categories), "marketing"), true);
  assert.equal(allows(rejectAll(categories), "analytics"), false);
  assert.equal(allows(acceptAll(categories), "unknown"), false);
  assert.throws(() => rejectAll(["essential"]), RangeError);
  assert.throws(() => acceptAll(["a b"]), RangeError);
});

test("parentDomain gives the host's own parent domain, never for localhost or an address", () => {
  assert.equal(parentDomain("beauty.example.com"), "example.com");
  assert.equal(parentDomain("a.b.example.co.uk"), "b.example.co.uk");
  assert.equal(parentDomain("WWW.Example.Com."), "example.com");
  for (const host of ["example.com", "localhost", "app.localhost", "127.0.0.1", "10.0.0.8", "::1", "[2001:db8::1]", "printer", "", "  ", undefined, null,
    "bad..example.com", "-x.example.com", "shop.example.123"]) {
    assert.equal(parentDomain(host), null, String(host));
  }
});

test("consentCookies writes the parent-domain cookie first, then the host-only one, each with path /, a max-age and SameSite Lax", () => {
  const cookies = consentCookies(acceptAll(categories), { name: "shop_cookie_consent", maxAgeDays: 365, hostname: "beauty.example.com" });
  const value = encodeURIComponent(JSON.stringify({ essential: true, analytics: true, marketing: true }));
  // Path /, max-age a year, SameSite Lax, the domain cookie then the host one.
  assert.deepEqual(cookies, [
    `shop_cookie_consent=${value}; Domain=example.com; Path=/; Max-Age=31536000; SameSite=Lax`,
    `shop_cookie_consent=${value}; Path=/; Max-Age=31536000; SameSite=Lax`,
  ]);
  assert.deepEqual(consentCookies(rejectAll(categories), { name: "c", maxAgeDays: 1, hostname: "localhost" }), [`c=${encodeURIComponent(JSON.stringify(rejectAll(categories)))}; Path=/; Max-Age=86400; SameSite=Lax`]);
  assert.equal(consentCookies({ essential: true }, { name: "c", maxAgeDays: 1 }).length, 1);
  assert.throws(() => consentCookies({ essential: false } as never, { name: "c", maxAgeDays: 1 }), RangeError);
  assert.throws(() => consentCookies({ essential: true, analytics: 1 } as never, { name: "c", maxAgeDays: 1 }), RangeError);
  assert.throws(() => consentCookies(acceptAll(categories), { name: "c", maxAgeDays: 500 }), RangeError);
  assert.throws(() => consentCookies(acceptAll(categories), { name: "c d", maxAgeDays: 1 }), RangeError);
});

test("readConsent reads the cookie consentCookies writes and passes over what does not read", () => {
  const stored = encodeURIComponent(JSON.stringify({ essential: true, analytics: false, marketing: true }));
  assert.deepEqual(readConsent(`NEXT_LOCALE=en; shop_cookie_consent=${stored}`, "shop_cookie_consent"), { essential: true, analytics: false, marketing: true });
  assert.equal(readConsent("NEXT_LOCALE=en", "shop_cookie_consent"), null);
  assert.equal(readConsent("", "shop_cookie_consent"), null);
  assert.equal(readConsent(undefined, "shop_cookie_consent"), null);
  for (const value of ["%7B", "null", "true", "%5B%5D", encodeURIComponent('{"analytics":"yes"}'), encodeURIComponent('{"Bad Key":true}')]) {
    assert.equal(readConsent(`shop_cookie_consent=${value}`, "shop_cookie_consent"), null, value);
  }
  assert.deepEqual(readConsent(`shop_cookie_consent=%7B; shop_cookie_consent=${stored}`, "shop_cookie_consent")?.marketing, true);
  assert.deepEqual(readConsent(`shop_cookie_consent=${encodeURIComponent('{"essential":false,"analytics":true}')}`, "shop_cookie_consent"), { essential: true, analytics: true });
  assert.throws(() => readConsent("x=1", "bad name"), RangeError);
});

test("the store shows the banner until a full answer is saved, keeps one snapshot per cookie text and tells its listeners", () => {
  const visit = page("shop.example.com");
  const store = createConsentStore({ document: visit.document, name: "shop_cookie_consent", categories, maxAgeDays: 365, hostname: "shop.example.com" });
  assert.equal(store.current(), null);
  let calls = 0;
  const stop = store.subscribe(() => calls++);
  const saved = store.save({ essential: true, analytics: true, marketing: false });
  assert.equal(calls, 1);
  assert.equal(visit.written.length, 2);
  assert.ok(visit.written[0].includes("Domain=example.com"));
  const first = store.current();
  assert.deepEqual(first, saved);
  assert.equal(store.current(), first);
  stop();
  store.save(acceptAll(categories));
  assert.equal(calls, 1);
  assert.notEqual(store.current(), first);
  // A category the consent leaves out is stored as refused; one the banner did not ask about is not stored.
  assert.deepEqual(store.save({ essential: true, analytics: true, ads: true } as never), { essential: true, analytics: true, marketing: false });
  assert.deepEqual(store.current(), { essential: true, analytics: true, marketing: false });
  assert.deepEqual(store.save({ essential: true } as never), rejectAll(categories));
  assert.throws(() => store.save({ essential: true, analytics: "yes" } as never), RangeError);
  const wider = createConsentStore({ document: visit.document, name: "shop_cookie_consent", categories: [...categories, "personalisation"], maxAgeDays: 365, hostname: "shop.example.com" });
  assert.equal(wider.current(), null);
  assert.deepEqual(createConsentStore({ document: visit.document, name: "other", categories: [], maxAgeDays: 1, hostname: "shop.example.com" }).current(), { essential: true });
});

test("the store takes the host from location when none is given, and writes one cookie on localhost", () => {
  const visit = page("localhost");
  const holder = globalThis as { location?: unknown };
  const before = holder.location;
  holder.location = { hostname: "localhost" };
  try {
    createConsentStore({ document: visit.document, name: "c", categories, maxAgeDays: 1 }).save(rejectAll(categories));
  } finally {
    holder.location = before;
  }
  assert.equal(visit.written.length, 1);
  assert.equal(visit.written[0].includes("Domain="), false);
  assert.throws(() => createConsentStore({ document: visit.document, name: "c", categories: ["essential"], maxAgeDays: 1 }), RangeError);
});

test("the example banner loads analytics only after consent", () => {
  const visit = page("shop.example.com");
  let loaded = 0;
  const banner = consentBanner({ document: visit.document, hostname: "shop.example.com" }, () => loaded++);
  assert.equal(banner.visible(), true);
  assert.equal(loaded, 0);
  banner.acceptSelected({ analytics: false, marketing: true });
  assert.equal(banner.visible(), false);
  assert.equal(loaded, 0);
  banner.acceptAll();
  assert.equal(loaded, 1);
  const again = consentBanner({ document: visit.document, hostname: "shop.example.com" }, () => loaded++);
  assert.equal(again.visible(), false);
  assert.equal(loaded, 2);
  again.rejectAll();
  assert.equal(loaded, 2);
});

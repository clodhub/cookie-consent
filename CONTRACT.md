# Cookie consent component

## Purpose and facilities
European law asks a site to set cookies that are not essential (analytics, marketing) only after the visitor agrees. This component keeps that choice: a consent maps each category to yes or no, with essential cookies always allowed; `allows(consent, "analytics")` tells the page whether to load a tracker. The choice is stored in one cookie written twice, for the host's parent domain (so `shop.example.com` and `www.example.com` share it) and for the host alone (so it holds where the browser refuses the parent, such as `localhost`, an IP address or a hosting provider's shared domain). `createConsentStore` reads and writes it for a banner and tells subscribers when it changes; the banner itself is the application's, in its own design and words.

Facilities: `cookie-consent` (The consent model (essential always, other categories on a yes), its cookies for the host and its parent domain, and a store a banner subscribes to).

## User inputs
`cookieName` names the consent cookie. `maxAgeDays` is how long the choice is kept before the banner asks again (browsers keep no cookie longer than 400 days). `categories` lists the categories the banner asks about, separated by spaces (`analytics marketing`), or `none` for a shop that sets no optional cookies; adding a category later asks every visitor again.

- `cookieName` (string, identifier; optional; default `shop_cookie_consent`)
- `maxAgeDays` (integer; optional; default `365`)
- `categories` (string, label; optional; default `analytics marketing`)

## Artefacts and dependencies
`component.json` maps every `implementation/` source into `components/cookie-consent/`:

- `implementation/web/consent.ts` -> `components/cookie-consent/web/consent.ts`
- `implementation/web/index.ts` -> `components/cookie-consent/web/index.ts`
- `implementation/web/settings.ts` -> `components/cookie-consent/web/settings.ts`

Dependencies: none.
`tools.lock.json` pins verification tools: node 26.5. Licence: `Apache-2.0` (`LICENCE`, `NOTICE`).

## Provided interfaces
- `interfaces/cookie-consent.json` defines `cookie-consent` (com.clodhub/cookie-consent) version 1.0.0.

## Required interfaces
None.

## Integration
The banner component creates one store on the client with `installedSettings()`: `createConsentStore({ document, name: cookieName, categories, maxAgeDays })` (the host comes from `location.hostname`). It shows while `store.current()` is null (React: `useSyncExternalStore(store.subscribe, store.current, () => null)`), offers accept all, reject all and a choice per category, and calls `store.save(...)`. Scripts that set optional cookies (analytics) start only when `allows(store.current(), category)` is true, and again after each save. A server component reads the same choice from the request with `readConsent(cookieHeader, cookieName)`. Web only: nothing runs on the server except that read.

## Visual definition and connected examples
`visual/definition.json` maps its ports to the provided and required interfaces. `visual/examples/connected.json` connects the component to an illustrative application consumer. Both image formats and a text description are retained under `visual/output/`.

## Infrastructure
No service or account.

## Verification
`tests/web.test.ts` checks the settings template and its forms, the consent model, the parent domain rule (never for localhost, IP addresses or hosts directly under a top-level domain), the two cookies with the source's attributes and order, reading the source's cookie format, the store's snapshot and listeners, the banner showing until every category is answered, a left-out category saved as refused, the host taken from `location`, and the example banner loading analytics only after a yes. The class suite (`classes/cookie-consent-class/check.mjs`) runs the shared contract against a cookie jar that follows browser rules: two sibling sites sharing a choice, a withdrawal on one winning on the other, a new category asking again, expiry, and a host under a public suffix.

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)

## Scenarios and presentation
A visitor to `booking.example.com` accepts analytics; on `www.example.com` the banner does not show again and the tracker starts. She later rejects all on the main site and the booking site stops loading the tracker. A shop without analytics sets `categories` to `none` and shows no banner.

## Updates and removal
Patch updates replace the files only. A changed `cookieName` or a new category shows the banner to every visitor again. Removing the component removes the banner's model; stored cookies expire on their own.

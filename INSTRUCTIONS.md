# Cookie consent instructions

## For the agent
Select this component for the cookie-consent slot of every web shop. Keep `categories` at `analytics marketing` when the shop may add a tracker, or set `none` when it sets only essential cookies. Leave `cookieName` and `maxAgeDays` at their defaults unless the owner asks. Connect the provided `cookie-consent` to the application's banner; no component requires it.

- Select package `pkg:clod/com.clodhub/cookie-consent` version `0.1.0`.
- Settings to configure:
  - `cookieName` (string, identifier; optional; default `shop_cookie_consent`)
  - `maxAgeDays` (integer; optional; default `365`)
  - `categories` (string, label; optional; default `analytics marketing`)
- Connect the provided `cookie-consent` (com.clodhub/cookie-consent 1.0.0) to the application's cookie banner and to the code that loads analytics.
- No accounts or keys are needed.

## For the developer
Nothing to supply. Write the banner's texts in the shop's languages and list every cookie in the cookie policy page. Load analytics or marketing scripts only behind `allows(...)`. To check: open the site in a private window, see the banner, reject all, and confirm in the browser's storage panel that only essential cookies are set.

## How to check
From the component directory:

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)
- `python3 -m clod review <digest> --store STORE --policy POLICY --trusted --allow-network` runs the packaged checks.

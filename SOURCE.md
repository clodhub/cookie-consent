# Source mapping

Reference revision: `219d7dc979278f850fe0efd83c5e11eee26c3217` of `george-mcintyre/totalsculpt` (the totalsculpt.com web monorepo). Paths below are relative to that repository's root.

- `implementation/web/consent.ts` <-
  - the consent cookie, its JSON value, reading it back and writing it for the parent domain then for the host: `web/packages/ui/src/components/cookie-consent.tsx:16-34`;
  - the banner's state (shown until a choice exists, the choice read back into the checkboxes): `:46-58`; the three answers (accept all, accept the selected categories, reject all) with essential always true: `:60-63,88-106`;
  - the categories essential, analytics and marketing: `:5-14,73-85`; analytics and marketing named as the optional kinds of cookie: `web/apps/beauty-center/src/app/[locale]/cookies/page.tsx:498-516`;
  - loading analytics only after consent: `web/.env.example:20-21` (DESIGN names `web/apps/beauty-center/.env.example`; the file is at the monorepo's root).
  - Generalised: the fixed `.total-sculpt.com` domain becomes the parent domain of the current host, and no parent-domain cookie is written for `localhost`, an IP address, a single-label host or a host directly under a top-level domain; the cookie name, lifetime and categories are settings (the source used `ts_cookie_consent`, a year, and two fixed categories); a consent that does not answer every configured category shows the banner again; reading tolerates a second cookie of the same name and unreadable values.
  - Left behind: the React banner and its Tailwind classes. The application renders the banner in its own design and words and reads the store with `useSyncExternalStore`.
- `implementation/web/settings.ts`: new; the settings template clod renders at install.
- `implementation/web/index.ts`: new; the entry module.
- `tests/web.test.ts`: new; checks the source's cookie format and attributes and the generalised domain rule.
- `examples/consumer.ts`: new.

import { allows, acceptAll, createConsentStore, installedSettings, rejectAll } from "../implementation/web/index.ts";
import type { Consent } from "../implementation/web/index.ts";

// A banner's model as a shop's client code uses it: show it until the visitor chooses, load analytics only after a yes.
export function consentBanner(page: { document: { cookie: string }; hostname: string }, loadAnalytics: () => void) {
  const { cookieName, categories, maxAgeDays } = installedSettings();
  const store = createConsentStore({ document: page.document, name: cookieName, categories, maxAgeDays, hostname: page.hostname });
  const apply = () => {
    if (allows(store.current(), "analytics")) loadAnalytics();
  };
  apply();
  store.subscribe(apply);
  return {
    visible: () => store.current() === null,
    categories,
    acceptAll: () => store.save(acceptAll(categories)),
    rejectAll: () => store.save(rejectAll(categories)),
    acceptSelected: (chosen: Record<string, boolean>) =>
      store.save({ ...rejectAll(categories), ...Object.fromEntries(categories.map((category) => [category, chosen[category] === true])) } as Consent),
  };
}

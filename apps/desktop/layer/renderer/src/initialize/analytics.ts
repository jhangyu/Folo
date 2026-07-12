// ponytail: self-hosted fork never initializes third-party analytics/tracking (posthog, firebase
// ga4) or performs any related network calls at startup. `tracker.*` call sites elsewhere remain
// in place but are no-ops: with no adapters registered here, TrackerManager short-circuits without
// making network requests (see packages/internal/tracker/src/manager.ts).
export const initAnalytics = async () => {}

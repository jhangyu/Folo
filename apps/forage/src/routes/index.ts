// Core RSS API routes
export { actionsRoute } from "./actions"
export { categoriesRoute } from "./categories"
export { collectionsRoute } from "./collections"
export { discoverRoute } from "./discover"
export { entriesRoute } from "./entries"
export { feedsRoute } from "./feeds"
export { inboxesRoute } from "./inboxes"
export { listsRoute } from "./lists"
export { readsRoute } from "./reads"
export { subscriptionsRoute } from "./subscriptions"
export { trendingRoute } from "./trending"

// Auth & account routes (owned by impl-auth-routes)
export { authRoute } from "./auth"
export { imageProxyRoute } from "./image-proxy"
export { messagingRoute } from "./messaging"
export { profilesRoute } from "./profiles"
export { settingsRoute } from "./settings"
export { siteIconRoute } from "./site-icon"
export { uploadRoute } from "./upload"

// New routes (phase3-stubs integration)
export { aiRoute } from "./ai"
export { aiTaskRoute } from "./ai-task"
export { rsshubRoute } from "./rsshub"
export { statusRoute } from "./status"

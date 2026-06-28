import { createAuthEndpoint } from "better-auth/api"

import { authConfig } from "../config"

interface Provider {
  id: string
  name: string
  color: string
  icon: string
  icon64: string
  iconDark64?: string
}

/**
 * Better Auth plugin that exposes GET /better-auth/get-providers.
 *
 * Returns a map of enabled auth providers based on the current authConfig.
 * The `credential` provider is always included; OAuth providers are included
 * only when the corresponding clientId env var is set.
 */
export const customGetProviders = {
  id: "customGetProviders",
  endpoints: {
    getProviders: createAuthEndpoint("/get-providers", { method: "GET" }, async (ctx) => {
      const providers: Record<string, Provider> = {}

      // Credential (email/password) is always available
      providers["credential"] = {
        id: "credential",
        name: "Email",
        color: "",
        icon: "",
        icon64: "",
      }

      // Google — enabled only when clientId is configured
      if (authConfig.google.clientId) {
        providers["google"] = {
          id: "google",
          name: "Google",
          color: "#4285F4",
          icon: "",
          icon64: "",
        }
      }

      // GitHub — enabled only when clientId is configured
      if (authConfig.github.clientId) {
        providers["github"] = {
          id: "github",
          name: "GitHub",
          color: "#24292e",
          icon: "",
          icon64: "",
        }
      }

      // Apple — enabled only when clientId is configured
      if (authConfig.apple.clientId) {
        providers["apple"] = {
          id: "apple",
          name: "Apple",
          color: "#000000",
          icon: "",
          icon64: "",
        }
      }

      return ctx.json(providers)
    }),
  },
}

import type { GetHydrateData } from "@client/lib/helper"
import type { AuthProvider } from "@client/query/users"

import { createApiFetch } from "../../../../src/lib/api-client"
import { defineMetadata } from "../../../../src/meta-handler"

const getTypedProviders = async () => {
  const apiFetch = createApiFetch()

  // ponytail: try/catch for self-hosted (auth provider endpoint may be unavailable during SSR)
  try {
    return (await apiFetch("/better-auth/get-providers")) as Record<string, AuthProvider>
  } catch (error) {
    console.warn("Failed to load auth providers for login metadata", error)
    return {}
  }
}

const meta = defineMetadata(async () => {
  const providers = await getTypedProviders()

  return [
    {
      type: "title",
      title: "Login",
    },
    {
      type: "hydrate",
      data: providers,
      path: "/login",
      key: `betterAuth`,
    },
  ] as const
})

export type LoginHydrateData = GetHydrateData<typeof meta>
export default meta

import { FollowAPIError } from "@follow-app/client-sdk"
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister"
import type { OmitKeyof } from "@tanstack/react-query"
import { QueryClient } from "@tanstack/react-query"
import type { PersistQueryClientOptions } from "@tanstack/react-query-persist-client"
import { FetchError } from "ofetch"

import { QUERY_PERSIST_KEY } from "../constants/app"

const defaultStaleTime = 600_000 // 10min
const DO_NOT_RETRY_CODES = new Set([400, 401, 403, 404, 422, 402])

// Chrome/Electron: "Failed to fetch", Firefox: "NetworkError when attempting to fetch resource",
// Safari: "Load failed". These are thrown by the native `fetch()` call itself (before any
// Response exists) when the target host is unreachable, e.g. ECONNREFUSED against a
// misconfigured/offline API server. Neither ofetch's `FetchError` nor `FollowAPIError` wrap
// this case with a distinguishable status, and @follow-app/client-sdk (used by the 5 core data
// queries + get-session) re-throws the raw error as-is, so it must be matched by message here.
const NETWORK_UNREACHABLE_MESSAGE_RE =
  /Failed to fetch|NetworkError when attempting to fetch resource|Load failed|ECONNREFUSED/i
const isNetworkUnreachableError = (error: unknown) =>
  error instanceof Error && NETWORK_UNREACHABLE_MESSAGE_RE.test(error.message)

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retryDelay: 1000,
      staleTime: defaultStaleTime,
      retry(failureCount, error) {
        // Network-unreachable failures (API server down/misconfigured) are not transient in the
        // way a single failed request is — blind-retrying 3x on every query at startup only adds
        // request-storm noise. Reconnection is still handled by refetchOnReconnect, which is
        // untouched here.
        if (isNetworkUnreachableError(error)) {
          return false
        }

        if (
          error instanceof FetchError &&
          (error.statusCode === undefined || DO_NOT_RETRY_CODES.has(error.statusCode))
        ) {
          return false
        }

        if (error instanceof FollowAPIError && DO_NOT_RETRY_CODES.has(error.status)) {
          return false
        }

        return !!(3 - failureCount)
      },
      // throwOnError: import.meta.env.DEV,
    },
  },
})
const localStoragePersister = createSyncStoragePersister({
  storage: window.localStorage,
  key: QUERY_PERSIST_KEY,
})

declare module "@tanstack/react-query" {
  interface Meta {
    queryMeta: { persist?: boolean }
  }

  interface Register extends Meta {}
}

export const persistConfig: OmitKeyof<PersistQueryClientOptions, "queryClient"> = {
  persister: localStoragePersister,
  // 7 day
  maxAge: 7 * 24 * 60 * 60 * 1000,
  dehydrateOptions: {
    shouldDehydrateQuery: (query) => {
      if (!query.meta?.persist) return false
      const queryIsReadyForPersistence = query.state.status === "success"
      if (queryIsReadyForPersistence) {
        return (
          !((query.state?.data as any)?.pages?.length > 1) && query.queryKey?.[0] !== "check-eagle"
        )
      } else {
        return false
      }
    },
  },
}

export { queryClient }

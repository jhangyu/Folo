import { IN_ELECTRON } from "@follow/shared/constants"
import { useEntry } from "@follow/store/entry/hooks"
import { getFeedById } from "@follow/store/feed/getter"
import { useEffect, useMemo } from "react"

import { ipcServices } from "~/lib/client"

export function useRegisterImageReferer(entryId: string, feedId: string) {
  const entry = useEntry(entryId, (state) => ({
    url: state.url,
    media: state.media,
  }))

  const referer = useMemo(() => {
    if (entry?.url) return entry.url
    const feed = getFeedById(feedId)
    return feed?.siteUrl ?? undefined
  }, [entry?.url, feedId])

  const mediaUrls = useMemo(
    () => entry?.media?.map((m) => m.url).filter(Boolean) ?? [],
    [entry?.media],
  )

  useEffect(() => {
    if (!IN_ELECTRON || mediaUrls.length === 0 || !referer) return

    const pairs: [string, string][] = mediaUrls.map((url) => [url, referer])
    ipcServices?.imageReferer.register(pairs)

    return () => {
      ipcServices?.imageReferer.clear(mediaUrls)
    }
  }, [mediaUrls, referer])
}

import { FeedViewType } from "@follow/constants"
import { WEB_BUILD } from "@follow/shared/constants"
import { env } from "@follow/shared/env.desktop"
import { useEntry } from "@follow/store/entry/hooks"
import { getFeedById } from "@follow/store/feed/getter"
import { getSelfHostedProxyUrl, imageRefererMatches } from "@follow/utils/img-proxy"
import { useMemo } from "react"
import type { JSX } from "react/jsx-runtime"

import { useSpotlightSettingKey } from "~/atoms/settings/spotlight"
import {
  MarkdownImageRecordContext,
  MarkdownRenderActionContext,
} from "~/components/ui/markdown/context"
import type { HTMLProps } from "~/components/ui/markdown/HTML"
import { HTML } from "~/components/ui/markdown/HTML"
import type { MarkdownImage, MarkdownRenderActions } from "~/components/ui/markdown/types"
import { useRegisterImageReferer } from "~/hooks/biz/useRegisterImageReferer"

import { TimeStamp } from "./components/TimeStamp"
import { EntryInfoContext } from "./context"
import { useImageContextMenu } from "./hooks/useImageContextMenu"
import type { EntryContentRendererProps } from "./types"

export function EntryContentHTMLRenderer<AS extends keyof JSX.IntrinsicElements = "div">({
  view,
  feedId,
  entryId,
  children,
  ...props
}: EntryContentRendererProps & HTMLProps<AS>) {
  const spotlightRules = useSpotlightSettingKey("spotlights")
  const entry = useEntry(entryId, (state) => {
    const images =
      state.media?.reduce(
        (acc, media) => {
          if (media.height && media.width) {
            acc[media.url] = media
          }
          return acc
        },
        {} as Record<string, MarkdownImage>,
      ) ?? {}

    const { url } = state

    return {
      images,
      url,
    }
  })

  useRegisterImageReferer(entryId, feedId)

  const images: Record<string, MarkdownImage> = useMemo(() => entry?.images ?? {}, [entry])
  const onImageContextMenu = useImageContextMenu(entry?.url)
  const actions: MarkdownRenderActions = useMemo(() => {
    return {
      isAudio() {
        return view === FeedViewType.Audios
      },
      transformUrl(url) {
        if (!url || url.startsWith("http")) return url

        const feed = getFeedById(feedId)
        if (url.startsWith("/") && feed?.siteUrl) return safeUrl(url, feed.siteUrl)

        if (url?.startsWith(".") && entry?.url) return safeUrl(url, entry?.url)

        return url
      },
      proxyImageUrl(src: string) {
        if (!WEB_BUILD) return src
        const match = imageRefererMatches.find((r) => r.url.test(src))
        if (!match) return src
        const referer = entry?.url || getFeedById(feedId)?.siteUrl || match.referer
        return getSelfHostedProxyUrl({
          url: src,
          referer,
          proxyBase: `${env.VITE_API_URL}/image-proxy`,
        })
      },
      ensureAndRenderTimeStamp,
      onImageContextMenu,
    }
  }, [entry, feedId, onImageContextMenu, view])
  return (
    // eslint-disable-next-line @eslint-react/no-context-provider
    <MarkdownImageRecordContext.Provider value={images}>
      <MarkdownRenderActionContext value={actions}>
        <EntryInfoContext value={useMemo(() => ({ feedId, entryId }), [feedId, entryId])}>
          {/*  @ts-expect-error */}
          <HTML {...props} spotlightRules={spotlightRules}>
            {children}
          </HTML>
        </EntryInfoContext>
      </MarkdownRenderActionContext>
    </MarkdownImageRecordContext.Provider>
  )
}

const safeUrl = (url: string, baseUrl: string) => {
  try {
    return new URL(url, baseUrl).href
  } catch {
    return url
  }
}

const ensureAndRenderTimeStamp = (children: string) => {
  const firstPart = children.replace(" ", " ").split(" ")[0]
  // 00:00 , 00:00:00
  if (!firstPart) {
    return
  }
  const isTime = isValidTimeString(firstPart.trim())
  if (isTime) {
    return (
      <>
        <TimeStamp time={firstPart} />
        <span>{children.slice(firstPart.length)}</span>
      </>
    )
  }
  return false
}
function isValidTimeString(time: string): boolean {
  const timeRegex = /^\d{1,2}:[0-5]\d(?::[0-5]\d)?$/
  return timeRegex.test(time)
}

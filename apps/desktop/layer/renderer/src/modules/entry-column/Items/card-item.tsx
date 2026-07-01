import { Skeleton } from "@follow/components/ui/skeleton/index.jsx"
import { useEntry } from "@follow/store/entry/hooks"
import { useFeedById } from "@follow/store/feed/hooks"
import { cn } from "@follow/utils/utils"
import { useSetAtom } from "jotai"
import { useCallback } from "react"

import { cardLightboxEntryIdAtom } from "~/atoms/card-lightbox"
import { useGeneralSettingKey } from "~/atoms/settings/general"
import { RelativeTime } from "~/components/ui/datetime"
import { Media } from "~/components/ui/media/Media"
import { useEntryIsRead } from "~/hooks/biz/useAsRead"
import { proxyImageUrlIfNeeded } from "~/lib/img-proxy"
import { FeedIcon } from "~/modules/feed/feed-icon"
import { FeedTitle } from "~/modules/feed/feed-title"

import type { EntryItemStatelessProps, UniversalItemProps } from "../types"

export function CardItem({ entryId }: UniversalItemProps) {
  const setLightboxEntryId = useSetAtom(cardLightboxEntryIdAtom)
  const entry = useEntry(entryId, (state) => ({
    id: state.id,
    title: state.title,
    description: state.description,
    media: state.media,
    feedId: state.feedId,
    publishedAt: state.publishedAt,
  }))

  const feed = useFeedById(entry?.feedId)
  const asRead = useEntryIsRead(entryId)
  const dimRead = useGeneralSettingKey("dimRead")

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      setLightboxEntryId(entryId)
    },
    [entryId, setLightboxEntryId],
  )

  if (!entry) return null

  const firstMedia = entry.media?.[0]

  return (
    <div
      onClick={handleClick}
      className={cn(
        "bg-card flex h-[40vh] flex-col overflow-hidden rounded-xl",
        "border border-border/20 shadow-sm transition-shadow duration-200",
        "hover:shadow-md dark:shadow-none dark:hover:border-border/60",
        asRead && "opacity-60",
      )}
    >
      {/* Thumbnail area — scales slightly on card hover via group-hover */}
      {firstMedia ? (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-xl">
          <Media
            thumbnail
            src={proxyImageUrlIfNeeded(firstMedia.url)}
            type={firstMedia.type}
            previewImageUrl={firstMedia.preview_image_url}
            className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            mediaContainerClassName="w-full h-full"
            loading="lazy"
            proxy={{ width: 600, height: 400 }}
            height={firstMedia.height}
            width={firstMedia.width}
            blurhash={firstMedia.blurhash}
          />
        </div>
      ) : (
        /* No-thumbnail: gradient background + centred feed icon */
        <div className="from-muted to-muted/50 flex min-h-0 flex-1 items-center justify-center rounded-t-xl bg-gradient-to-br">
          <FeedIcon target={feed} noMargin className="size-12 opacity-30" />
        </div>
      )}

      {/* Text area */}
      <div className="shrink-0 p-3">
        {/* Source + time row */}
        <div
          className={cn(
            "flex items-center gap-1 truncate text-xs",
            asRead ? "text-text-tertiary" : "text-text-secondary",
          )}
        >
          <FeedIcon target={feed} noMargin className="mr-0 size-3.5 shrink-0" />
          <FeedTitle feed={feed} className="min-w-0 truncate text-xs" />
          <span className="shrink-0">·</span>
          <span className="shrink-0 whitespace-nowrap">
            {!!entry.publishedAt && <RelativeTime date={entry.publishedAt} />}
          </span>
        </div>

        {/* Article title — 2 lines max */}
        <div
          className={cn(
            "mt-1 line-clamp-2 text-sm font-medium",
            asRead && dimRead ? "text-text-tertiary" : asRead ? "text-text-secondary" : "text-text",
          )}
        >
          {entry.title}
        </div>

        {/* Description — 1 line max */}
        {entry.description && (
          <div
            className={cn(
              "mt-0.5 line-clamp-1 text-xs",
              asRead ? "text-text-tertiary" : "text-text-secondary",
            )}
          >
            {entry.description}
          </div>
        )}
      </div>
    </div>
  )
}

// Grid handles sizing — no max-width constraint needed on individual cards
CardItem.wrapperClassName = ""

/**
 * CardItemStateLess — same card visual but receives entry/feed props directly.
 * Used for SSR rendering in apps/ssr.
 */
export function CardItemStateLess({ entry, feed }: EntryItemStatelessProps) {
  const firstMedia = entry.media?.[0]

  return (
    <div className="bg-card flex h-[40vh] flex-col overflow-hidden rounded-xl border border-border/20 shadow-sm">
      {firstMedia ? (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-t-xl">
          <Media
            thumbnail
            src={proxyImageUrlIfNeeded(firstMedia.url)}
            type={firstMedia.type}
            previewImageUrl={firstMedia.preview_image_url}
            className="size-full object-cover"
            mediaContainerClassName="w-full h-full"
            loading="lazy"
            proxy={{ width: 600, height: 400 }}
            height={firstMedia.height}
            width={firstMedia.width}
            blurhash={firstMedia.blurhash}
          />
        </div>
      ) : (
        <div className="from-muted to-muted/50 flex min-h-0 flex-1 items-center justify-center rounded-t-xl bg-gradient-to-br">
          <FeedIcon target={feed} noMargin className="size-12 opacity-30" />
        </div>
      )}

      <div className="shrink-0 p-3">
        <div className="flex items-center gap-1 truncate text-xs text-text-secondary">
          <FeedIcon target={feed} noMargin className="mr-0 size-3.5 shrink-0" />
          <FeedTitle feed={feed} className="min-w-0 truncate text-xs" />
          {!!entry.publishedAt && (
            <>
              <span className="shrink-0">·</span>
              <span className="shrink-0 whitespace-nowrap">
                <RelativeTime date={entry.publishedAt} />
              </span>
            </>
          )}
        </div>

        <div className="mt-1 line-clamp-2 text-sm font-semibold text-text">{entry.title}</div>

        {entry.description && (
          <div className="mt-0.5 line-clamp-1 text-xs text-text-secondary">{entry.description}</div>
        )}
      </div>
    </div>
  )
}

/**
 * CardItemSkeleton — JSX element (not a component) for loading placeholder.
 * Same card shape with Skeleton components, used inside the CSS Grid layout.
 */
export const CardItemSkeleton = (
  <div className="bg-card flex h-[40vh] flex-col overflow-hidden rounded-xl border border-border/20">
    {/* Thumbnail skeleton */}
    <Skeleton className="min-h-0 flex-1 rounded-b-none rounded-t-xl" />

    {/* Text area skeleton */}
    <div className="shrink-0 space-y-2 p-3">
      {/* Source + time row */}
      <div className="flex items-center gap-1">
        <Skeleton className="size-3.5 shrink-0 rounded-sm" />
        <Skeleton className="h-3 w-24" />
        <span className="text-xs text-text-secondary">·</span>
        <Skeleton className="h-3 w-10" />
      </div>
      {/* Title line 1 */}
      <Skeleton className="h-3.5 w-full" />
      {/* Title line 2 */}
      <Skeleton className="h-3.5 w-3/4" />
      {/* Description */}
      <Skeleton className="h-3 w-4/5" />
    </div>
  </div>
)

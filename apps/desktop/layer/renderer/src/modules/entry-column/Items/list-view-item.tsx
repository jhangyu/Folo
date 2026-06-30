import { useScrollViewElement } from "@follow/components/ui/scroll-area/hooks.js"
import { Skeleton } from "@follow/components/ui/skeleton/index.jsx"
import { FeedViewType } from "@follow/constants"
import { useIsEntryStarred } from "@follow/store/collection/hooks"
import { collectionSyncService } from "@follow/store/collection/store"
import { useEntry } from "@follow/store/entry/hooks"
import { unreadSyncService } from "@follow/store/unread/store"
import { cn } from "@follow/utils/utils"
import { useAtomValue, useSetAtom } from "jotai"
import { AnimatePresence } from "motion/react"
import { useCallback, useEffect, useRef } from "react"

import { listExpandedEntryIdAtom, listRecentlyReadEntryIdsAtom } from "~/atoms/list-view"
import { useGeneralSettingKey } from "~/atoms/settings/general"
import { m } from "~/components/common/Motion"
import { RelativeTime } from "~/components/ui/datetime"
import { useEntryIsRead } from "~/hooks/biz/useAsRead"
import { useRouteParams } from "~/hooks/biz/useRouteParams"
import { MoreActions } from "~/modules/entry-content/actions/more-actions"

import { StarIcon } from "../star-icon"
import type { UniversalItemProps } from "../types"
import { ListViewExpand } from "./list-view-expand"

// ---------------------------------------------------------------------------
// ListViewItem
// ---------------------------------------------------------------------------

export function ListViewItem({
  entryId,
  entriesIds = [],
}: UniversalItemProps & { entriesIds?: string[] }) {
  const entry = useEntry(entryId, (state) => ({
    title: state.title,
    description: state.description,
    feedId: state.feedId,
    publishedAt: state.publishedAt,
  }))

  const isRead = useEntryIsRead(entryId)
  const isStarred = useIsEntryStarred(entryId)
  const dimRead = useGeneralSettingKey("dimRead")
  const { view } = useRouteParams()

  const expandedEntryId = useAtomValue(listExpandedEntryIdAtom)
  const setExpandedEntryId = useSetAtom(listExpandedEntryIdAtom)
  const setRecentlyRead = useSetAtom(listRecentlyReadEntryIdsAtom)

  const isExpanded = expandedEntryId === entryId
  const expandRef = useRef<HTMLDivElement>(null)
  const scrollViewport = useScrollViewElement()
  const recentlyReadTimerRef = useRef<ReturnType<typeof setTimeout>>(null)

  const recentlyReadIds = useAtomValue(listRecentlyReadEntryIdsAtom)
  const isRecentlyClosed = recentlyReadIds.has(entryId)

  // ---- handlers ----

  const handleToggleExpand = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()

      if (isExpanded) {
        // collapse
        setExpandedEntryId(null)
        // mark as recently read for 2s highlight
        setRecentlyRead((prev) => {
          const next = new Set(prev)
          next.add(entryId)
          return next
        })
        if (recentlyReadTimerRef.current) clearTimeout(recentlyReadTimerRef.current)
        recentlyReadTimerRef.current = setTimeout(() => {
          setRecentlyRead((prev) => {
            const next = new Set(prev)
            next.delete(entryId)
            return next
          })
        }, 2000)
      } else {
        // If another entry was expanded, mark it as recently read
        if (expandedEntryId) {
          setRecentlyRead((prev) => {
            const next = new Set(prev)
            next.add(expandedEntryId)
            return next
          })
          setTimeout(() => {
            setRecentlyRead((prev) => {
              const next = new Set(prev)
              next.delete(expandedEntryId)
              return next
            })
          }, 2000)
        }
        // expand & mark read
        setExpandedEntryId(entryId)
        unreadSyncService.markEntryAsRead(entryId)
      }
    },
    [entryId, isExpanded, expandedEntryId, setExpandedEntryId, setRecentlyRead],
  )

  const handleToggleStar = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      e.preventDefault()
      if (isStarred) {
        collectionSyncService.unstarEntry({ entryId })
      } else {
        collectionSyncService.starEntry({ entryId, view: view ?? FeedViewType.Articles })
      }
    },
    [entryId, isStarred, view],
  )

  const handleActionClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
  }, [])

  // scroll into view after expand animation
  useEffect(() => {
    if (isExpanded && expandRef.current && scrollViewport) {
      const timer = setTimeout(() => {
        const target = expandRef.current
        if (!target || !scrollViewport) return
        const targetRect = target.getBoundingClientRect()
        const viewportRect = scrollViewport.getBoundingClientRect()
        scrollViewport.scrollTo({
          top: scrollViewport.scrollTop + (targetRect.top - viewportRect.top),
          behavior: "smooth",
        })
      }, 250)
      return () => clearTimeout(timer)
    }
  }, [isExpanded, scrollViewport])

  // cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (recentlyReadTimerRef.current) clearTimeout(recentlyReadTimerRef.current)
    }
  }, [])

  if (!entry) return null

  const read = isRead && !isExpanded
  const dimmed = read && dimRead

  return (
    <>
      {/* Collapsed row — hidden when expanded */}
      {!isExpanded && (
        <div
          onClick={handleToggleExpand}
          className={cn(
            "group/row relative flex h-10 cursor-pointer items-center gap-2 px-4 py-2",
            "transition-colors duration-200",
            // bottom border for grid lines between items
            "border-b border-border/20",
            // hover highlight
            "hover:bg-muted/30 hover:shadow-[inset_0_1px_0_0_theme(colors.border/30),inset_0_-1px_0_0_theme(colors.border/30)]",
            // recently closed highlight
            isRecentlyClosed &&
              "bg-accent/8 duration-2000 dark:bg-accent/12 transition-[background-color]",
            // unread dot
            !isRead &&
              "before:absolute before:left-1.5 before:top-1/2 before:block before:size-1.5 before:-translate-y-1/2 before:rounded-full before:bg-accent before:content-['']",
          )}
        >
          {/* Bookmark / Star toggle */}
          <button
            type="button"
            onClick={handleToggleStar}
            className={cn(
              "flex shrink-0 items-center justify-center rounded p-0.5",
              "transition-colors",
              isStarred ? "text-orange-400" : "text-text-tertiary hover:text-text-secondary",
            )}
          >
            <StarIcon className={cn("text-sm", isStarred ? "text-orange-400" : "text-inherit")} />
          </button>

          {/* Title */}
          <span
            className={cn(
              "min-w-0 truncate text-sm",
              !isRead ? "font-medium text-text" : "text-text",
              dimmed && "text-text-tertiary",
            )}
          >
            {entry.title}
          </span>

          {/* Separator + Description */}
          {entry.description && (
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-xs text-text-secondary",
                dimmed && "text-text-tertiary",
              )}
            >
              <span className="mr-1">·</span>
              {entry.description}
            </span>
          )}

          {/* Spacer when no description */}
          {!entry.description && <span className="flex-1" />}

          {/* Time */}
          <span className={cn("shrink-0 whitespace-nowrap text-xs text-text-tertiary")}>
            {!!entry.publishedAt && <RelativeTime date={entry.publishedAt} />}
          </span>

          {/* More Actions */}
          <div
            onClick={handleActionClick}
            className="shrink-0 text-text-tertiary transition-colors hover:text-text-secondary"
          >
            <MoreActions entryId={entryId} view={view ?? FeedViewType.Articles} />
          </div>
        </div>
      )}

      {/* Expanded content — replaces the row */}
      <AnimatePresence>
        {isExpanded && (
          <m.div
            ref={expandRef}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <ListViewExpand entryId={entryId} entriesIds={entriesIds} />
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}

ListViewItem.wrapperClassName = ""

// ---------------------------------------------------------------------------
// Skeleton
// ---------------------------------------------------------------------------

export const ListViewItemSkeleton = (
  <div className="flex h-10 items-center gap-2 px-4 py-2">
    <Skeleton className="size-1.5 rounded-full" />
    <Skeleton className="size-5 rounded" />
    <Skeleton className="h-3.5 flex-1" />
    <Skeleton className="h-3 w-8" />
    <Skeleton className="size-5 rounded" />
  </div>
)

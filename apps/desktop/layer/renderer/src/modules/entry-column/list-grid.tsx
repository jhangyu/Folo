import { useScrollViewElement } from "@follow/components/ui/scroll-area/hooks.js"
import type { FeedViewType } from "@follow/constants"
import type { FC, ReactNode } from "react"
import { memo, useCallback, useEffect, useRef } from "react"

import { EntryColumnShortcutHandler } from "./EntryColumnShortcutHandler"
import { ListViewItem, ListViewItemSkeleton } from "./Items/list-view-item"
import { EntryItemWrapper } from "./layouts/EntryItemWrapper"
import { EntryEmptyList } from "./list"

export type ListGridProps = {
  entriesIds: string[]
  view: FeedViewType
  feedId: string
  hasNextPage: boolean
  fetchNextPage: () => void
  refetch: () => void
  Footer?: FC | ReactNode
}

/**
 * ListGrid — Single-column list container for List View (FeedViewType.List=6).
 *
 * Renders entries as a vertical list with inline expand/collapse.
 * Uses native scroll + IntersectionObserver for infinite-scroll pagination.
 * Virtual scroll is intentionally omitted: RSS pages are typically ≤50 items.
 */
export const ListGrid: FC<ListGridProps> = memo(
  ({ entriesIds, view, hasNextPage, fetchNextPage, refetch, Footer }) => {
    const scrollRef = useScrollViewElement()
    const sentinelRef = useRef<HTMLDivElement>(null)

    // ── Infinite scroll ──────────────────────────────────────────────────────
    useEffect(() => {
      const sentinel = sentinelRef.current
      if (!sentinel) return

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting && hasNextPage) {
            fetchNextPage()
          }
        },
        {
          root: scrollRef ?? null,
          // Fire a bit before the sentinel fully enters view
          rootMargin: "200px",
          threshold: 0,
        },
      )

      observer.observe(sentinel)
      return () => observer.disconnect()
    }, [hasNextPage, fetchNextPage, scrollRef])

    // ── Keyboard shortcut scroll-to (for EntryColumnShortcutHandler) ─────────
    const handleScrollTo = useCallback(
      (index: number) => {
        const entryId = entriesIds[index]
        if (!entryId || !scrollRef) return
        const el = document.querySelector(`[data-entry-id="${entryId}"]`)
        if (!el) return
        const targetRect = el.getBoundingClientRect()
        const viewportRect = scrollRef.getBoundingClientRect()
        if (targetRect.top < viewportRect.top) {
          scrollRef.scrollTo({
            top: scrollRef.scrollTop + (targetRect.top - viewportRect.top),
            behavior: "smooth",
          })
        } else if (targetRect.bottom > viewportRect.bottom) {
          scrollRef.scrollTo({
            top: scrollRef.scrollTop + (targetRect.bottom - viewportRect.bottom),
            behavior: "smooth",
          })
        }
      },
      [entriesIds, scrollRef],
    )

    // ── Empty state ──────────────────────────────────────────────────────────
    if (entriesIds.length === 0 && !hasNextPage) {
      return (
        <>
          <EntryEmptyList className="relative" />
          <EntryColumnShortcutHandler
            refetch={refetch}
            data={entriesIds}
            handleScrollTo={handleScrollTo}
          />
        </>
      )
    }

    return (
      <>
        {/* ── Single-column list ── */}
        <div className="flex flex-col overflow-x-hidden">
          {entriesIds.map((entryId) => (
            <EntryItemWrapper
              key={entryId}
              entryId={entryId}
              view={view}
              itemClassName="hover:bg-transparent !rounded-none"
            >
              <ListViewItem entryId={entryId} entriesIds={entriesIds} />
            </EntryItemWrapper>
          ))}

          {/* Skeleton items appended at the end while next page loads */}
          {hasNextPage &&
            Array.from({ length: 4 }).map((_, i) => (
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <div key={`list-skeleton-${i}`}>{ListViewItemSkeleton}</div>
            ))}
        </div>

        {/* Sentinel element watched by IntersectionObserver */}
        <div ref={sentinelRef} className="h-1" aria-hidden="true" />

        {/* Footer shown after all pages are loaded */}
        {!hasNextPage && Footer && (
          <div className="px-4 pb-4">{typeof Footer === "function" ? <Footer /> : Footer}</div>
        )}

        <EntryColumnShortcutHandler
          refetch={refetch}
          data={entriesIds}
          handleScrollTo={handleScrollTo}
        />
      </>
    )
  },
)

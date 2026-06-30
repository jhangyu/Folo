import { useScrollViewElement } from "@follow/components/ui/scroll-area/hooks.js"
import type { FeedViewType } from "@follow/constants"
import type { FC, ReactNode } from "react"
import { memo, useCallback, useEffect, useRef } from "react"

import { EntryColumnShortcutHandler } from "./EntryColumnShortcutHandler"
import { CardItem, CardItemSkeleton } from "./Items/card-item"
import { CardLightbox } from "./Items/card-lightbox"
import { EntryItemWrapper } from "./layouts/EntryItemWrapper"
import { EntryEmptyList } from "./list"

export type CardGridProps = {
  entriesIds: string[]
  view: FeedViewType
  feedId: string
  hasNextPage: boolean
  fetchNextPage: () => void
  refetch: () => void
  Footer?: FC | ReactNode
}

/**
 * CardGrid — CSS Grid container for Card View (FeedViewType.Card=7).
 *
 * Replaces the virtualised EntryList for multi-column card display.
 * Uses native scroll + IntersectionObserver for infinite-scroll pagination.
 * Virtual scroll is intentionally omitted: RSS pages are typically ≤50 items.
 */
export const CardGrid: FC<CardGridProps> = memo(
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
        if (!entryId) return
        // EntryItemWrapper places data-entry-id on its outer wrapper div
        const el = document.querySelector(`[data-entry-id="${entryId}"]`)
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "nearest" })
        }
      },
      [entriesIds],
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
        {/* ── CSS Grid ── */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4 p-4">
          {entriesIds.map((entryId) => (
            <EntryItemWrapper
              key={entryId}
              entryId={entryId}
              view={view}
              itemClassName="group hover:bg-transparent"
            >
              <CardItem entryId={entryId} />
            </EntryItemWrapper>
          ))}

          {/* Skeleton cards appended at the end while next page loads */}
          {hasNextPage &&
            Array.from({ length: 8 }).map((_, i) => (
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <div key={`card-skeleton-${i}`}>{CardItemSkeleton}</div>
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

        <CardLightbox entriesIds={entriesIds} />
      </>
    )
  },
)

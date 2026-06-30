import { ActionButton } from "@follow/components/ui/button/action-button.js"
import { useScrollViewElement } from "@follow/components/ui/scroll-area/hooks.js"
import { unreadSyncService } from "@follow/store/unread/store"
import { useSetAtom } from "jotai"
import { memo, useCallback, useMemo } from "react"

import { listExpandedEntryIdAtom, listRecentlyReadEntryIdsAtom } from "~/atoms/list-view"
import { useRouteParams } from "~/hooks/biz/useRouteParams"
import { EntryHeaderActions } from "~/modules/entry-content/actions/header-actions"
import { MoreActions } from "~/modules/entry-content/actions/more-actions"
import { EntryAttachments } from "~/modules/entry-content/components/EntryAttachments"
import { EntryTitle } from "~/modules/entry-content/components/EntryTitle"

import { ArticleContentRenderer } from "./article-content-renderer"

// ---------------------------------------------------------------------------
// ListViewExpand — inline expanded article panel for List View
// ---------------------------------------------------------------------------

export interface ListViewExpandProps {
  entryId: string
  entriesIds: string[]
}

export const ListViewExpand = memo(({ entryId, entriesIds }: ListViewExpandProps) => {
  const { view } = useRouteParams()
  const setExpandedEntryId = useSetAtom(listExpandedEntryIdAtom)
  const setRecentlyReadIds = useSetAtom(listRecentlyReadEntryIdsAtom)
  const scrollViewport = useScrollViewElement()

  const currentIndex = useMemo(() => entriesIds.indexOf(entryId), [entriesIds, entryId])
  const prevId = currentIndex > 0 ? entriesIds[currentIndex - 1] : undefined
  const nextId = currentIndex < entriesIds.length - 1 ? entriesIds[currentIndex + 1] : undefined

  // Close: clear expanded state and mark as recently read (briefly highlight)
  const close = useCallback(() => {
    setExpandedEntryId(null)
    setRecentlyReadIds((prev) => new Set([...prev, entryId]))
    setTimeout(() => {
      setRecentlyReadIds((prev) => {
        const next = new Set(prev)
        next.delete(entryId)
        return next
      })
    }, 2000)
  }, [entryId, setExpandedEntryId, setRecentlyReadIds])

  // Navigate to prev/next entry
  const goTo = useCallback(
    (targetId: string) => {
      // Mark current as recently read
      setRecentlyReadIds((prev) => new Set([...prev, entryId]))
      setTimeout(() => {
        setRecentlyReadIds((prev) => {
          const next = new Set(prev)
          next.delete(entryId)
          return next
        })
      }, 2000)
      // Navigate to target
      setExpandedEntryId(targetId)
      unreadSyncService.markEntryAsRead(targetId)
      // Scroll target into view after the expand animation completes
      setTimeout(() => {
        const el = document.querySelector(`[data-entry-id="${targetId}"]`)
        if (!el || !scrollViewport) return
        const targetRect = el.getBoundingClientRect()
        const viewportRect = scrollViewport.getBoundingClientRect()
        scrollViewport.scrollTo({
          top: scrollViewport.scrollTop + (targetRect.top - viewportRect.top),
          behavior: "smooth",
        })
      }, 250)
    },
    [entryId, setExpandedEntryId, setRecentlyReadIds, scrollViewport],
  )

  return (
    <div
      className="overflow-hidden border-t border-border/30 bg-background"
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
      }}
    >
      {/* Sticky toolbar */}
      <div
        onClick={close}
        className="sticky top-0 z-10 flex cursor-pointer items-center justify-between border-b bg-background/95 px-3 py-2 backdrop-blur-sm"
      >
        <div
          className="flex shrink-0 items-center gap-2"
          onClick={(e) => {
            e.stopPropagation()
            e.preventDefault()
          }}
        >
          <EntryHeaderActions entryId={entryId} view={view} />
          <MoreActions entryId={entryId} view={view} />
        </div>

        <div onClick={(e) => e.stopPropagation()}>
          <ActionButton
            onClick={close}
            size="sm"
            tooltip="Close article"
            aria-label="Close article"
            icon={<i className="i-mgc-close-cute-re" />}
          />
        </div>
      </div>

      {/* Content area */}
      <div className="mx-auto w-[85%] pb-16">
        <EntryTitle entryId={entryId} containerClassName="mt-4" />
        <ArticleContentRenderer entryId={entryId} imgMaxHeightCSS="calc(90vh * 0.85)" />
        <EntryAttachments entryId={entryId} />
      </div>

      {/* Prev / Next navigation */}
      <div className="flex items-center justify-between border-t border-border/30 px-4 py-2">
        <button
          type="button"
          className="hover:bg-muted flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text disabled:pointer-events-none disabled:opacity-40"
          disabled={!prevId}
          onClick={() => prevId && goTo(prevId)}
          aria-label="Previous article"
        >
          <i className="i-mgc-chevron-up-cute-re text-base" />
          Prev
        </button>
        <button
          type="button"
          className="hover:bg-muted flex items-center gap-1 rounded-md px-3 py-1.5 text-sm text-text-secondary transition-colors hover:text-text disabled:pointer-events-none disabled:opacity-40"
          disabled={!nextId}
          onClick={() => nextId && goTo(nextId)}
          aria-label="Next article"
        >
          Next
          <i className="i-mgc-chevron-down-cute-re text-base" />
        </button>
      </div>
    </div>
  )
})

ListViewExpand.displayName = "ListViewExpand"

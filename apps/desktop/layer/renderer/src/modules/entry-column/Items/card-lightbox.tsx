import { ActionButton } from "@follow/components/ui/button/action-button.js"
import { ScrollElementContext } from "@follow/components/ui/scroll-area/ctx.js"
import { usePrefetchEntryDetail } from "@follow/store/entry/hooks"
import { unreadSyncService } from "@follow/store/unread/store"
import { cn } from "@follow/utils/utils"
import { useAtomValue, useSetAtom } from "jotai"
import type { Variants } from "motion/react"
import { AnimatePresence } from "motion/react"
import {
  memo,
  startTransition as startTransitionUntracked,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react"

import { cardLightboxEntryIdAtom } from "~/atoms/card-lightbox"
import { m } from "~/components/common/Motion"
import { useNavigateEntry } from "~/hooks/biz/useNavigateEntry"
import { useRouteParams } from "~/hooks/biz/useRouteParams"
import { EntryHeaderActions } from "~/modules/entry-content/actions/header-actions"
import { MoreActions } from "~/modules/entry-content/actions/more-actions"
import { EntryAttachments } from "~/modules/entry-content/components/EntryAttachments"
import { EntryTitle } from "~/modules/entry-content/components/EntryTitle"

import { ArticleContentRenderer } from "./article-content-renderer"

// Animation variants per design spec §6
// Use `as const` on ease strings so TypeScript narrows to the Easing literal union
const overlayVariants: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2, ease: "easeOut" as const } },
  exit: { opacity: 0, transition: { duration: 0.15, ease: "easeIn" as const } },
}

const panelVariants: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1, transition: { duration: 0.2, ease: "easeOut" as const } },
  exit: { opacity: 0, scale: 0.97, transition: { duration: 0.15, ease: "easeIn" as const } },
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface CardLightboxProps {
  /** All entry IDs in the current card grid – needed for prev/next navigation. */
  entriesIds: string[]
}

/**
 * CardLightbox — article overlay for Card View (FeedViewType.Card = 7).
 *
 * Reads `cardLightboxEntryIdAtom` from jotai:
 *   - null  → renders nothing
 *   - string → renders lightbox for that entry
 *
 * Controlled externally: set atom to an entryId to open, null to close.
 */
export function CardLightbox({ entriesIds }: CardLightboxProps) {
  const entryId = useAtomValue(cardLightboxEntryIdAtom)

  return (
    <AnimatePresence>
      {entryId && <LightboxContent key="lightbox" entryId={entryId} entriesIds={entriesIds} />}
    </AnimatePresence>
  )
}

// ---------------------------------------------------------------------------
// Internal: LightboxContent (mounted only when entryId is non-null)
// ---------------------------------------------------------------------------

interface LightboxContentProps {
  entryId: string
  entriesIds: string[]
}

const LightboxContent = memo(({ entryId, entriesIds }: LightboxContentProps) => {
  const setEntryId = useSetAtom(cardLightboxEntryIdAtom)
  const navigate = useNavigateEntry()
  const { view } = useRouteParams()
  const panelRef = useRef<HTMLDivElement>(null)
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  // Transition wrapper for entryId changes triggered from inside this component
  // (prev/next nav + arrow keys). Marks the resulting re-render as interruptible
  // so React can paint/keep the current frame responsive instead of blocking the
  // click/keydown task on the full article commit (F1).
  const [isPending, startTransition] = useTransition()
  const close = useCallback(() => {
    setEntryId(null)
    navigate({ view, entryId: null })
  }, [setEntryId, navigate, view])

  const currentIndex = useMemo(() => entriesIds.indexOf(entryId), [entriesIds, entryId])
  const prevId = currentIndex > 0 ? entriesIds[currentIndex - 1] : undefined
  const nextId = currentIndex < entriesIds.length - 1 ? entriesIds[currentIndex + 1] : undefined

  const goToPrev = useCallback(() => {
    if (prevId) startTransition(() => setEntryId(prevId))
  }, [prevId, setEntryId, startTransition])
  const goToNext = useCallback(() => {
    if (nextId) startTransition(() => setEntryId(nextId))
  }, [nextId, setEntryId, startTransition])

  // Mark entry as read whenever it's displayed
  useEffect(() => {
    unreadSyncService.markEntryAsRead(entryId)
  }, [entryId])

  // Heavy content subtree (title + article body + attachments) is gated behind
  // `contentMounted` (rAF-delayed past the opening click's task) and reads
  // `deferredEntryId` instead of `entryId` so React keeps the previously
  // committed article on screen — non-blocking — while it renders the new one
  // in the background during prev/next transitions (F1).
  const [contentMounted, setContentMounted] = useState(false)
  useEffect(() => {
    // Module-level startTransition (not the useTransition() instance below) so
    // this first-mount flip doesn't share `isPending` with prev/next nav —
    // isPending should only reflect navigation, not the initial content reveal.
    const raf = requestAnimationFrame(() => startTransitionUntracked(() => setContentMounted(true)))
    return () => cancelAnimationFrame(raf)
  }, [])
  const deferredEntryId = useDeferredValue(entryId)

  // Focus the panel to keep Timeline scope active for keyboard shortcuts.
  // Deferred to next animation frame + preventScroll so the expensive focusin
  // dispatch (F2: 273ms inside Focusable.tsx's focusIn, packages/internal/
  // components/src/common/Focusable/Focusable.tsx:57-60) runs after the panel
  // has already painted instead of inside the triggering click/keydown task.
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(raf)
  }, [entryId])

  // Keyboard: Escape → close, ← / → → navigate
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      switch (e.key) {
        case "Escape": {
          e.stopPropagation()
          e.preventDefault()
          close()
          break
        }
        case "ArrowLeft": {
          e.stopPropagation()
          e.preventDefault()
          goToPrev()
          break
        }
        case "ArrowRight": {
          e.stopPropagation()
          e.preventDefault()
          goToNext()
          break
        }
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [close, goToPrev, goToNext])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={close}
      aria-modal="true"
      role="dialog"
      aria-label="Article reader"
    >
      {/* Blur lives on its own static, childless layer: the backdrop (card grid)
          never changes while open, so the compositor caches the blur instead of
          re-running it on every scroll frame of the panel above. */}
      <m.div
        className="pointer-events-none absolute inset-0 bg-black/60 backdrop-blur-[4px]"
        style={{ transform: "translateZ(0)" }}
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        aria-hidden
      />

      {/* Preload adjacent entries */}
      {prevId && <EntryPrefetcher entryId={prevId} />}
      {nextId && <EntryPrefetcher entryId={nextId} />}

      {/* Prev nav arrow */}
      {prevId && (
        <NavArrow
          direction="prev"
          onClick={(e) => {
            e.stopPropagation()
            goToPrev()
          }}
        />
      )}

      {/* Main panel — stops overlay click from propagating.
          The motion-animated element (scale transform, rounded clip, shadow) is
          deliberately NOT the scroll container: scrolling happens on a plain
          child div so the animated/clipped layer never repaints per frame. */}
      <m.div
        ref={panelRef}
        tabIndex={-1}
        className="relative flex max-h-[100vh] w-[clamp(45ch,80vw,90%)] select-text flex-col overflow-hidden rounded-xl bg-background shadow-2xl outline-none"
        variants={panelVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Expose the real scroller so scroll-aware children (BoundingDetection,
            useScrollViewElement consumers) observe this element instead of the
            card grid's ScrollArea behind the lightbox. */}
        <ScrollElementContext value={scroller}>
          <div ref={setScroller} className="min-h-0 flex-1 overflow-y-auto">
            {/* Sticky toolbar */}
            <LightboxToolbar entryId={deferredEntryId} onClose={close} />

            {/* Scrollable content area */}
            <div className="mx-auto w-[85%] pb-16">
              {contentMounted ? (
                <div className={cn(isPending && "opacity-60 transition-opacity")}>
                  <EntryTitle entryId={deferredEntryId} containerClassName="mt-8 print:mt-6" />
                  <ArticleContentRenderer
                    entryId={deferredEntryId}
                    imgMaxHeightCSS="calc(100vh * 0.85)"
                  />
                  <EntryAttachments entryId={deferredEntryId} />
                </div>
              ) : (
                <div className="mt-8 h-40 animate-pulse rounded-lg bg-fill-secondary" aria-hidden />
              )}
            </div>
          </div>
        </ScrollElementContext>
      </m.div>

      {/* Next nav arrow */}
      {nextId && (
        <NavArrow
          direction="next"
          onClick={(e) => {
            e.stopPropagation()
            goToNext()
          }}
        />
      )}
    </div>
  )
})

LightboxContent.displayName = "LightboxContent"

// ---------------------------------------------------------------------------
// Toolbar
// ---------------------------------------------------------------------------

const LightboxToolbar = memo(({ entryId, onClose }: { entryId: string; onClose: () => void }) => {
  const { view } = useRouteParams()

  // ponytail: opaque bg instead of backdrop-blur — blur here re-renders every
  // scroll frame; restore bg-background/95 backdrop-blur-sm if the look matters
  return (
    <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-3 py-2">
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

      <ActionButton
        onClick={onClose}
        size="sm"
        tooltip="Close article"
        aria-label="Close article"
        icon={<i className="i-mgc-close-cute-re" />}
      />
    </div>
  )
})

LightboxToolbar.displayName = "LightboxToolbar"

// ---------------------------------------------------------------------------
// Navigation arrows
// ---------------------------------------------------------------------------

interface NavArrowProps {
  direction: "prev" | "next"
  onClick: React.MouseEventHandler<HTMLButtonElement>
}

const NavArrow = ({ direction, onClick }: NavArrowProps) => {
  const isPrev = direction === "prev"
  return (
    <button
      type="button"
      className={cn(
        "absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full",
        "border border-border/50 bg-background/90 shadow-md backdrop-blur-sm",
        "text-text-secondary transition-colors hover:bg-background hover:text-text",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        isPrev ? "left-4" : "right-4",
      )}
      aria-label={isPrev ? "Previous article" : "Next article"}
      onClick={onClick}
    >
      <i
        className={cn(
          "text-lg",
          isPrev ? "i-mgc-chevron-left-cute-re" : "i-mgc-chevron-right-cute-re",
        )}
      />
    </button>
  )
}

// ---------------------------------------------------------------------------
// Prefetcher (renders null; triggers usePrefetchEntryDetail side-effect)
// ---------------------------------------------------------------------------

const EntryPrefetcher = ({ entryId }: { entryId: string }) => {
  usePrefetchEntryDetail(entryId)
  return null
}

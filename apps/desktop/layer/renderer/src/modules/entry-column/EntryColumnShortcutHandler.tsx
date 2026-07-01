import {
  useFocusActions,
  useGlobalFocusableScopeSelector,
} from "@follow/components/common/Focusable/hooks.js"
import { useScrollViewElement } from "@follow/components/ui/scroll-area/hooks.js"
import { FeedViewType } from "@follow/constants"
import { useRefValue } from "@follow/hooks"
import { unreadSyncService } from "@follow/store/unread/store"
import { nextFrame } from "@follow/utils/dom"
import { EventBus } from "@follow/utils/event-bus"
import { useAtomValue, useSetAtom } from "jotai"
import type { FC } from "react"
import { memo, useEffect } from "react"
import { toast } from "sonner"

import { cardLightboxEntryIdAtom } from "~/atoms/card-lightbox"
import { listExpandedEntryIdAtom } from "~/atoms/list-view"
import { FocusablePresets } from "~/components/common/Focusable"
import { useNavigateEntry } from "~/hooks/biz/useNavigateEntry"
import { getRouteParams, useRouteEntryId, useRouteParamsSelector } from "~/hooks/biz/useRouteParams"

import { COMMAND_ID } from "../command/commands/id"
import { useCommandBinding } from "../command/hooks/use-command-binding"
import { useCommandHotkey } from "../command/hooks/use-register-hotkey"

export const EntryColumnShortcutHandler: FC<{
  refetch: () => void
  data: readonly string[]
  handleScrollTo: (index: number) => void
}> = memo(({ data, refetch, handleScrollTo }) => {
  const dataRef = useRefValue(data!)

  const when = useGlobalFocusableScopeSelector(FocusablePresets.isTimeline)

  const currentEntryIdRef = useRefValue(useRouteEntryId())
  const navigate = useNavigateEntry()

  const setListExpandedId = useSetAtom(listExpandedEntryIdAtom)
  const setCardLightboxId = useSetAtom(cardLightboxEntryIdAtom)
  const listExpandedId = useAtomValue(listExpandedEntryIdAtom)
  const cardLightboxId = useAtomValue(cardLightboxEntryIdAtom)
  const listExpandedIdRef = useRefValue(listExpandedId)
  const cardLightboxIdRef = useRefValue(cardLightboxId)

  useCommandBinding({
    commandId: COMMAND_ID.timeline.switchToNext,
    when,
  })

  useCommandBinding({
    commandId: COMMAND_ID.timeline.switchToPrevious,
    when,
  })

  useCommandBinding({
    commandId: COMMAND_ID.timeline.toggleExpand,
    when,
  })

  const activeWideEntryId = listExpandedId ?? cardLightboxId
  const wideWhen = when && !!activeWideEntryId
  const wideEntryId = activeWideEntryId || ""
  const view = useRouteParamsSelector((s) => s.view)

  const layoutWhen = when && !activeWideEntryId

  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.read,
    args: [{ entryId: wideEntryId }],
  })
  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.star,
    args: [{ entryId: wideEntryId, view: view ?? FeedViewType.Articles }],
  })
  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.openInBrowser,
    args: [{ entryId: wideEntryId }],
  })
  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.copyLink,
    args: [{ entryId: wideEntryId }],
  })
  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.copyTitle,
    args: [{ entryId: wideEntryId }],
  })
  useCommandBinding({
    when: wideWhen,
    commandId: COMMAND_ID.entry.share,
    args: [{ entryId: wideEntryId }],
  })

  useCommandBinding({
    commandId: COMMAND_ID.timeline.refetch,
    when,
  })

  useCommandHotkey({
    commandId: COMMAND_ID.layout.focusToEntryRender,
    shortcut: "Enter, L, ArrowRight",
    when: layoutWhen,
  })

  useCommandHotkey({
    commandId: COMMAND_ID.layout.focusToSubscription,
    shortcut: "Backspace, Escape, H, ArrowLeft",
    when: layoutWhen,
  })

  useEffect(() => {
    return EventBus.subscribe(COMMAND_ID.timeline.switchToNext, () => {
      const data = dataRef.current
      const { view } = getRouteParams()

      let currentId: string | undefined | null
      if (view === FeedViewType.List) {
        currentId = listExpandedIdRef.current
      } else if (view === FeedViewType.Card) {
        currentId = cardLightboxIdRef.current
      } else {
        currentId = currentEntryIdRef.current
      }

      const currentActiveEntryIndex = data.indexOf(currentId || "")

      const nextIndex = Math.min(currentActiveEntryIndex + 1, data.length - 1)

      if (currentActiveEntryIndex === nextIndex) {
        toast.info("You are already at the last entry")
        return
      }

      if (view !== FeedViewType.List) {
        handleScrollTo(nextIndex)
      }
      const nextId = data[nextIndex]
      if (!nextId) return

      if (view === FeedViewType.List) {
        setListExpandedId(nextId)
        unreadSyncService.markEntryAsRead(nextId)
      } else if (view === FeedViewType.Card) {
        setCardLightboxId(nextId)
      } else {
        navigate({
          entryId: nextId,
          view,
        })
      }
    })
  }, [
    currentEntryIdRef,
    dataRef,
    handleScrollTo,
    navigate,
    listExpandedIdRef,
    cardLightboxIdRef,
    setListExpandedId,
    setCardLightboxId,
  ])

  useEffect(() => {
    return EventBus.subscribe(COMMAND_ID.timeline.switchToPrevious, () => {
      const data = dataRef.current
      const { view } = getRouteParams()

      let currentId: string | undefined | null
      if (view === FeedViewType.List) {
        currentId = listExpandedIdRef.current
      } else if (view === FeedViewType.Card) {
        currentId = cardLightboxIdRef.current
      } else {
        currentId = currentEntryIdRef.current
      }

      const currentActiveEntryIndex = data.indexOf(currentId || "")

      const nextIndex =
        currentActiveEntryIndex === -1 ? data.length - 1 : Math.max(0, currentActiveEntryIndex - 1)

      if (currentActiveEntryIndex === nextIndex) {
        toast.info("You are already at the first entry")
        return
      }

      if (view !== FeedViewType.List) {
        handleScrollTo(nextIndex)
      }
      const nextId = data[nextIndex]
      if (!nextId) return

      if (view === FeedViewType.List) {
        setListExpandedId(nextId)
        unreadSyncService.markEntryAsRead(nextId)
      } else if (view === FeedViewType.Card) {
        setCardLightboxId(nextId)
      } else {
        navigate({
          entryId: nextId,
          view,
        })
      }
    })
  }, [
    currentEntryIdRef,
    dataRef,
    handleScrollTo,
    navigate,
    listExpandedIdRef,
    cardLightboxIdRef,
    setListExpandedId,
    setCardLightboxId,
  ])

  useEffect(() => {
    return EventBus.subscribe(COMMAND_ID.timeline.toggleExpand, () => {
      const data = dataRef.current
      const { view } = getRouteParams()

      if (view === FeedViewType.List) {
        const currentId = listExpandedIdRef.current
        if (currentId) {
          setListExpandedId(null)
        } else {
          const firstId = data[0]
          if (firstId) {
            setListExpandedId(firstId)
            unreadSyncService.markEntryAsRead(firstId)
          }
        }
      } else if (view === FeedViewType.Card) {
        const currentId = cardLightboxIdRef.current
        if (currentId) {
          setCardLightboxId(null)
        } else {
          const firstId = data[0]
          if (firstId) setCardLightboxId(firstId)
        }
      }
    })
  }, [dataRef, listExpandedIdRef, cardLightboxIdRef, setListExpandedId, setCardLightboxId])

  useEffect(() => {
    return EventBus.subscribe(COMMAND_ID.timeline.refetch, () => {
      refetch()
    })
  }, [refetch])

  const $scrollArea = useScrollViewElement()
  const { highlightBoundary } = useFocusActions()
  useEffect(() => {
    return EventBus.subscribe(
      COMMAND_ID.layout.focusToTimeline,
      ({ highlightBoundary: highlight }) => {
        $scrollArea?.focus()
        if (highlight) {
          nextFrame(highlightBoundary)
        }
      },
    )
  }, [$scrollArea, highlightBoundary])

  return null
})

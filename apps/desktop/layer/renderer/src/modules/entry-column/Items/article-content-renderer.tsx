import { MemoedDangerousHTMLStyle } from "@follow/components/common/MemoedDangerousHTMLStyle.js"
import { FeedViewType } from "@follow/constants"
import { isOnboardingEntry } from "@follow/store/constants/onboarding"
import { useEntry } from "@follow/store/entry/hooks"
import { useIsInbox } from "@follow/store/inbox/hooks"
import { cn } from "@follow/utils/utils"
import { memo, useMemo } from "react"

import { AIChatPanelStyle, useAIChatPanelStyle, useAIPanelVisibility } from "~/atoms/settings/ai"
import { useUISettingKey } from "~/atoms/settings/ui"
import { ErrorBoundary } from "~/components/common/ErrorBoundary"
import { ShadowDOM } from "~/components/common/ShadowDOM"
import { useRenderStyle } from "~/hooks/biz/useRenderStyle"
import { AISummary } from "~/modules/entry-content/components/AISummary"
import { EntryRenderError } from "~/modules/entry-content/components/entry-content/EntryRenderError"
import { ReadabilityNotice } from "~/modules/entry-content/components/entry-content/ReadabilityNotice"
import { useEntryContent, useEntryMediaInfo } from "~/modules/entry-content/hooks"
import { EntryContentHTMLRenderer } from "~/modules/renderer/html"
import { EntryContentMarkdownRenderer } from "~/modules/renderer/markdown"
import { WrappedElementProvider } from "~/providers/wrapped-element-provider"

// ---------------------------------------------------------------------------
// ArticleContentRenderer — shared article body renderer
// Used by CardLightbox (with imgMaxHeightCSS) and ListViewExpand (without).
// ---------------------------------------------------------------------------

export interface ArticleContentRendererProps {
  entryId: string
  /** When provided, injects an `img { max-height: … }` rule inside ShadowDOM. */
  imgMaxHeightCSS?: string
  className?: string
}

export const ArticleContentRenderer = memo(
  ({ entryId, imgMaxHeightCSS, className }: ArticleContentRendererProps) => {
    const entry = useEntry(entryId, (state) => ({
      feedId: state.feedId,
      inboxId: state.inboxHandle,
    }))
    const isInbox = useIsInbox(entry?.inboxId)
    const { content } = useEntryContent(entryId)
    const customCSS = useUISettingKey("customCSS")
    const readerRenderInlineStyle = useUISettingKey("readerRenderInlineStyle")
    const stableRenderStyle = useRenderStyle()
    const mediaInfo = useEntryMediaInfo(entryId)
    const aiChatPanelStyle = useAIChatPanelStyle()
    const isAIPanelVisible = useAIPanelVisibility()
    const shouldShowAISummary = aiChatPanelStyle === AIChatPanelStyle.Floating || !isAIPanelVisible

    const isMarkdownEntry = useMemo(() => isOnboardingEntry(entryId), [entryId])
    const ContentRenderer = isMarkdownEntry
      ? EntryContentMarkdownRenderer
      : EntryContentHTMLRenderer

    if (!entry) return null

    return (
      <WrappedElementProvider boundingDetection>
        <div className={cn("mx-auto mb-24 mt-6 max-w-full cursor-auto text-[0.94rem]", className)}>
          {shouldShowAISummary && <AISummary entryId={entryId} />}
          <ErrorBoundary fallback={EntryRenderError}>
            <ReadabilityNotice entryId={entryId} />
            <ShadowDOM injectHostStyles={!isInbox}>
              {imgMaxHeightCSS && (
                <MemoedDangerousHTMLStyle>{`img { max-height: ${imgMaxHeightCSS} !important; }`}</MemoedDangerousHTMLStyle>
              )}
              {!!customCSS && <MemoedDangerousHTMLStyle>{customCSS}</MemoedDangerousHTMLStyle>}
              <ContentRenderer
                view={FeedViewType.Articles}
                feedId={entry.feedId || ""}
                entryId={entryId}
                mediaInfo={mediaInfo}
                noMedia={false}
                as="article"
                className="autospace-normal prose !max-w-full hyphens-auto dark:prose-invert prose-h1:text-[1.6em] prose-h1:font-bold"
                style={stableRenderStyle}
                renderInlineStyle={readerRenderInlineStyle}
              >
                {content ?? ""}
              </ContentRenderer>
            </ShadowDOM>
          </ErrorBoundary>
        </div>
      </WrappedElementProvider>
    )
  },
)

ArticleContentRenderer.displayName = "ArticleContentRenderer"

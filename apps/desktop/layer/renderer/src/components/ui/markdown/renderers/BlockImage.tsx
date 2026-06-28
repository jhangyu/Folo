import { cn } from "@follow/utils/utils"
import { use } from "react"
import { useContextSelector } from "use-context-selector"

import { useWrappedElementSize } from "~/providers/wrapped-element-provider"

import { Media } from "../../media/Media"
import { MarkdownImageRecordContext, MarkdownRenderActionContext } from "../context"

export const MarkdownBlockImage = (
  props: React.ImgHTMLAttributes<HTMLImageElement> & {
    proxy?: {
      width: number
      height: number
    }
  },
) => {
  const size = useWrappedElementSize()

  const { onImageContextMenu, transformUrl, proxyImageUrl } = use(MarkdownRenderActionContext)
  const transformedSrc = transformUrl(props.src)
  const src = transformedSrc && proxyImageUrl ? proxyImageUrl(transformedSrc) : transformedSrc
  const handleContextMenu = (event: React.MouseEvent<HTMLImageElement>) => {
    props.onContextMenu?.(event)

    if (src) {
      void onImageContextMenu?.(event, src)
    }
  }

  const media = useContextSelector(MarkdownImageRecordContext, (record) =>
    props.src ? record[props.src] : null,
  )

  return (
    <Media
      type="photo"
      {...props}
      loading="lazy"
      src={src}
      height={media?.height || props.height}
      width={media?.width || props.width}
      blurhash={media?.blurhash}
      onContextMenu={handleContextMenu}
      mediaContainerClassName={cn(
        "rounded",
        size.w < Number.parseInt(props.width as string) && "w-full",
      )}
      showFallback
      popper
      className="my-8 flex justify-center [&_img]:h-auto [&_img]:max-h-[90vh] [&_img]:w-auto [&_img]:max-w-[90%]"
    />
  )
}

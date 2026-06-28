import { cn } from "@follow/utils"
import { createElement } from "react"

export const AISpline = ({ className }: { className?: string }) => {
  return createElement("i", {
    "aria-hidden": true,
    className: cn("i-mgc-folo-bot-original mx-auto block size-16 text-folo", className),
  })
}

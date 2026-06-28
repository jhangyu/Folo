// ponytail: build-time gate prevents ~2MB WASM download. Runtime gate in AISplineButton.tsx via useFeature("ai")
import { AI_ENABLED } from "@follow/shared/constants"
import { cn } from "@follow/utils"
import { createElement, lazy, Suspense } from "react"

import { ErrorBoundary } from "~/components/common/ErrorBoundary"

const AISplineLoader = lazy(() =>
  import("./AISplineLoader").then((res) => ({ default: res.AISplineLoader })),
)
export const AISpline = ({ className }: { className?: string }) => {
  // ponytail: skip 3D spline when AI disabled — static icon is ~0 KB vs ~2 MB wasm
  if (!AI_ENABLED) {
    return createElement("i", {
      "aria-hidden": true,
      className: cn("i-mgc-folo-bot-original mx-auto block size-16 text-folo", className),
    })
  }
  return createElement(
    ErrorBoundary,
    {
      handled: true,
    },
    createElement(
      Suspense,
      {
        fallback: createElement("div", { className: cn("size-20 mx-auto", className) }),
      },
      createElement(AISplineLoader, { className }),
    ),
  )
}

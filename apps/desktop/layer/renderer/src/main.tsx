// import "./wdyr"
import "@follow/components/tailwind"
import "./styles/main.css"

import { IN_ELECTRON, WEB_BUILD } from "@follow/shared/constants"
import { apiContext, authClientContext, queryClientContext } from "@follow/store/context"
import { nextFrame } from "@follow/utils"
import { getOS } from "@follow/utils/utils"
import * as React from "react"
import { flushSync } from "react-dom"
import ReactDOM from "react-dom/client"
import { RouterProvider } from "react-router/dom"

import { authClient } from "~/lib/auth"

import { setAppIsReady } from "./atoms/app"
import { ElECTRON_CUSTOM_TITLEBAR_HEIGHT } from "./constants"
import { initializeApp } from "./initialize"
import { registerAppGlobalShortcuts } from "./initialize/global-shortcuts"
import { followApi } from "./lib/api-client"
import { removeAppSkeleton } from "./lib/app"
import { queryClient } from "./lib/query-client"
import { router } from "./router"

authClientContext.provide(authClient)
queryClientContext.provide(queryClient)
apiContext.provide(followApi)

// Keep `#app-skeleton` (index.html) visible until app init finished AND the
// router resolved its initial matches (redirect + lazy chunk), covering both
// the "/" -> "/timeline/..." and logged-out landing paths. Timeout is a safety net.
const SKELETON_REMOVAL_TIMEOUT_MS = 8000
let appInitDone = false
let skeletonRemoved = false

const removeSkeletonOnce = () => {
  if (skeletonRemoved) return
  skeletonRemoved = true
  nextFrame(removeAppSkeleton)
}

const maybeRemoveSkeleton = () => {
  if (appInitDone && router.state.initialized) removeSkeletonOnce()
}

const unsubscribeRouter = router.subscribe((state) => {
  if (state.initialized) {
    maybeRemoveSkeleton()
    unsubscribeRouter()
  }
})

setTimeout(removeSkeletonOnce, SKELETON_REMOVAL_TIMEOUT_MS)

initializeApp().finally(() => {
  import("./push-notification").then(({ registerWebPushNotifications }) => {
    if (navigator.serviceWorker && WEB_BUILD) {
      registerWebPushNotifications()
    }
  })

  // eslint-disable-next-line @eslint-react/dom/no-flush-sync
  flushSync(() => setAppIsReady(true))
  appInitDone = true
  maybeRemoveSkeleton()
})

const $container = document.querySelector("#root") as HTMLElement

if (IN_ELECTRON) {
  const os = getOS()

  switch (os) {
    case "Windows": {
      document.body.style.cssText += `--fo-window-padding-top: ${ElECTRON_CUSTOM_TITLEBAR_HEIGHT}px;`
      break
    }
    case "macOS": {
      document.body.style.cssText += `--fo-macos-traffic-light-width: 80px; --fo-macos-traffic-light-height: 30px;`
      break
    }
  }
  document.documentElement.dataset.os = getOS()
} else {
  registerAppGlobalShortcuts()
}

ReactDOM.createRoot($container).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
)

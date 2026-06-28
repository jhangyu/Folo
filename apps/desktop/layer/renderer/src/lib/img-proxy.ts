import { WEB_BUILD } from "@follow/shared/constants"
import { env } from "@follow/shared/env.desktop"
import { useUserRole } from "@follow/store/user/hooks"
import {
  getImageProxyUrl as getImageProxyUrlUtils,
  getSelfHostedProxyUrl,
  imageRefererMatches,
  replaceImgUrlIfNeed as replaceImgUrlIfNeedUtils,
} from "@follow/utils/img-proxy"
import { useCallback } from "react"

import { useServerConfigs } from "~/atoms/server-configs"

export const useCanUseImageProxy = () => {
  const userRole = useUserRole()
  const serverConfig = useServerConfigs()
  const canUseProxy =
    !userRole ||
    serverConfig?.PAYMENT_PLAN_LIST.find((i) => i.role === userRole)?.limit.SECURE_IMAGE_PROXY
  return canUseProxy
}

export const useReplaceImgUrlIfNeed = () => {
  const canUseProxy = useCanUseImageProxy()

  return useCallback(
    (url?: string) => {
      return replaceImgUrlIfNeedUtils({
        url,
        inBrowser: WEB_BUILD,
        canUseProxy,
      })
    },
    [canUseProxy],
  )
}

export const proxyImageUrlIfNeeded = (src: string, referer?: string): string => {
  if (!WEB_BUILD) return src
  const match = imageRefererMatches.find((r) => r.url.test(src))
  if (!match) return src
  return getSelfHostedProxyUrl({
    url: src,
    referer: referer || match.referer,
    proxyBase: `${env.VITE_API_URL}/image-proxy`,
  })
}

export const useGetImageProxyUrl = () => {
  const canUseProxy = useCanUseImageProxy()

  return useCallback(
    (params: Omit<Parameters<typeof getImageProxyUrlUtils>[0], "canUseProxy">) => {
      return getImageProxyUrlUtils({
        canUseProxy,
        ...params,
      })
    },
    [canUseProxy],
  )
}

import { CarbonInfinitySymbol } from "@follow/components/icons/infinify.jsx"
import { Button, MotionButtonBase } from "@follow/components/ui/button/index.js"
import { Label } from "@follow/components/ui/label/index.jsx"
import { Slider } from "@follow/components/ui/slider/index.js"
import { exportDB } from "@follow/database/db"
import { ELECTRON_BUILD } from "@follow/shared/constants"
import { env } from "@follow/shared/env.desktop"
import { useQuery } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { setGeneralSetting, useGeneralSettingValue } from "~/atoms/settings/general"
import { useDialog, useModalStack } from "~/components/ui/modal/stacked/hooks"
import { ipcServices } from "~/lib/client"
import { queryClient } from "~/lib/query-client"
import { clearLocalPersistStoreData } from "~/store/utils/clear"

import { SettingActionItem, SettingDescription } from "../control"
import { createSetting } from "../helper/builder"
import { SettingItemGroup } from "../section"

const { SettingBuilder } = createSetting("general", useGeneralSettingValue, setGeneralSetting)

export const SettingDataControl = () => {
  const { t } = useTranslation("settings")
  const { present } = useModalStack()
  const { ask } = useDialog()

  return (
    <div className="mt-4">
      {/* Top Level - Most Important */}
      <SettingBuilder
        settings={[
          {
            type: "title",
            value: t("general.data"),
          },

          {
            type: "title",
            value: t("general.export_data.title"),
          },

          {
            label: t("general.export.label"),
            description: t("general.export.description"),
            buttonText: t("general.export.button"),
            action: () => {
              present({
                title: t("general.export.label"),
                clickOutsideToDismiss: true,
                content: () => <ExportFeedsForm />,
              })
            },
          },
          {
            label: t("general.export_database.label"),
            description: t("general.export_database.description"),
            buttonText: t("general.export_database.button"),
            action: () => {
              exportDB()
            },
          },

          {
            type: "title",
            value: t("general.maintenance.title"),
          },
          ELECTRON_BUILD ? CleanElectronCache : CleanCacheStorage,
          ELECTRON_BUILD && AppCacheLimit,
          {
            label: t("general.rebuild_database.label"),
            action: () => {
              ask({
                title: t("general.rebuild_database.title"),
                variant: "danger",
                message: `${t("general.rebuild_database.warning.line1")}\n${t("general.rebuild_database.warning.line2")}`,
                confirmText: t("ok", { ns: "common" }),
                onConfirm: async () => {
                  await clearLocalPersistStoreData()
                  window.location.reload()
                },
              })
            },
            description: t("general.rebuild_database.description"),
            buttonText: t("general.rebuild_database.button"),
          },
          ELECTRON_BUILD && {
            label: t("general.log_file.label"),
            description: t("general.log_file.description"),
            buttonText: t("general.log_file.button"),
            action: () => {
              ipcServices?.app.revealLogFile?.()
            },
          },
        ]}
      />
    </div>
  )
}

const ExportFeedsForm = () => {
  const { t } = useTranslation("settings")

  function handleExport() {
    const link = document.createElement("a")
    const exportUrl = new URL(`${env.VITE_API_URL}/subscriptions/export`)
    link.href = exportUrl.toString()
    link.download = "subscriptions.opml"
    link.click()
  }

  return (
    <div className="flex justify-end">
      <Button onClick={handleExport}>{t("ok", { ns: "common" })}</Button>
    </div>
  )
}

/**
 * @description clean web app service worker cache
 */
const CleanCacheStorage = () => {
  const { t } = useTranslation("settings")

  return (
    <SettingItemGroup>
      <SettingActionItem
        label={
          <span className="flex items-center gap-1">{t("data_control.clean_cache.button")}</span>
        }
        action={async () => {
          const keys = await caches.keys()
          return Promise.all(
            keys.map((key) => {
              if (key.startsWith("workbox-precache-")) return null
              return caches.delete(key)
            }),
          ).then(() => {
            toast.success(t("data_control.clean_cache.success"))
          })
        }}
        buttonText={t("data_control.clean_cache.button")}
      />
      <SettingDescription>{t("data_control.clean_cache.description_web")}</SettingDescription>
    </SettingItemGroup>
  )
}

const CleanElectronCache = () => {
  const { t } = useTranslation("settings")

  return (
    <SettingItemGroup>
      <SettingActionItem
        label={
          <span className="flex items-center gap-1">
            {t("data_control.clean_cache.button")}
            <MotionButtonBase
              onClick={() => {
                ipcServices?.app.openCacheFolder?.()
              }}
              className="center flex"
            >
              <i className="i-mgc-folder-open-cute-re" />
            </MotionButtonBase>
          </span>
        }
        action={async () => {
          await ipcServices?.app.clearCache?.()
          queryClient.setQueryData(["app", "cache", "size"], 0)
        }}
        buttonText={t("data_control.clean_cache.button")}
      />
      <SettingDescription>{t("data_control.clean_cache.description")}</SettingDescription>
    </SettingItemGroup>
  )
}
const AppCacheLimit = () => {
  const { t } = useTranslation("settings")
  const { data: cacheSize, isLoading: isLoadingCacheSize } = useQuery({
    queryKey: ["app", "cache", "size"],
    queryFn: async () => {
      const byteSize = (await ipcServices?.app.getCacheSize?.()) ?? 0
      return Math.round(byteSize / 1024 / 1024)
    },
    refetchOnMount: "always",
  })
  const {
    data: cacheLimit,
    isLoading: isLoadingCacheLimit,
    refetch: refetchCacheLimit,
  } = useQuery({
    queryKey: ["app", "cache", "limit"],
    queryFn: async () => {
      const size = (await ipcServices?.app.getCacheLimit?.()) ?? 0
      return size
    },
  })

  const onChange = (value: number[]) => {
    ipcServices?.app.limitCacheSize?.(value[0]!)
    refetchCacheLimit()
  }

  if (isLoadingCacheSize || isLoadingCacheLimit) return null

  const InfinitySymbol = <CarbonInfinitySymbol />
  return (
    <SettingItemGroup>
      <div className={"mb-3 mt-4 flex items-center justify-between gap-4"}>
        <Label className="center flex">
          {t("data_control.app_cache_limit.label")}

          <span className="center ml-2 flex shrink-0 gap-1 text-xs opacity-60">
            <span>({cacheSize}M</span> /{" "}
            <span className="center flex shrink-0">
              {cacheLimit ? `${cacheLimit}M` : InfinitySymbol})
            </span>
          </span>
        </Label>

        <div className="relative flex w-1/5 flex-col gap-1">
          <Slider
            min={0}
            max={500}
            step={100}
            defaultValue={[cacheLimit ?? 0]}
            onValueCommit={onChange}
          />
          <div className="absolute bottom-[-1.5em] text-base opacity-50">{InfinitySymbol}</div>
          <div className="absolute bottom-[-1.5em] right-0 text-xs opacity-50">500M</div>
        </div>
      </div>
      <SettingDescription>{t("data_control.app_cache_limit.description")}</SettingDescription>
    </SettingItemGroup>
  )
}

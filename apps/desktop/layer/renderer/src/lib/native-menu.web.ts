export interface ElectronMenuItem {
  label?: string
  type?: "normal" | "separator" | "submenu" | "checkbox" | "radio"
  checked?: boolean
  enabled?: boolean
  visible?: boolean
  click?: () => void
  submenu?: ElectronMenuItem[]
  [key: string]: any
}

export const showElectronContextMenu = async (_items: ElectronMenuItem[]): Promise<void> => {}

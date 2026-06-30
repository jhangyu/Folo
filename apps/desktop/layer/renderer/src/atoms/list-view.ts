import { atom } from "jotai"

export const listExpandedEntryIdAtom = atom<string | null>(null)
export const listRecentlyReadEntryIdsAtom = atom<Set<string>>(new Set<string>())

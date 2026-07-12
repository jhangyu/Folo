import { atom } from "jotai"

/**
 * Jotai atom for Card View lightbox state.
 * non-null string → lightbox open for that entryId
 * null → lightbox closed
 */
export const cardLightboxEntryIdAtom = atom<string | null>(null)

/**
 * Derived boolean — subscribe to this (not cardLightboxEntryIdAtom) when you
 * only care about open/close transitions, not which entry is showing.
 * Prev/next navigation changes cardLightboxEntryIdAtom's string value without
 * changing this, so consumers avoid re-rendering on every navigation.
 */
export const cardLightboxOpenAtom = atom((get) => get(cardLightboxEntryIdAtom) !== null)

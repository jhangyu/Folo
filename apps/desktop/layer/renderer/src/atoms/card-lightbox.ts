import { atom } from "jotai"

/**
 * Jotai atom for Card View lightbox state.
 * non-null string → lightbox open for that entryId
 * null → lightbox closed
 */
export const cardLightboxEntryIdAtom = atom<string | null>(null)

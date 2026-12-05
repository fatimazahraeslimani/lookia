import { useOutletContext } from 'react-router-dom'

/** Shared state of the « Réseaux sociaux » space (composer, counters, accounts) for its tab pages. */
export const useHub = () => useOutletContext() || {}

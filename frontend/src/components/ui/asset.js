/**
 * Address of a file of /public/assets with the version of the set (`?v=`, computed in vite.config.js from the files themselves).
 * Browsers keep these files 30 days: without it, a replaced photo that keeps its name would go on showing the old one.
 */
export const asset = (path) => `/assets/${path}?v=${__ASSETS_VERSION__}`

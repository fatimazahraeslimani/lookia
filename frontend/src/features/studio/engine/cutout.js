/**
 * Lance le détourage IA (Web Worker) ; onProgress({stage, loaded, total, device}).
 * Si la carte graphique échoue (limites WebGPU propres à chaque appareil), un nouveau worker est lancé
 * en mode processeur (WASM) et ce choix est mémorisé pour les détourages suivants.
 */
const KEY = 'lookia_cutout_device'
let worker = null
let workerForce = null

const remembered = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const remember = (v) => { try { localStorage.setItem(KEY, v) } catch { /* stockage indisponible */ } }

function getWorker(force) {
  if (worker && workerForce !== force) { worker.terminate(); worker = null }
  if (!worker) {
    worker = new Worker(new URL('./cutout.worker.js', import.meta.url), { type: 'module' })
    workerForce = force
  }
  return worker
}

function runOnce(blob, force, onProgress) {
  const w = getWorker(force)
  return new Promise((resolve, reject) => {
    w.onmessage = ({ data }) => {
      if (data.type === 'progress') onProgress(data)
      else if (data.type === 'done') resolve(data)
      else if (data.type === 'error') reject(Object.assign(new Error(data.message), { device: data.device }))
    }
    w.onerror = (e) => reject(new Error(e.message || 'Le détourage a échoué dans le navigateur.'))
    w.postMessage({ blob, force })
  })
}

export async function removeBackground(blob, onProgress = () => {}) {
  const force = remembered() === 'wasm' ? 'wasm' : null
  try {
    return await runOnce(blob, force, onProgress)
  } catch (e) {
    if (force === 'wasm') throw e
    remember('wasm')
    onProgress({ stage: 'load', device: 'wasm', retry: true })
    return runOnce(blob, 'wasm', onProgress)
  }
}

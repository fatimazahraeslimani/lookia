/**
 * Détourage IA exécuté dans le navigateur (Web Worker) : modèle open source BiRefNet-lite (licence MIT)
 * en version 1024 px sur carte graphique (meilleure précision) ou 512 px sur processeur (mémoire WASM limitée),
 * via transformers.js / ONNX Runtime Web. Gratuit, illimité, sans clé : l'image ne quitte pas l'appareil
 * pendant le calcul. Le modèle (~115 Mo en fp16, ~224 Mo en fp32) est téléchargé une fois puis mis en cache.
 * Les configurations sont essayées dans l'ordre (GPU fp16, GPU fp32, processeur) : si le chargement OU
 * l'exécution échoue sur une carte graphique (limites WebGPU variables selon les appareils), on passe à la suivante.
 */
import { env, pipeline, RawImage } from '@huggingface/transformers'

const MODEL_GPU = 'onnx-community/BiRefNet_lite-ONNX'   // entrée fixe 1024 × 1024
const MODEL_CPU = 'studioludens/birefnet-lite-512'      // même modèle, entrée 512 × 512 (≈ 4× moins de mémoire)
env.allowLocalModels = false
let configs = null
let current = 0
let segmenter = null

async function candidates(force) {
  const cpu = { device: 'wasm', dtype: 'fp32', model: MODEL_CPU }
  if (force === 'wasm') return [cpu]
  const list = []
  try {
    const adapter = self.navigator?.gpu && await self.navigator.gpu.requestAdapter()
    if (adapter) {
      if (adapter.features?.has('shader-f16')) list.push({ device: 'webgpu', dtype: 'fp16', model: MODEL_GPU })
      list.push({ device: 'webgpu', dtype: 'fp32', model: MODEL_GPU })
    }
  } catch { /* WebGPU indisponible */ }
  list.push(cpu)
  return list
}

function progress() {
  const files = {}
  return (p) => {
    if (p.status === 'progress' && p.total) {
      files[p.file] = [p.loaded, p.total]
      const [l, t] = Object.values(files).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0])
      self.postMessage({ type: 'progress', stage: 'download', loaded: l, total: t })
    }
  }
}

async function run(image, force) {
  configs ??= await candidates(force)
  let lastError
  for (; current < configs.length; current++) {
    const c = configs[current]
    try {
      if (!segmenter) {
        self.postMessage({ type: 'progress', stage: 'load', device: c.device })
        segmenter = await pipeline('background-removal', c.model, { device: c.device, dtype: c.dtype, progress_callback: progress() })
      }
      self.postMessage({ type: 'progress', stage: 'run', device: c.device })
      return { out: await segmenter(image), device: c.device }
    } catch (e) {
      lastError = e
      try { await segmenter?.dispose?.() } catch { /* ignoré */ }
      segmenter = null
    }
  }
  current = configs.length - 1 // garde le dernier mode (processeur) pour les essais suivants
  throw lastError
}

self.onmessage = async ({ data }) => {
  try {
    const image = await RawImage.fromBlob(data.blob)
    const { out, device } = await run(image, data.force)
    const blob = await out.toBlob('image/png')
    self.postMessage({ type: 'done', blob, device })
  } catch (e) {
    self.postMessage({ type: 'error', message: e?.message || String(e), device: configs?.[current]?.device })
  }
}

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import simdLoader from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url'
import simdBinary from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url'
import basicLoader from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.js?url'
import basicBinary from '../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_nosimd_internal.wasm?url'

const modelUrl = `${import.meta.env.BASE_URL}models/hand_landmarker.task`

export async function createHandTracker(signal) {
  const response = await fetch(modelUrl, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  })
  if (!response.ok) throw new Error('Could not load the hand-tracking model')
  const modelAssetBuffer = new Uint8Array(await response.arrayBuffer())
  const simd = await FilesetResolver.isSimdSupported()
  return HandLandmarker.createFromOptions({
    wasmLoaderPath: simd ? simdLoader : basicLoader,
    wasmBinaryPath: simd ? simdBinary : basicBinary,
  }, {
    baseOptions: { modelAssetBuffer },
    runningMode: 'VIDEO',
    numHands: 1,
  })
}

// MediaPipe uses a top-left origin. Flip x to match the mirrored video preview.
export function readGesture(landmarks) {
  if (!landmarks) return { mode: 'missing', point: null }

  const indexUp = landmarks[8].y < landmarks[6].y
  const middleUp = landmarks[12].y < landmarks[10].y
  return {
    mode: indexUp ? (middleUp ? 'select' : 'draw') : 'idle',
    point: { x: 1 - landmarks[8].x, y: landmarks[8].y },
  }
}

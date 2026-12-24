// Runs the Maia network off the page's thread. It only does the arithmetic: the page sends the
// position already as planes and reads the answer (src/lib/maia.ts, src/lib/maia-player.ts).
// Served as it is, outside the app's bundles, so only a game downloads it and the runtime.
import * as ort from './ort/ort.wasm.bundle.min.mjs'

// More threads would need cross-origin isolation headers on every page of the site.
ort.env.wasm.numThreads = 1
// It warns, in every browser, that it does not know the processor.
ort.env.logLevel = 'error'
// Only the .wasm: with a folder here the runtime would also look for a script the bundle already has.
ort.env.wasm.wasmPaths = { wasm: new URL('./ort/ort-wasm-simd-threaded.wasm', import.meta.url).href }

const session = ort.InferenceSession.create(new URL('./maia-1100.onnx', import.meta.url).href, { executionProviders: ['wasm'] })
session.then(
  () => postMessage({ type: 'ready' }),
  (error) => postMessage({ type: 'failed', message: String(error) }),
)

addEventListener('message', async ({ data: { id, planes, shape } }) => {
  try {
    const net = await session
    const { '/output/policy': policy } = await net.run({ '/input/planes': new ort.Tensor('float32', planes, shape) }, ['/output/policy'])
    postMessage({ type: 'policy', id, logits: policy.data })
  } catch (error) {
    postMessage({ type: 'failed', message: String(error) })
  }
})

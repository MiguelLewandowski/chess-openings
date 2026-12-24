// Serves the runtime of the Maia network from public/maia/ort, next to the network and its worker
// (public/maia). The npm package ships every build (~110MB); the worker only needs the WebAssembly
// one, and both files must come from the same version.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const dist = dirname(require.resolve('onnxruntime-web/wasm'))
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'maia', 'ort')

mkdirSync(target, { recursive: true })
for (const file of ['ort.wasm.bundle.min.mjs', 'ort-wasm-simd-threaded.wasm']) {
  copyFileSync(join(dist, file), join(target, file))
}

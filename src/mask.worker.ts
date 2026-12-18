import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'

env.wasm.numThreads = 1
env.wasm.wasmPaths = {
  mjs: new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', import.meta.url).href,
  wasm: new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url).href
}
let model: Promise<InferenceSession> | undefined

self.onmessage = async ({ data }: MessageEvent<{ pixels: Uint8ClampedArray; path: string; id: number }>) => {
  try {
    model ??= InferenceSession.create(data.path, { executionProviders: ['wasm'] })
    const session = await model
    const count = 320 * 320
    const input = new Float32Array(3 * count)
    let max = 1
    for (let i = 0; i < data.pixels.length; i += 4) {
      max = Math.max(max, data.pixels[i], data.pixels[i + 1], data.pixels[i + 2])
    }
    for (let i = 0; i < count; i++) {
      input[i] = (data.pixels[i * 4] / max - 0.485) / 0.229
      input[count + i] = (data.pixels[i * 4 + 1] / max - 0.456) / 0.224
      input[2 * count + i] = (data.pixels[i * 4 + 2] / max - 0.406) / 0.225
    }
    const outputs = await session.run({ [session.inputNames[0]]: new Tensor('float32', input, [1, 3, 320, 320]) })
    const mask = outputs[session.outputNames[0]].data as Float32Array
    self.postMessage({ id: data.id, mask })
    for (const tensor of Object.values(outputs)) tensor.dispose()
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) })
  }
}

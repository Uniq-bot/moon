export async function recordVideo(canvas: HTMLCanvasElement, duration: number, render: (seconds: number) => void,
  progress: (value: number) => void, signal: AbortSignal) {
  if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
    throw new Error('This browser cannot record video. Try Chrome, Brave, or Edge.')
  }
  const mimeType = ['video/mp4;codecs=avc1.420033', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8']
    .find(type => MediaRecorder.isTypeSupported(type))
  if (!mimeType) throw new Error('This browser has no supported video encoder.')
  if (signal.aborted) return
  const fps = 24
  render(0)
  const stream = canvas.captureStream(fps)
  try {
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
    const chunks: Blob[] = []
    const started = performance.now()
    return await new Promise<{ blob: Blob; extension: 'mp4' | 'webm' } | undefined>((resolve, reject) => {
      let timer = 0
      const cleanup = () => {
        window.clearInterval(timer)
        signal.removeEventListener('abort', stop)
      }
      const stop = () => {
        cleanup()
        if (recorder.state !== 'inactive') recorder.stop()
      }
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
      recorder.onerror = () => { cleanup(); reject(new Error('The browser could not encode the video.')) }
      recorder.onstop = () => {
        cleanup()
        if (signal.aborted) return resolve(undefined)
        const type = recorder.mimeType || mimeType
        const blob = new Blob(chunks, { type })
        if (!blob.size) return reject(new Error('No video data was recorded. Try keeping this tab open.'))
        progress(100)
        resolve({ blob, extension: type.startsWith('video/mp4') ? 'mp4' : 'webm' })
      }
      signal.addEventListener('abort', stop, { once: true })
      try {
        recorder.start()
        timer = window.setInterval(() => {
          const elapsed = (performance.now() - started) / 1000
          if (elapsed >= duration) { stop(); return }
          try {
            render(elapsed)
            progress(Math.floor(elapsed / duration * 100))
          } catch (error) { stop(); reject(error) }
        }, 1000 / fps)
      } catch (error) { cleanup(); reject(error) }
    })
  } finally {
    stream.getTracks().forEach(track => track.stop())
  }
}

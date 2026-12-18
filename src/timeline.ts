export type Keyframe = { at: number; degrees: number }
export type Track = 'bouquet' | 'butterfly'
export type Rotation = 'Turntable' | 'Sway' | 'Still' | 'Keyframes'
export type Flight = 'Orbit' | 'Flutter' | 'Still' | 'Keyframes'
export type Timing = {
  duration: number
  rotation: Rotation
  flight: Flight
  easing: 'Smooth' | 'Linear'
  keys: Record<Track, Keyframe[]>
}
export const defaultTiming: Timing = { duration: 6, rotation: 'Turntable', flight: 'Orbit', easing: 'Smooth',
  keys: { bouquet: [], butterfly: [] } }

export function interpolate(keys: Keyframe[], at: number, easing: Timing['easing'], fallback = 0): number {
  if (!keys.length) return fallback
  const right = keys.findIndex(key => key.at >= at)
  if (right < 0) return keys[keys.length - 1].degrees
  if (right === 0) return keys[0].degrees
  const a = keys[right - 1], b = keys[right]
  const t = (at - a.at) / (b.at - a.at)
  const eased = easing === 'Smooth' ? t * t * (3 - 2 * t) : t
  return a.degrees + (b.degrees - a.degrees) * eased
}

export function saveKey(keys: Keyframe[], at: number, degrees: number) {
  return [...keys.filter(key => key.at !== at), { at, degrees }].sort((a, b) => a.at - b.at)
}

const TAU = 2 * Math.PI
export function pose(timing: Timing, progress: number) {
  const phase = progress * TAU
  const frames = (track: Track) => interpolate(timing.keys[track], progress, timing.easing) * Math.PI / 180
  const bouquet = timing.rotation === 'Keyframes' ? frames('bouquet')
    : timing.rotation === 'Turntable' ? phase
    : timing.rotation === 'Sway' ? Math.sin(phase) * 0.62 : 0
  const butterfly = .64 + (timing.flight === 'Keyframes' ? frames('butterfly')
    : timing.flight === 'Orbit' ? phase
    : timing.flight === 'Flutter' ? Math.sin(phase * 2) * 0.32 : 0)
  return { bouquet, butterfly, flap: timing.flight === 'Still' ? .64 * 8 : phase * 8 + .64 * 8 }
}

export function loopSeconds(settings: { timing: Timing; speed: number }) {
  return settings.timing.duration / settings.speed
}

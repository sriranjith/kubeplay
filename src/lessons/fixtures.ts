import type { Tone } from './types'

export function tile(name: string, detail: string, tone: Tone = 'idle') {
  return { name, detail, tone }
}

export function panel(title: string, ...tiles: ReturnType<typeof tile>[]) {
  return { title, tiles }
}

/**
 * r52 (Hafiz) — the sounds that cover a bad word. Each is synthesised with Web Audio for exactly
 * as long as the word lasts (a TV bleep is a held tone, not a one-shot), with short fades so the
 * edges never click. The same function feeds the live preview and the export.
 */
import type { BleepSound } from './config'

const FADE = 0.008

/** Schedules one covering sound into `ctx` from `when` for `dur` seconds. */
export function scheduleBleep(ctx: BaseAudioContext, out: AudioNode, sound: BleepSound, when: number, dur: number, gain: number, skip = 0) {
  if (sound === 'mute' || dur <= 0.01 || gain <= 0) return [] as AudioScheduledSourceNode[]
  const t0 = Math.max(0, when)
  const len = dur - Math.max(0, skip)
  if (len <= 0.01) return []
  const t1 = t0 + len
  const g = ctx.createGain()
  g.connect(out)
  const level = 0.42 * gain
  g.gain.setValueAtTime(0, t0)
  g.gain.linearRampToValueAtTime(level, t0 + FADE)
  g.gain.setValueAtTime(level, Math.max(t0 + FADE, t1 - FADE))
  g.gain.linearRampToValueAtTime(0, t1)
  const nodes: AudioScheduledSourceNode[] = []
  const osc = (type: OscillatorType, f: number, to: AudioNode, a = 1) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    const og = ctx.createGain()
    og.gain.value = a
    o.connect(og).connect(to)
    o.start(t0)
    o.stop(t1 + 0.02)
    nodes.push(o)
    return o
  }
  switch (sound) {
    case 'beep':
      osc('sine', 1000, g)
      break
    case 'beep-low':
      osc('sine', 640, g, 0.85)
      osc('sine', 1280, g, 0.12)
      break
    case 'buzz': {
      // a low square through a soft low-pass: the quiz-show "wrong answer"
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 1400
      lp.connect(g)
      osc('square', 110, lp, 0.55)
      osc('sawtooth', 116, lp, 0.35)
      break
    }
    case 'horn': {
      // two detuned saws a third apart, like a car horn
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2200
      lp.connect(g)
      osc('sawtooth', 415, lp, 0.42)
      osc('sawtooth', 523, lp, 0.36)
      break
    }
    case 'whistle': {
      // a high sine with a fast trill (the referee's pea whistle)
      const o = osc('sine', 2700, g, 0.9)
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 26
      const depth = ctx.createGain()
      depth.gain.value = 120
      lfo.connect(depth).connect(o.frequency)
      lfo.start(t0)
      lfo.stop(t1 + 0.02)
      nodes.push(lfo)
      break
    }
    case 'cuckoo': {
      // "কু-কু": two falling notes, repeated for as long as the word lasts
      const o = osc('triangle', 784, g, 0.9)
      const step = 0.32
      for (let t = t0, i = 0; t < t1; t += step / 2, i++) o.frequency.setValueAtTime(i % 2 ? 622 : 784, t)
      break
    }
  }
  return nodes
}

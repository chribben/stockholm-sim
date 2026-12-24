// The town and the recorded dialogue share one mute control.
import { clamp, smooth } from '../core/data'
import { HAND } from '../core/device'
import { XMAS } from '../core/season'
import { Choir } from './choir'
import { PhoneSpeech, SwedishSpeech } from './speech'

export class Ambience {
  speech?: SwedishSpeech | PhoneSpeech
  private ctx: AudioContext | null = null; private master!: GainNode; private dry!: GainNode; private wet!: GainNode; private wind!: GainNode; private windF!: BiquadFilterNode; private water!: GainNode; private noise!: AudioBuffer; private tGull = 5; private tBell = 24; private t = 0
  muted = false; private quarter = 0; private talk!: GainNode; private voices: { o: OscillatorNode; f1: BiquadFilterNode; f2: BiquadFilterNode; g: GainNode; base: number; next: number; left: number }[] = []; private choir: Choir | null = null; private roar!: GainNode; private hiss!: GainNode; private tCrack = 0; private tCaw = 4; private era = 'now'; private toll = 2; private snow = XMAS; private windy: { stop: () => void } | null = null
  start() {
    if (this.ctx) { this.resume(); return }
    const c = this.ctx = new AudioContext({ latencyHint: HAND ? 'playback' : 'interactive' }), sr = c.sampleRate; this.master = c.createGain(); this.master.gain.value = 0
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; this.master.connect(comp).connect(c.destination)
    const background = c.createGain(); background.connect(this.master)
    const speech = new SwedishSpeech(c, this.master, background)
    this.speech = HAND ? new PhoneSpeech(background, speech) : speech
    this.dry = c.createGain(); this.dry.connect(background)
    // Skip the long stereo convolution on phones to leave time for audio output.
    this.wet = c.createGain()
    if (!HAND) {
      const ir = c.createBuffer(2, sr * 2.1, sr); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) { const t = i / sr; d[i] = (Math.random() * 2 - 1) * (Math.exp(-t * 3.4) * 0.6 + (t < 0.09 ? Math.exp(-t * 30) : 0)) } }
      const rv = c.createConvolver(); rv.buffer = ir; this.wet.gain.value = 0.2; const wetF = c.createBiquadFilter(); wetF.type = 'lowpass'; wetF.frequency.value = 3600; this.wet.connect(rv).connect(wetF).connect(background)
    }
    this.noise = c.createBuffer(1, sr * 5, sr); { const d = this.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.985 + w * 0.12; d[i] = b * 0.7 + w * 0.12 } const f = Math.floor(sr * 0.2); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[d.length - f + i] * (1 - k) } }
    const bed = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopEnd = 4.8; const bf = c.createBiquadFilter(); bf.type = type; bf.frequency.value = f; bf.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(bf).connect(g).connect(this.dry); s.start(0, Math.random() * 3); return { g, bf } }
    const w = bed('lowpass', 420, 0.4); this.wind = w.g; this.windF = w.bf; this.water = bed('bandpass', 760, 0.55).g; this.roar = bed('lowpass', 210, 0.7).g; this.hiss = bed('bandpass', 1500, 0.3).g
    // talk you can hear but not make out: a few voices, each a buzzing tone shaped by two moving vowels
    this.talk = c.createGain(); this.talk.gain.value = 0; const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; this.talk.connect(soft); soft.connect(this.dry); soft.connect(this.wet)
    for (let i = 0; i < 5; i++) { const base = [104, 122, 178, 201, 224][i], o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g2 = c.createGain(); o.type = 'sawtooth'; o.frequency.value = base; for (const f of [f1, f2]) { f.type = 'bandpass'; f.Q.value = 5 } f1.frequency.value = 500; f2.frequency.value = 1300; g2.gain.value = 0.45; g.gain.value = 0; p.pan.value = -0.7 + i * 0.35; o.connect(f1).connect(g); o.connect(f2).connect(g2).connect(g); g.connect(p).connect(this.talk); o.start(); this.voices.push({ o, f1, f2, g, base, next: 0, left: 0 }) }
    if (XMAS) this.choir = new Choir(c, this.dry, this.wet)
    this.setMuted(this.muted)
  }
  resume() {
    const c = this.ctx
    if (c && !this.muted && c.state === 'suspended') void c.resume().catch(() => {})
  }
  setMuted(m: boolean) {
    this.muted = m
    if (m) this.speech?.stop()
    else this.resume()
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.4)
  }
  update(dt: number, s: { shore: number; ground: number; sky: number; sun: number; high: number; chatter: number; choir: number; pan: number; hour: number; era: string; act: number; fire: number }) {
    const c = this.ctx; if (!c || this.muted || c.state !== 'running') return
    this.t += dt; const now = c.currentTime, gust = 0.5 + 0.3 * Math.sin(this.t * 0.37) + 0.2 * Math.sin(this.t * 0.93 + 2)
    this.wind.gain.setTargetAtTime((0.10 + 0.16 * s.sky + 0.12 * s.high) * (0.5 + gust * 0.7), now, 0.6); this.windF.frequency.setTargetAtTime(260 + 340 * gust * (0.4 + s.sky * 0.6), now, 0.8)
    const near = clamp(smooth(12, 1, s.shore) * 0.85 + smooth(6.5, 2.5, s.ground) * 0.18); this.water.gain.setTargetAtTime(near * (0.16 + 0.10 * Math.sin(this.t * 1.35) + 0.05 * Math.sin(this.t * 2.3 + 1)), now, 0.25)
    if (this.era !== s.era) { this.era = s.era; this.snow = XMAS && s.era === 'now'; this.toll = 5; this.tBell = 40; this.tCaw = 3 + Math.random() * 4 }
    const puff = 0.75 + 0.25 * Math.sin(this.t * 1.7) * Math.sin(this.t * 0.71 + 1); this.roar.gain.setTargetAtTime(s.fire * 1.5 * puff, now, 0.4); this.hiss.gain.setTargetAtTime(s.fire * 0.10 * puff, now, 0.4)
    if (s.fire > 0.05 && (this.tCrack -= dt) < 0) { this.tCrack = (0.03 + Math.random() ** 2 * 0.5) / s.fire; this.crack(0.05 + Math.random() ** 3 * 0.34 * s.fire) }
    if (s.era !== 'now' && (this.toll -= dt) < 0) {
      // market days have an ordinary hour bell, the eighth of November a slow one, and a burning castle an alarm
      if (s.era === '1520') { if (s.act) { this.toll = 5.2; this.bell(0.085, 118, 0, 0.1) } else { this.toll = 38 + Math.random() * 20; for (let i = 0; i < 3; i++) this.bell(0.05, 196, i * 1.9, 0.15) } }
      else if (s.act) { this.toll = 0.82; this.bell(0.040, 330, 0, -0.6) } else { this.toll = 44; for (let i = 0; i < 2; i++) this.bell(0.05, 220, i * 1.8, -0.4) }
    }
    if (s.era !== 'now' && s.fire < 0.2 && (this.tCaw -= dt) < 0) { this.tCaw = (s.act ? 5 : 11) + Math.random() * 12; this.caw(0.03 + Math.random() * 0.03) }
    this.wet.gain.setTargetAtTime(0.07 + 0.42 * (1 - s.sky), now, 0.5)
    this.talk.gain.setTargetAtTime(s.chatter * 0.085, now, 0.7)
    if (s.chatter > 0.02) for (const v of this.voices) {
      if (now < v.next) continue; if (v.left-- <= 0) { v.left = 4 + Math.floor(Math.random() * 14); v.next = now + 0.5 + Math.random() * 2.6; v.g.gain.setTargetAtTime(0, now, 0.05); continue }
      const d = 0.11 + Math.random() * 0.15, up = Math.min(1, v.left / 6); v.next = now + d; v.o.frequency.setTargetAtTime(v.base * (0.88 + 0.16 * up + Math.random() * 0.16), now, 0.05); v.f1.frequency.setTargetAtTime(300 + Math.random() * 480, now, 0.03); v.f2.frequency.setTargetAtTime(900 + Math.random() * 1100, now, 0.03); v.g.gain.setTargetAtTime(0.45 + Math.random() * 0.55, now, 0.02); v.g.gain.setTargetAtTime(0.10, now + d * 0.62, 0.025)
    }
    this.choir?.update(dt, s.choir, s.pan, s.hour)
    if ((this.tGull -= dt) < 0) { this.tGull = (7 + Math.random() * 20 * (1.3 - near)) * (XMAS ? 3 : 1); if (s.sun > -0.05 && s.era !== '1520') this.gull(0.02 + near * 0.05) }
    if ((this.tBell -= dt) < 0) { this.tBell = 150 + Math.random() * 90; if (s.era !== 'now') return; const q = this.quarter = this.quarter % 4 + 1; for (let i = 0; i < q; i++) this.bell(0.05, 262, i * 1.7, -0.3) }
  }
  private out(pan: number, gain: number) { const c = this.ctx!, g = c.createGain(), p = c.createStereoPanner(); p.pan.value = pan; g.gain.value = gain; g.connect(p); p.connect(this.dry); p.connect(this.wet); return g }
  private gull(level: number) {
    const c = this.ctx!, o = this.out(Math.random() * 1.6 - 0.8, level), n = 2 + Math.floor(Math.random() * 5), base = 900 + Math.random() * 300; let t = c.currentTime + 0.05
    for (let i = 0; i < n; i++) { const d = 0.22 + Math.random() * 0.2, osc = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); osc.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = base * 2; f.Q.value = 1.6; osc.frequency.setValueAtTime(base * 0.8, t); osc.frequency.linearRampToValueAtTime(base * 1.35, t + d * 0.3); osc.frequency.exponentialRampToValueAtTime(base * 0.75, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.04); g.gain.exponentialRampToValueAtTime(0.01, t + d); osc.connect(f).connect(g).connect(o); osc.start(t); osc.stop(t + d + 0.05); t += d + 0.05 + Math.random() * 0.12 }
  }
  bell(level = 0.08, f0 = 208, delay = 0, pan = 0) {
    const c = this.ctx; if (!c || this.muted) return; const t = c.currentTime + 0.05 + delay, o = this.out(pan, level), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(o)
    for (const [r, a, d] of [[0.5, 0.7, 7], [1, 1, 5], [1.19, 0.6, 3.6], [1.5, 0.35, 2.8], [2, 0.6, 2.4], [2.66, 0.25, 1.4], [3.01, 0.2, 1.1], [4.16, 0.12, 0.6]]) { const s = c.createOscillator(), g = c.createGain(); s.frequency.value = f0 * r * (1 + (Math.random() - 0.5) * 0.001); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.4, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(g).connect(lp); s.start(t); s.stop(t + d) }
  }
  /** A beam splitting in the fire. */
  private crack(level: number) { const c = this.ctx!, t = c.currentTime + 0.01, o = this.out(Math.random() * 1.6 - 0.9, level), n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), T = 0.02 + Math.random() * 0.09; n.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 2600; f.Q.value = 1.2; g.gain.setValueAtTime(3, t); g.gain.exponentialRampToValueAtTime(0.01, t + T); n.connect(f).connect(g).connect(o); n.start(t, Math.random() * 4, T + 0.02) }
  /** A crow on some gable. */
  private caw(level: number) {
    const c = this.ctx!, o = this.out(Math.random() * 1.6 - 0.8, level), n = 2 + Math.floor(Math.random() * 3), base = 430 + Math.random() * 120; let t = c.currentTime + 0.05
    for (let i = 0; i < n; i++) { const d = 0.24 + Math.random() * 0.1, a = c.createOscillator(), b = c.createOscillator(), bg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(); a.type = 'sawtooth'; b.frequency.value = 62 + Math.random() * 14; bg.gain.value = 190; b.connect(bg).connect(a.frequency); a.frequency.setValueAtTime(base * 1.1, t); a.frequency.linearRampToValueAtTime(base * 0.82, t + d); f.type = 'bandpass'; f.frequency.value = 1350; f.Q.value = 1.4; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.03); g.gain.setValueAtTime(0.9, t + d * 0.6); g.gain.linearRampToValueAtTime(0, t + d); a.connect(f).connect(g).connect(o); a.start(t); b.start(t); a.stop(t + d + 0.02); b.stop(t + d + 0.02); t += d + 0.16 + Math.random() * 0.1 }
  }
  /** The king's trumpeters: a call on the few notes a trumpet without valves can play. */
  trumpet() {
    const c = this.ctx; if (!c || this.muted) return; const t0 = c.currentTime + 0.5
    for (const [f0, pan] of [[233, -0.25], [234.2, 0.2]]) { const o = this.out(pan, 0.045); for (const [at, len, h] of [[0, 0.20, 2], [0.24, 0.20, 2], [0.48, 0.55, 3], [1.10, 0.20, 2], [1.34, 0.20, 3], [1.58, 1.5, 4]]) { const s = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), t = t0 + at; s.type = 'sawtooth'; s.frequency.setValueAtTime(f0 * h / 2 * 0.985, t); s.frequency.linearRampToValueAtTime(f0 * h / 2, t + 0.05); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2500, t + 0.07); f.frequency.linearRampToValueAtTime(1500, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.035); g.gain.setValueAtTime(0.8, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len); s.connect(f).connect(g).connect(o); s.start(t); s.stop(t + len + 0.02) } }
  }
  /** Crossing over: a wind that rises and lets go, with a deep note under it. */
  rush(T: number) {
    const c = this.ctx; if (!c || this.muted) return; this.hush(); const t = c.currentTime, o = this.out(0, 0.34), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), low = c.createOscillator(), lg = c.createGain(), all = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(2300, t + T); f.frequency.exponentialRampToValueAtTime(300, t + T + 1.1); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + T * 0.92); g.gain.linearRampToValueAtTime(0, t + T + 1.1)
    low.frequency.setValueAtTime(48, t); low.frequency.exponentialRampToValueAtTime(96, t + T); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(0.8, t + T * 0.9); lg.gain.exponentialRampToValueAtTime(0.01, t + T + 1.6); s.connect(f).connect(g).connect(all); low.connect(lg).connect(all); all.connect(o); s.start(t, Math.random() * 3); low.start(t); s.stop(t + T + 1.2); low.stop(t + T + 1.7)
    this.windy = { stop: () => { all.gain.setTargetAtTime(0, c.currentTime, 0.14) } }
  }
  /** The crossing was given up. */
  hush() { this.windy?.stop(); this.windy = null }
  /** Pigeons taking off: a quick clatter of wings. */
  wings(d: number, pan: number) {
    const c = this.ctx; if (!c || this.muted) return; const t = c.currentTime, o = this.out(clamp(pan, -1, 1) * 0.8, 0.13 / (1 + d * 0.22)), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), n = 9 + Math.floor(Math.random() * 4); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 700; f.Q.value = 0.7; g.gain.setValueAtTime(0, t)
    for (let i = 0; i < n; i++) { const a = t + i * (0.062 + i * 0.0022), k = (1 - i / n) * 1.5; g.gain.setValueAtTime(0.02, a); g.gain.linearRampToValueAtTime(k, a + 0.008); g.gain.exponentialRampToValueAtTime(0.02, a + 0.045) } g.gain.linearRampToValueAtTime(0, t + n * 0.09); s.connect(f).connect(g).connect(o); s.start(t, Math.random() * 3, n * 0.09 + 0.05)
  }
  /** Snow under a boot: a quick series of tiny cracks, bright at first and duller as it packs. */
  private crunch(t: number, o: GainNode, run: boolean) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), low = c.createBiquadFilter(), g = c.createGain(), T = run ? 0.13 : 0.21; s.buffer = this.noise; s.playbackRate.value = 1.5 + Math.random() * 0.4; f.type = 'bandpass'; f.Q.value = 0.75; f.frequency.setValueAtTime(3100 + Math.random() * 900, t); f.frequency.exponentialRampToValueAtTime(1250, t + T); low.type = 'highshelf'; low.frequency.value = 5200; low.gain.value = -9
    g.gain.setValueAtTime(0, t); for (let a = 0.004; a < T; a += 0.008 + Math.random() * 0.012) { const k = Math.sin(Math.PI * Math.min(1, a / T) ** 0.6); g.gain.linearRampToValueAtTime((0.5 + Math.random() * 1.7) * k, t + a); g.gain.linearRampToValueAtTime(0.18 * k, t + a + 0.006) } g.gain.linearRampToValueAtTime(0, t + T + 0.02); s.connect(f).connect(low).connect(g).connect(o); s.start(t, Math.random() * 3, T * 2 + 0.1)
  }
  /** Somebody else's footstep, fainter with distance. */
  passer(d: number, pan: number) { this.step(false, 0.085 / (1 + d * d * 0.09), clamp(pan, -1, 1) * 0.8) }
  step(run: boolean, level = run ? 0.30 : 0.19, pan = (Math.random() - 0.5) * 0.3) {
    const c = this.ctx; if (!c || this.muted) return; const t = c.currentTime, o = this.out(pan, level)
    if (this.snow) { this.crunch(t, o, run); return }
    const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 850 + Math.random() * 900; f.Q.value = 0.9; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.6, t + 0.004); g.gain.exponentialRampToValueAtTime(0.02, t + 0.07 + Math.random() * 0.04); s.connect(f).connect(g).connect(o); s.start(t, Math.random() * 4, 0.16)
    const k = c.createOscillator(), kg = c.createGain(); k.frequency.setValueAtTime(130, t); k.frequency.exponentialRampToValueAtTime(58, t + 0.06); kg.gain.setValueAtTime(0.55, t); kg.gain.exponentialRampToValueAtTime(0.01, t + 0.08); k.connect(kg).connect(o); k.start(t); k.stop(t + 0.1)
  }
}

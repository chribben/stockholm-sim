// The Lucia choir on Stortorget. Four voices sing old carols that anyone may use; the voices are built from sung vowels, not recordings.
import { clamp } from '../core/data'

/** Notes are written as "pitch:beats", with rests as "-". Chords give the harmony that the lower voices sing. */
interface Song { bpm: number; key: number; tune: string; chords: string }
const N: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const midi = (s: string) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s)!; return N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12 }
const SONGS: Song[] = [
  // Stilla natt (Franz Xaver Gruber, 1818), three beats to the bar
  { bpm: 78, key: 0, tune: 'G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 C4:6', chords: 'C:12 G:6 C:6 F:6 C:6 F:6 C:6 G:6 C:6 C:3 G:3 C:6' },
  // O Tannenbaum (German folk tune)
  { bpm: 92, key: 0, tune: 'C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:1.5 C5:.5 C5:.5 A4:.5 D5:1.5 C5:.5 C5:.5 Bb4:.5 Bb4:1.5 Bb4:.5 Bb4:.5 G4:.5 C5:1.5 Bb4:.5 Bb4:.5 A4:.5 A4:1 C4:1 F4:.75 F4:.25 F4:1.5 G4:.5 A4:.75 A4:.25 A4:1.5 A4:.5 G4:.5 A4:.5 Bb4:1 E4:1 G4:1 F4:3', chords: 'F:1 F:3 F:3 C:3 F:3 Bb:3 C:3 C:3 F:3 F:3 F:3 C:3 F:3' },
  // Deck the Halls (Welsh tune)
  { bpm: 138, key: 0, tune: 'C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 F4:1 E4:1 F4:2 C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 G4:.5 A4:.5 Bb4:.5 G4:.5 A4:1.5 G4:.5 F4:1 E4:1 F4:2 G4:1.5 A4:.5 Bb4:1 G4:1 A4:1.5 Bb4:.5 C5:1 G4:1 A4:.5 B4:.5 C5:1 D5:.5 E5:.5 F5:1 E5:1 D5:1 C5:2 C5:1.5 Bb4:.5 A4:1 G4:1 F4:1 G4:1 A4:1 F4:1 D5:.5 D5:.5 D5:.5 D5:.5 C5:1.5 Bb4:.5 A4:1 G4:1 F4:2', chords: 'F:8 C:2 F:2 F:1 C:1 F:2 F:8 C:2 F:2 F:1 C:1 F:2 C:4 F:4 F:2 G:2 C:1 G:1 C:2 F:8 Bb:2 F:2 F:1 C:1 F:2' },
  // Jingle Bells, the chorus (James Lord Pierpont, 1857)
  { bpm: 168, key: 0, tune: 'A4:1 A4:1 A4:2 A4:1 A4:1 A4:2 A4:1 C5:1 F4:1.5 G4:.5 A4:4 Bb4:1 Bb4:1 Bb4:1.5 Bb4:.5 Bb4:1 A4:1 A4:1 A4:.5 A4:.5 A4:1 G4:1 G4:1 A4:1 G4:2 C5:2 A4:1 A4:1 A4:2 A4:1 A4:1 A4:2 A4:1 C5:1 F4:1.5 G4:.5 A4:4 Bb4:1 Bb4:1 Bb4:1.5 Bb4:.5 Bb4:1 A4:1 A4:1 A4:.5 A4:.5 C5:1 C5:1 Bb4:1 G4:1 F4:4', chords: 'F:16 Bb:4 F:4 G:4 C:4 F:16 Bb:4 F:4 C:4 F:4' },
]
const parse = (s: string) => { let t = 0; return s.split(' ').map(w => { const [p, d] = w.split(':'), n = { p, t, d: +d }; t += n.d; return n }) }
/** The first three resonances of the vowels a, o, e and u. */
const VOWELS = [[760, 1180, 2700], [480, 860, 2550], [430, 1950, 2650], [350, 760, 2400]]

export class Choir {
  private bus: GainNode; private pan: StereoPannerNode; private far: BiquadFilterNode; private wait = 2.5; private song = 0; private from = 0; private until = 0; private notes: { hz: number; t: number; d: number; v: number; a: number }[] = []; private waves = new Map<string, PeriodicWave>()
  constructor(private c: AudioContext, dry: AudioNode, wet: AudioNode) {
    this.bus = c.createGain(); this.bus.gain.value = 0; this.pan = c.createStereoPanner(); this.far = c.createBiquadFilter(); this.far.type = 'lowpass'; this.far.frequency.value = 5000; this.bus.connect(this.far).connect(this.pan); this.pan.connect(dry); const w = c.createGain(); w.gain.value = 1.3; this.pan.connect(w); w.connect(wet)
  }
  /** A tone that already has the vowel in it: every overtone as strong as the mouth would make it at this pitch. */
  private wave(hz: number, vowel: number) { const key = hz.toFixed(1) + vowel, old = this.waves.get(key); if (old) return old; const v = VOWELS[vowel], n = 26, re = new Float32Array(n), im = new Float32Array(n); for (let i = 1; i < n; i++) { const f = i * hz; let a = 0; v.forEach((F, k) => { a += [1, 0.62, 0.20][k] / (1 + ((f - F) / [95, 120, 190][k]) ** 2) }); im[i] = (a + (i === 1 ? 0.28 : 0.012)) / i ** 0.55 } const w = this.c.createPeriodicWave(re, im); this.waves.set(key, w); return w }
  private begin(at: number) {
    const s = SONGS[this.song++ % SONGS.length], beat = 60 / s.bpm, tune = parse(s.tune), hz = (m: number) => 440 * 2 ** ((m - 69) / 12); this.notes = []; this.from = at
    tune.forEach((n, i) => { const m = midi(n.p), last = i === tune.length - 1; this.notes.push({ hz: hz(m), t: n.t * beat, d: n.d * beat * (last ? 1.15 : 0.97), v: i, a: 1 }) })
    // the harmony: alto and tenor take the nearest notes of the chord under the tune, the bass its root
    let alto = 60, tenor = 55; for (const n of parse(s.chords)) {
      const root = N[n.p[0]] + (n.p[1] === 'b' ? -1 : 0), tones = [root, root + 4, root + 7], beats = n.d > 4 ? 2 : 1; for (let k = 0; k < beats; k++) {
        const t = n.t + k * n.d / beats, d = n.d / beats, top = tune.reduce((l, q) => q.t < t + d && q.t + q.d > t ? Math.min(l, midi(q.p)) : l, 99), pick = (near: number, max: number, not: number) => { let b = 0, e = 1e9; for (const q of tones) for (let o = 36; o <= 72; o += 12) { const m = q + o; if (m > max || m < 45 || m % 12 === not) continue; const w = Math.abs(m - near); if (w < e) { e = w; b = m } } return b }
        alto = pick(alto * 0.5 + 30.5, top - 2, -1); tenor = pick(tenor * 0.5 + 27.5, alto - 2, alto % 12); let bass = root + 48; if (bass > 52) bass -= 12
        for (const [m, a] of [[alto, 0.52], [tenor, 0.46], [bass, 0.50]]) this.notes.push({ hz: hz(m), t: t * beat, d: d * beat * 0.98, v: Math.floor(t), a })
      }
    }
    this.notes.sort((a, b) => a.t - b.t); const e = tune[tune.length - 1]; this.until = at + (e.t + e.d) * beat
  }
  /** Three singers a little apart in time and pitch on every note, each with their own vibrato. */
  private sing(n: { hz: number; d: number; v: number; a: number }, t: number) {
    const c = this.c, w = this.wave(n.hz, (n.v * 3 + (n.v >> 2)) % 4), g = c.createGain(), rise = Math.min(0.09, n.d * 0.3), end = t + n.d; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.a, t + rise); g.gain.setTargetAtTime(n.a * 0.80, t + rise, 0.35); g.gain.setTargetAtTime(0, end - 0.04, 0.055); g.connect(this.bus)
    for (let i = 0; i < 3; i++) { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), t0 = t + i * 0.012 + Math.random() * 0.014, cents = [-9, 2, 10][i] + (Math.random() - 0.5) * 5; o.setPeriodicWave(w); o.frequency.value = n.hz; o.detune.setValueAtTime(cents - 28, t0); o.detune.linearRampToValueAtTime(cents, t0 + 0.07); l.frequency.value = 4.9 + i * 0.35 + Math.random() * 0.3; lg.gain.setValueAtTime(0, t0); lg.gain.linearRampToValueAtTime(n.d > 0.5 ? 15 : 5, t0 + Math.min(0.5, n.d * 0.7)); l.connect(lg).connect(o.detune); o.connect(g); o.start(t0); l.start(t0); o.stop(end + 0.32); l.stop(end + 0.32) }
  }
  update(dt: number, level: number, pan: number, hour: number) {
    const now = this.c.currentTime, on = level > 0.012 && hour > 9.5 && hour < 21.5; this.bus.gain.setTargetAtTime(on ? 0.080 * level : 0, now, 0.35); this.pan.pan.setTargetAtTime(clamp(pan, -1, 1) * 0.8, now, 0.12); this.far.frequency.setTargetAtTime(1100 + 5200 * level, now, 0.3)
    if (!on && !this.notes.length) return
    if (!this.notes.length && now > this.until) { if ((this.wait -= dt) < 0) { this.wait = 6 + Math.random() * 5; this.begin(now + 0.15) } }
    // notes are handed over a moment before they sound; after a pause in another tab the late ones are left out
    while (this.notes.length && this.from + this.notes[0].t < now + 0.35) { const n = this.notes.shift()!, t = this.from + n.t; if (on && t > now - 0.02) this.sing(n, Math.max(now, t)) }
  }
}

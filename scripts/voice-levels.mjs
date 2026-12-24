// Analyse the existing Swedish recordings once. Phones can animate speech
// from the media clock without decoding a second copy of the audio.
import { execFileSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'

const levels = {}
for (const voice of ['f', 'm']) {
  const dir = 'public/voices/sv/' + voice
  for (const file of readdirSync(dir).filter(f => f.endsWith('.mp3')).sort()) {
    const data = execFileSync('ffmpeg', ['-v', 'error', '-i', dir + '/' + file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'])
    const samples = new Float32Array(data.buffer, data.byteOffset, data.length / 4)
    let envelope = ''
    // One mouth opening (0–9) per 50 ms, using the same response as the live meter.
    for (let i = 0; i < samples.length; i += 800) {
      const frame = samples.subarray(i, i + 800)
      let sum = 0
      for (const value of frame) sum += value * value
      envelope += Math.round(9 * Math.min(1, Math.max(0, Math.sqrt(sum / frame.length) - 0.004) * 7))
    }
    levels[voice + '/' + file.slice(0, -4)] = envelope
  }
}
writeFileSync('src/audio/voice-levels.json', JSON.stringify(levels, null, 2) + '\n')

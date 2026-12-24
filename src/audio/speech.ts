import levels from './voice-levels.json'

const clipUrl = (voice: string, id: string) => `${import.meta.env.BASE_URL}voices/sv/${voice}/${id}.mp3`

// One conversation at a time. Only fetch the current line, even on a busy square.
export class SwedishSpeech {
  private request?: AbortController
  private sources: AudioBufferSourceNode[] = []
  private lineGain?: GainNode
  private meter: AnalyserNode
  private samples = new Float32Array(1024)
  private context: AudioContext
  private ambience: GainNode

  constructor(context: AudioContext, master: GainNode, ambience: GainNode) {
    this.context = context
    this.ambience = ambience
    this.meter = context.createAnalyser()
    this.meter.fftSize = this.samples.length
    this.meter.connect(master)
  }

  stop() {
    if (!this.request) return
    this.request.abort()
    this.request = undefined
    const now = this.context.currentTime
    // A very short fade prevents clicks when a reply interrupts a vowel.
    if (this.lineGain) {
      this.lineGain.gain.setValueAtTime(1, now)
      this.lineGain.gain.linearRampToValueAtTime(0, now + 0.012)
    }
    this.lineGain = undefined
    for (const source of this.sources) {
      source.onended = null
      source.stop(now + 0.012)
    }
    this.sources = []
    this.ambience.gain.setTargetAtTime(1, now, 0.18)
  }

  // Return silence while loading and after playback. On failure let the crowd
  // animate from the subtitle, just as it does when sound is switched off.
  play(clips: string[], voice: 'f' | 'm', rate: number, onError?: () => void) {
    this.stop()
    const request = this.request = new AbortController()
    const c = this.context
    let failed = false
    const load = async (id: string) => {
      const response = await fetch(clipUrl(voice, id), { signal: request.signal })
      if (!response.ok) throw new Error('Missing dialogue clip')
      return c.decodeAudioData(await response.arrayBuffer())
    }
    const fail = () => {
      if (this.request !== request) return
      failed = true
      this.stop()
      onError?.()
    }
    // A suspended context can leave resume() pending even after a successful download.
    const timeout = setTimeout(fail, 10000)
    request.signal.addEventListener('abort', () => clearTimeout(timeout))
    // A reply can interrupt a download, decoding or a queued second clip.
    void Promise.all([c.resume(), Promise.all(clips.map(load))]).then(([, buffers]) => {
      if (request.signal.aborted) return
      clearTimeout(timeout)
      let start = c.currentTime
      this.lineGain = c.createGain()
      this.lineGain.connect(this.meter)
      this.ambience.gain.setTargetAtTime(0.35, start, 0.06)
      for (const buffer of buffers) {
        const source = c.createBufferSource()
        source.buffer = buffer
        source.playbackRate.value = rate
        source.connect(this.lineGain)
        this.sources.push(source)
        source.start(start)
        start += buffer.duration / rate
      }
      this.sources[this.sources.length - 1].onended = () => {
        if (this.request === request) this.stop()
      }
    }).catch(fail)
    return () => {
      if (failed) return undefined
      if (this.request !== request || !this.sources.length) return 0
      this.meter.getFloatTimeDomainData(this.samples)
      let energy = 0
      for (const x of this.samples) energy += x * x
      return Math.min(1, Math.max(0, Math.sqrt(energy / this.samples.length) - 0.004) * 7)
    }
  }
}

/** Play directly from the touch gesture, outside the city's real-time effects.
 * The media element also works while Android has suspended the AudioContext. */
export class PhoneSpeech {
  private audio?: HTMLAudioElement
  private timeout?: ReturnType<typeof setTimeout>

  constructor(private ambience: GainNode, private fallback: SwedishSpeech) {}

  stop() {
    this.fallback.stop()
    const audio = this.audio
    if (!audio) return
    this.audio = undefined
    clearTimeout(this.timeout)
    audio.onended = audio.onplaying = audio.onwaiting = audio.onerror = audio.onpause = null
    audio.pause()
    audio.removeAttribute('src')
    audio.load()
    this.ambience.gain.setTargetAtTime(1, this.ambience.context.currentTime, 0.18)
  }

  play(clips: string[], voice: 'f' | 'm', rate: number, onError?: () => void) {
    this.stop()
    const audio = this.audio = new Audio()
    let index = 0, playing = false
    let buffered: ReturnType<SwedishSpeech['play']> | undefined
    const failed = () => {
      if (this.audio !== audio) return
      this.stop()
      buffered = this.fallback.play(clips.slice(index), voice, rate, onError)
    }
    const waiting = () => {
      playing = false
      clearTimeout(this.timeout)
      this.timeout = setTimeout(failed, 6000)
    }
    const next = () => {
      waiting()
      audio.src = clipUrl(voice, clips[index])
      audio.preservesPitch = false
      audio.defaultPlaybackRate = audio.playbackRate = rate
      void audio.play().catch(failed)
    }
    audio.onplaying = () => {
      clearTimeout(this.timeout)
      playing = true
      this.ambience.gain.setTargetAtTime(0.25, this.ambience.context.currentTime, 0.06)
    }
    audio.onwaiting = waiting
    audio.onerror = failed
    audio.onpause = () => {
      // Respect an interruption from the phone. A tap can restart the line.
      if (audio.ended) return
      this.stop()
      onError?.()
    }
    audio.onended = () => {
      if (++index < clips.length) next()
      else this.stop()
    }
    next()
    return () => {
      if (buffered) return buffered()
      if (this.audio !== audio || !playing) return 0
      const envelope = (levels as Record<string, string>)[voice + '/' + clips[index]]
      return envelope ? Number(envelope[Math.floor(audio.currentTime * 20)] ?? 0) / 9 : undefined
    }
  }
}

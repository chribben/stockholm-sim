import type { Conversation, Line } from '../content/conversations'
import type { Site } from '../content/sites'

export class ConversationPanel {
  readonly element = document.getElementById('conversation')!
  private name = document.getElementById('speaker')!
  private speech = document.getElementById('speech')!
  private replies = document.getElementById('replies')!
  private replay = document.getElementById('replay') as HTMLButtonElement

  constructor(private sites: Site[], private speak: (line: Line) => void, private leave: (destination?: Site) => void) {
    document.getElementById('goodbye')!.onclick = () => leave()
  }

  open({ name, role, opening }: Conversation, audible: boolean) {
    this.element.hidden = false
    this.replay.hidden = this.replay.disabled = !audible
    this.name.textContent = name
    document.getElementById('occupation')!.textContent = role
    const show = (line: Line) => {
      this.speak(line)
      this.replay.onclick = () => this.speak(line)
      this.speech.textContent = line.text
      this.speech.classList.remove('swap')
      void this.speech.offsetWidth
      this.speech.classList.add('swap')
      this.replies.replaceChildren()
      const button = (label: string, action: () => void) => {
        const b = document.createElement('button'), key = document.createElement('kbd')
        key.textContent = String(this.replies.childElementCount + 1)
        b.append(key, label)
        b.onclick = action
        this.replies.append(b)
        return b
      }
      for (const reply of line.replies ?? []) button(reply.label, () => show(reply.line))
      const site = this.sites.find(s => s.id === line.destination)
      if (site) button('Guide me to ' + site.name, () => this.leave(site)).className = 'directions'
      if (!line.replies?.length) button('Ask something else', () => show(opening))
      this.name.parentElement!.scrollTop = 0
      this.name.focus({ preventScroll: true })
    }
    show(opening)
  }

  key(e: KeyboardEvent) {
    if (e.repeat) return
    if (e.code === 'Escape') this.leave()
    if (e.code === 'KeyR') this.replay.click()
    if (/^[123]$/.test(e.key)) (this.replies.children[Number(e.key) - 1] as HTMLButtonElement | undefined)?.click()
  }
}

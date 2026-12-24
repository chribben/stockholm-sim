/** Walking controls stay separate from the map, stories and conversations. */
export class WalkingControls {
  private hud = document.getElementById('hud')!
  private settings = document.getElementById('settings')!
  private timeline = document.getElementById('timePanel')!
  private settingsButton = document.getElementById('setBtn')!
  private clockButton = document.getElementById('clockBtn')!
  private moving = 0
  private press?: { id: number; x: number; y: number }

  constructor(private canvas: HTMLCanvasElement, private touch: boolean) {
    this.settingsButton.onclick = () => this.toggle(this.settings)
    this.clockButton.onclick = () => this.toggle(this.timeline)
    document.getElementById('closeSettings')!.onclick = () => this.close(true)
    for (const id of ['hideBtn', 'hideFromSettings']) {
      document.getElementById(id)!.onclick = () => this.immerse(true)
    }
    document.addEventListener('pointerdown', e => {
      if (!(e.target instanceof Element && e.target.closest('#settings, #setBtn, #clock'))) this.close()
    })
    // Dragging a thumb or mouse turns the camera. Only a tap restores the HUD.
    canvas.addEventListener('pointerdown', e => {
      if (this.hidden && e.isPrimary) this.press = { id: e.pointerId, x: e.clientX, y: e.clientY }
    })
    canvas.addEventListener('pointermove', e => {
      const p = this.press
      if (p?.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) this.press = undefined
    })
    canvas.addEventListener('pointerup', e => {
      if (this.press?.id === e.pointerId) this.immerse(false)
    })
    canvas.addEventListener('pointercancel', () => { this.press = undefined })
    document.addEventListener('pointerlockchange', () => {
      if (this.hidden && !document.pointerLockElement && document.body.dataset.mode === 'walk') this.immerse(false)
    })
  }

  get open() { return !this.settings.hidden || !this.timeline.hidden }
  get hidden() { return document.body.hasAttribute('data-immersive') }

  private toggle(panel: HTMLElement) {
    const opening = panel.hidden
    this.close()
    if (!opening) return
    this.reveal()
    panel.hidden = false
    const clock = panel === this.timeline
    const button = clock ? this.clockButton : this.settingsButton
    button.setAttribute('aria-expanded', 'true')
    if (!this.touch) document.getElementById(clock ? 'time' : 'closeSettings')!.focus({ preventScroll: true })
  }

  close(focus = false) {
    if (!this.open) return
    const button = this.settings.hidden ? this.clockButton : this.settingsButton
    this.settings.hidden = this.timeline.hidden = true
    button.setAttribute('aria-expanded', 'false')
    if (focus) button.focus({ preventScroll: true })
  }

  private immerse(on: boolean) {
    this.close()
    this.press = undefined
    this.reveal()
    this.canvas.focus({ preventScroll: true })
    this.hud.inert = on
    document.body.toggleAttribute('data-immersive', on)
    document.getElementById('restore')!.textContent = on
      ? (this.touch ? 'Tap to show controls' : 'Press H or click to show controls') : ''
  }

  /** Let the game handle the remaining shortcuts only when appropriate. */
  key(e: KeyboardEvent, today: boolean, unlock: () => void) {
    if (e.code === 'Tab') {
      if (this.hidden) this.immerse(false)
      this.reveal()
      unlock()
      return false
    }
    if (e.code === 'Escape') {
      if (this.hidden) this.immerse(false)
      else this.close(true)
      return true
    }
    if (e.code === 'KeyH' && !(e.target instanceof HTMLSelectElement)) {
      if (!e.repeat) this.immerse(!this.hidden)
      return true
    }
    if (e.code === 'KeyC' && today && !this.hidden && !(e.target instanceof HTMLSelectElement)) {
      if (!e.repeat) {
        unlock()
        this.toggle(this.timeline)
      }
      return true
    }
    return this.open || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement
  }

  private reveal() {
    this.moving = 0
    this.hud.classList.remove('moving')
  }

  update(dt: number, walking: boolean, arriving: boolean) {
    this.hud.classList.toggle('arriving', arriving)
    if (!walking || this.open || this.hidden) {
      if (this.moving) this.reveal()
    } else if (this.moving < 0.6) {
      this.moving += dt
      if (this.moving >= 0.6) this.hud.classList.add('moving')
    }
  }
}

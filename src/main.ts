import '@fontsource/libre-caslon-display/latin-400.css'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-500.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import './ui/style.css'
import './ui/walking.css'
import * as THREE from 'three'
import { Ambience } from './audio/ambience'
import { conversation, voiceFor } from './content/conversations'
import { GATES, type Gate, type PastBeat } from './content/moments'
import { SITES, type Beat, type Site } from './content/sites'
import { clamp, lerp, loadCity, smooth } from './core/data'
import { HAND } from './core/device'
import { Guide } from './core/guide'
import { SEASON, XMAS } from './core/season'
import { Crowd, type Person } from './people/crowd'
import { faceHeight, findSpeaker } from './people/interaction'
import { Pigeons } from './people/pigeons'
import { Player, type View } from './player/player'
import { Atmosphere } from './render/atmosphere'
import { CASTS } from './time/cast'
import type { Era, Moment } from './time/era'
import { HOLD, Shift } from './time/shift'
import { ConversationPanel } from './ui/conversation'
import { TownMap } from './ui/map'
import { WalkingControls } from './ui/walking'
import { World } from './world/world'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
type Mode = 'loading' | 'title' | 'walk' | 'story' | 'map' | 'talk'
let mode: Mode = 'loading'
const setMode = (m: Mode) => { mode = m; document.body.dataset.mode = m }
const store = { get<T>(k: string, d: T): T { try { return JSON.parse(localStorage.getItem('gamlastan.' + k) ?? '') as T } catch { return d } }, set(k: string, v: unknown) { try { localStorage.setItem('gamlastan.' + k, JSON.stringify(v)) } catch { /* private browsing */ } } }
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches

const startBtn = $<HTMLButtonElement>('start'), startText = $('startText'), bar = $('bar')
const progress = async (label: string, f: number) => { startText.textContent = label; bar.style.transform = `scaleX(${f})`; await new Promise(r => setTimeout(r, 24)) }
const fail = (msg: string) => { startText.textContent = msg; bar.style.transform = 'none' }

if (!XMAS) { const t = 'Walk through Stockholm’s old town. Meet the locals, discover nine historic places and travel back to 1520 and 1697.'; document.querySelector('.lead')!.textContent = t }

async function boot() {
  const canvas = $<HTMLCanvasElement>('view'); let world: World
  try { world = new World(canvas) } catch { fail('This browser can’t show 3D graphics (WebGL 2)'); return }
  let city; try { city = await loadCity(f => { bar.style.transform = `scaleX(${f * 0.3})` }) } catch { fail('The city data didn’t load. Reload the page to try again.'); return }
  await world.build(city, (l, f) => progress(l, 0.3 + f * 0.7))
  const cam = world.camera, player = new Player(cam, city, canvas, $('joystick')), sound = new Ambience(); player.circles.push(...world.circles)
  const controls = new WalkingControls(canvas, touch)
  const guide = new Guide(city, (x, y) => player.resolve(x, y))
  const crowd = new Crowd(city, world.folk, (x, y) => player.resolve(x, y), (a, b) => guide.clear(a, b), world.seats, [...SITES.map(s => s.pos as [number, number]), [17, -7]], world.plan); player.bodies = () => crowd.solid(); const pigeons = new Pigeons(city, (x, y) => player.resolve(x, y)); world.scene.add(pigeons.mesh); world.folk.shScene.add(pigeons.shade); player.place(17, -7, -72 * Math.PI / 180, 0.02)
  // the walls and the people of the past, made ready while the town of that time is in force
  for (const [m, p] of Object.entries(world.pasts) as [Moment, NonNullable<typeof world.past>][]) { player.addTime(m, p.segs, p.circles); city.use(p.layer); player.enterTime(m, p.fence); crowd.addTime(m, CASTS[m](), p.fence) }
  city.use(world.today0); player.enterTime('now', null)
  const town = new TownMap(city, $<HTMLCanvasElement>('mapCanvas'), $('mapPins'), id => world.colour(id))
  const seen = new Set(store.get<string[]>('seen', []).filter(id => SITES.some(s => s.id === id)))

  // ---- time of day, painted with the real sky colours
  const time = $<HTMLInputElement>('time')
  { const a = new Atmosphere(), stops: string[] = []; for (let h = 5; h <= 24; h += 0.5) { a.set(Math.min(h, 23.99)); const lit = 0.35 + 0.65 * smooth(-12, 4, a.altitude); stops.push('#' + a.zenith.clone().lerp(a.horizon, 0.55).multiplyScalar(lit * 1.1).getHexString()) } time.style.setProperty('--track', `linear-gradient(90deg, ${stops.join(',')})`) }
  const showTime = () => {
    const { hour, label } = world.atmos, m = Math.round(hour * 60 / 5) * 5
    const text = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    $('timeText').textContent = text
    $('timeLabel').textContent = label
    $('timePanel').dataset.label = label
    $('clockBtn').setAttribute('aria-label', `Change time of day, ${text}, ${label}`)
    time.value = String(hour < 5 ? 24 : hour)
    time.setAttribute('aria-valuetext', `${text}, ${label}`)
  }
  const setHour = (h: number) => { world.setHour(Math.min(h, 23.98)); showTime() }
  let lastHour = Math.floor(world.atmos.hour)
  time.addEventListener('input', () => { setHour(+time.value); const h = Math.floor(world.atmos.hour); if (h !== lastHour) { lastHour = h; sound.bell(0.05, 208, 0, 0.3) } })
  showTime()

  // ---- cuts and camera glides
  let fade = 0, fadeTo = 0, onDark: (() => void) | null = null
  const cut = (f: () => void) => { if (onDark) onDark(); fadeTo = 1; onDark = f }
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 62 }, from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 62 }; let glide = 1, glideT = 2, drift = 0
  const baseFov = () => innerWidth < innerHeight ? 74 : 62
  /** Frames a detail in the part of the picture that the text leaves free. */
  const frame = (b: Pick<Beat, 'cam' | 'at' | 'fov'>, portrait = innerWidth / innerHeight < 1 || innerWidth <= 760) => {
    const fov = (b.fov ?? 54) * (portrait ? 1.25 : 1), P = new THREE.Vector3(b.cam[0], b.cam[2], -b.cam[1]), T = new THREE.Vector3(b.at[0], b.at[2], -b.at[1])
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(P, T, new THREE.Vector3(0, 1, 0))), half = Math.tan(fov * Math.PI / 360)
    q.multiply(portrait ? new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.atan(half * 0.42)) : new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan(half * innerWidth / innerHeight * 0.36)))
    return { p: P, q, fov }
  }
  let inDark: (() => void) | null = null
  const flyTo = (t: { p: THREE.Vector3; q: THREE.Quaternion; fov: number }) => {
    const a = [cam.position.x, -cam.position.z, cam.position.y], b = [t.p.x, -t.p.z, t.p.y], d = cam.position.distanceTo(t.p); drift = 0
    if (still || inDark || d > 46 || !guide.clear(a, b)) { cut(() => { Object.assign(from, { p: t.p.clone(), q: t.q.clone(), fov: t.fov }); pose.p.copy(t.p); pose.q.copy(t.q); pose.fov = t.fov; glide = 1; world.post.settle(); inDark?.(); inDark = null }); return false }
    from.p.copy(cam.position); from.q.copy(cam.quaternion); from.fov = cam.fov; pose.p.copy(t.p); pose.q.copy(t.q); pose.fov = t.fov; glide = 0; glideT = clamp(d / 7, 1.5, 3.4); return true
  }

  const resumeWalk = (quick: boolean, lock: boolean) => {
    returning = true
    player.update(0)
    const target = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: baseFov() }
    cam.position.copy(shown.p); cam.quaternion.copy(shown.q); cam.fov = shown.fov
    if (!flyTo(target)) returning = false
    else if (quick) glideT = 0.6
    player.enabled = true
    canvas.focus({ preventScroll: true })
    if (lock) void player.lock()
  }

  // ---- stories
  const story = $('story'); let site: Site | null = null, beat = 0
  const showBeat = (i: number) => {
    if (!site) return; beat = i; const b: PastBeat = site.beats[i], past = world.past; inDark = null
    if (past && b.act !== undefined || past && past.act) { const n = b.act ?? 0; if (past.act !== n) { if (n > past.act && world.era === '1697') world.act(n); else inDark = () => { world.act(n, true); crowd.skip(n); if (n && world.era === '1520') sound.trumpet() } } }
    $('sTitle').textContent = b.title; $('sText').textContent = b.text; $('sCount').textContent = `${i + 1} of ${site.beats.length}`
    $<HTMLButtonElement>('sBack').disabled = i === 0; $('sNext').textContent = i === site.beats.length - 1 ? 'Done' : 'Next'
    const body = $('sBody'); body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); flyTo(frame(b))
  }
  const openStory = (s: Site) => {
    if (mode !== 'walk') return; controls.close(); site = s; setMode('story'); player.enabled = false; player.unlock(); $('sLine').textContent = s.line; $('sName').textContent = s.name; story.hidden = false; showBeat(0); $('sName').focus({ preventScroll: true })
    if (world.past) world.past.hold = true; if (s.id === 'storkyrkan' || s.id === 'tyska') sound.bell(0.09, s.id === 'tyska' ? 233 : 175, 0.6)
  }
  const closeStory = () => {
    if (!site) return
    if (site === suggested) suggested = undefined
    const all = seen.size === SITES.length, past = world.past; if (past) { past.hold = false; been.add(world.era as Moment); store.set('been', [...been]) } else { seen.add(site.id); store.set('seen', [...seen]) } site = null; inDark = null; story.hidden = true; setMode('walk'); retarget(); marks()
    resumeWalk(false, !touch)
    if (past) say(world.era === '1520' && past.act ? 'The square stays as it was on 8 November. Hold T to go back to today.' : touch ? 'Hold the button to go back to today' : 'Look around as long as you like. Hold T to go back to today.', 9); else if (!all && seen.size === SITES.length) say('That was the last story. The town is yours, so try it by night.', 9)
  }
  let returning = false; const shown = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 62 }
  const step = (d: number) => { if (!site) return; const n = beat + d; if (n >= site.beats.length) closeStory(); else if (n >= 0) showBeat(n) }
  $('sNext').onclick = () => step(1); $('sBack').onclick = () => step(-1); $('sClose').onclick = closeStory

  // ---- the next stop
  let suggested: Site | undefined, destination: Site
  const retarget = () => {
    const distance = (s: Site) => Math.hypot(s.pos[0] - player.x, s.pos[1] - player.y)
    const next = suggested ?? SITES.find(s => !seen.has(s.id)) ?? SITES.reduce((a, s) => distance(s) > distance(a) ? s : a)
    guide.target(...next.pos)
    destination = next
    $('nextName').textContent = next.name
    tick = 0
  }

  // ---- map
  const map = $('map'), stops = $('stops'), pins = $('mapPins')
  const travel = (s: { pos: [number, number]; yaw: number }) => { closeMap(false); suggested = undefined; cut(() => { player.place(s.pos[0], s.pos[1], s.yaw * Math.PI / 180, 0.06); crowd.reset(); player.enabled = true; retarget(); world.post.settle() }) }
  const heading = (t: string) => { const h = document.createElement('li'); h.className = 'head'; h.innerHTML = '<h3></h3>'; h.firstElementChild!.textContent = t; stops.append(h) }, rows: HTMLElement[] = [], gatePins: HTMLElement[] = [], gateMarks: HTMLElement[] = []
  heading('Into the past')
  for (const g of GATES) {
    const b = document.createElement('button'); b.className = 'time'; b.innerHTML = '<i></i><b></b><small></small>'; b.children[1].textContent = g.name; b.children[2].textContent = g.line; b.onclick = () => travel(g); const li = document.createElement('li'); li.append(b); stops.append(li)
    const p = document.createElement('button'); p.className = 'pin time'; p.tabIndex = -1; p.innerHTML = '<i></i><span></span>'; p.children[1].textContent = g.name; p.setAttribute('aria-label', 'Go to ' + g.name); p.onclick = () => travel(g); gatePins.push(p)
    for (const e of [b, p]) { e.onmouseenter = e.onfocus = () => { b.classList.add('hot'); p.classList.add('hot') }; e.onmouseleave = e.onblur = () => { b.classList.remove('hot'); p.classList.remove('hot') } }
    const m = document.createElement('div'); m.className = 'time'; m.innerHTML = '<span></span>'; m.firstElementChild!.textContent = String(g.year); gateMarks.push(m)
  }
  heading('Today')
  for (const s of SITES) {
    const b = document.createElement('button'); b.innerHTML = '<i></i><b lang="sv"></b><small></small>'; b.children[1].textContent = s.name; b.children[2].textContent = s.line; b.onclick = () => travel(s); const li = document.createElement('li'); li.append(b); stops.append(li); rows.push(b)
    const p = document.createElement('button'); p.className = 'pin'; p.tabIndex = -1; p.innerHTML = '<i></i><span lang="sv"></span>'; p.children[1].textContent = s.name; p.setAttribute('aria-label', 'Go to ' + s.name); p.onclick = () => travel(s); pins.append(p)
    for (const e of [b, p]) { e.onmouseenter = e.onfocus = () => { b.classList.add('hot'); p.classList.add('hot') }; e.onmouseleave = e.onblur = () => { b.classList.remove('hot'); p.classList.remove('hot') } }
    const m = document.createElement('div'); m.innerHTML = '<span lang="sv"></span>'; m.firstElementChild!.textContent = s.name; $('marks').append(m)
  }
  pins.append(...gatePins); $('marks').append(...gateMarks)
  for (const g of GATES) { const m = document.createElement('div'); m.innerHTML = '<span></span>'; m.firstElementChild!.textContent = g.story.name; $('marks').append(m) }
  const marks = () => SITES.forEach((s, i) => { const on = seen.has(s.id); for (const e of [rows[i], pins.children[i], $('marks').children[i]]) e.classList.toggle('seen', on); rows[i].querySelector('small')!.textContent = s.line + (on ? ', visited' : '') })
  const openMap = () => { if (mode !== 'walk') return; controls.close(); setMode('map'); player.enabled = false; player.unlock(); map.hidden = false; town.draw(player.x, player.y, player.yaw); town.place([...SITES, ...GATES]); $('mTitle').focus({ preventScroll: true }) }
  const closeMap = (resume = true) => { if (mode !== 'map') return; map.hidden = true; setMode('walk'); canvas.focus({ preventScroll: true }); if (resume) { player.enabled = true; if (!touch) void player.lock() } }
  $('mapBtn').onclick = $('next').onclick = openMap; $('mClose').onclick = () => closeMap()

  // ---- settings
  const quality = $<HTMLSelectElement>('quality'), sens = $<HTMLInputElement>('sens'); quality.value = store.get('quality', 'auto'); if (!quality.value) quality.value = 'auto'; sens.value = String(store.get('sens', 1)); player.sensitivity = +sens.value
  // a phone remembers how sharp a picture it could keep up with
  if (HAND) { world.best = clamp(+store.get('sharp', world.best) || world.best, 1.15, 1.75); document.addEventListener('visibilitychange', () => { if (document.hidden) store.set('sharp', world.best) }) }
  world.setQuality(quality.value)
  quality.onchange = () => { world.setQuality(quality.value); store.set('quality', quality.value) }; sens.oninput = () => { player.sensitivity = +sens.value; store.set('sens', +sens.value) }
  const pace = $<HTMLInputElement>('pace'), people = $<HTMLSelectElement>('people'), AMOUNT: Record<string, number> = { many: 1, some: 0.45, none: 0 }
  pace.value = String(store.get('pace', 1)); player.pace = +pace.value; pace.oninput = () => { player.pace = +pace.value; store.set('pace', +pace.value) }
  people.value = store.get('people', 'many'); if (!people.value) people.value = 'many'; crowd.amount = AMOUNT[people.value]; people.onchange = () => { crowd.amount = AMOUNT[people.value]; store.set('people', people.value) }
  const season = $<HTMLSelectElement>('season'); season.value = SEASON; season.onchange = () => { store.set('season', season.value); location.reload() }
  player.view = store.get<View>('view', 'third') === 'first' ? 'first' : 'third'
  player.onView = v => { store.set('view', v); say(v === 'first' ? 'First person' : 'Third person', 2) }
  const swap = () => player.look(player.view === 'third' ? 'first' : 'third'); $('viewBtn').onclick = () => { swap(); canvas.focus({ preventScroll: true }) }
  const muteUi = () => {
    $('soundBtn').dataset.tip = sound.muted ? 'Turn sound on' : 'Mute sound'
    $('soundBtn').setAttribute('aria-pressed', String(!sound.muted))
  }
  const setMuted = (muted: boolean) => { sound.setMuted(muted); store.set('muted', muted); muteUi() }
  sound.muted = store.get('muted', false); muteUi()
  $('soundBtn').onclick = () => setMuted(!sound.muted)
  // The next touch after a tab switch or phone call can restore suspended audio.
  if (HAND) document.addEventListener('pointerdown', () => sound.resume(), { passive: true })

  // ---- travelling in time
  const been = new Set(store.get<Moment[]>('been', []).filter(m => GATES.some(g => g.id === m))), shiftBtn = $<HTMLButtonElement>('shift'), yearBox = $('year'), today = new Date().getFullYear(); let gate: Gate | null = null, calmFor = 0
  const gateOf = (e: Era) => GATES.find(g => g.id === e)
  const yearOf = (e: Era) => gateOf(e)?.year ?? today
  /** Puts the town, the walls and the people of another time in place. You stay where you are, unless something stands there. */
  const place = { x: 0, y: 0 }
  const enterEra = (e: Era, back: boolean) => {
    world.enter(e); player.enterTime(e, world.past?.fence ?? null); crowd.enter(e, back); if (back) player.place(place.x, place.y, player.yaw, player.pitch); else { player.place(player.x, player.y, player.yaw, player.pitch); player.unstick() } player.update(0.001)
    calmFor = 0; controls.close()
  }
  const arrived = (e: Era, back: boolean) => {
    world.busy = false; player.enabled = mode === 'walk'; tick = 0; const g = gateOf(e); document.body.dataset.era = e; delete document.body.dataset.crossing; if (g) { $('thenYear').textContent = String(g.year); $('thenDate').textContent = g.date } yearBox.classList.remove('on'); shiftBtn.style.setProperty('--p', '0'); setHourText()
    if (back) { sound.hush(); say(touch ? 'Keep holding the button until the other time has closed around you' : 'Keep holding T until the other time has closed around you', 6); return }
    if (g) { if (!been.has(g.id)) { been.add(g.id); store.set('been', [...been]) } say(g.arrive, 8) } else { retarget(); say(been.size === GATES.length ? 'Back in the present day' : `Back in the present day. There is another door to the past ${been.has('1520') ? 'on Slottsbacken, by the palace' : 'on Stortorget'}.`, 7) }
  }
  const setHourText = () => { if (world.era === 'now') showTime() }
  const shift = new Shift(world.post, (e, back) => enterEra(e, back), arrived, () => new THREE.Vector3(player.x, player.h + 0.9, -player.y))
  const cross = (sure = false) => {
    if (mode !== 'walk' || returning) return; const to: Era | null = world.era !== 'now' ? 'now' : gate?.id ?? null; if (!to) return
    if (still) { if (!onDark) cut(() => { enterEra(to, false); arrived(to, false) }); return }
    if (shift.now) { shift.start(world.era, to); return }
    Object.assign(place, { x: player.x, y: player.y }); world.busy = true; player.enabled = false; document.body.dataset.crossing = ''; hint.classList.remove('on'); hintT = 0; shift.start(world.era, to, sure); sound.rush(HOLD)
  }
  { let tapped = false; shiftBtn.onpointerdown = e => { e.preventDefault(); tapped = true; shiftBtn.setPointerCapture(e.pointerId); cross() }; shiftBtn.onpointerup = shiftBtn.onpointercancel = () => shift.release(); shiftBtn.oncontextmenu = e => e.preventDefault(); shiftBtn.onclick = e => { if (e.detail === 0 && !tapped) cross(true); tapped = false } }
  addEventListener('keyup', e => { if (e.code === 'KeyT') shift.release() }); addEventListener('blur', () => shift.release())
  // the year, one figure at a time
  for (let i = 0; i < 4; i++) yearBox.append(document.createElement('span')); let yearWas = 0
  const showYear = () => { const s = shift.now; if (!s) return; const k = clamp((s.p - 0.04) / 0.88), e = k * k * (3 - 2 * k), y = Math.round(lerp(yearOf(s.from), yearOf(s.to), e)); yearBox.classList.add('on'); shiftBtn.style.setProperty('--p', String(clamp(s.p / 0.5))); if (y !== yearWas) { yearWas = y; [...String(y)].forEach((d, i) => { const q = yearBox.children[i]; if (q.textContent !== d) q.textContent = d }) } }

  // ---- conversations
  const talk = $<HTMLButtonElement>('talk'), marker = new THREE.Vector3()
  let candidate: Person | null = null, speaker: Person | null = null, relock = false
  const inSight = (a: number[], b: number[]) => guide.clear(a, b)
  const updateTalk = () => {
    candidate = mode === 'walk' && !returning && !shift.now && !onDark && player.enabled && crowd.amount && !controls.open
      ? findSpeaker(crowd.people, player, cam, inSight, world.past ? undefined : world.plan?.stalls, world.past?.act ?? 0, candidate) : null
    if (talk.hidden !== !candidate) talk.hidden = !candidate
    if (!candidate) return
    crowd.notice(candidate)
    const b = candidate.body
    marker.set(b.x, faceHeight(b) + 0.25 * b.scale, -b.y).project(cam)
    const x = clamp((marker.x + 1) * innerWidth / 2, 55, innerWidth - 55)
    const y = clamp((1 - marker.y) * innerHeight / 2 - 12, 57, innerHeight - 60)
    talk.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }
  const faceSpeaker = (p: Person) => {
    const b = p.body, dx = player.x - b.x, dy = player.y - b.y, d = Math.hypot(dx, dy)
    const portrait = innerWidth <= innerHeight, z = faceHeight(b)
    // Keep the lens on the line between you. Back up for a close encounter only if there's room.
    let reach = clamp(d, 1.25, 1.75)
    if (reach > d && !player.free(b.x + dx * reach / d, b.y + dy * reach / d)) reach = d
    const x = b.x + dx * reach / d, y = b.y + dy * reach / d
    const high = z + clamp(player.h + 1.65 - z, -0.15, 0.25)
    const fov = Math.min(82, Math.atan(0.65 / reach) * 360 / Math.PI)
    if (flyTo(frame({ cam: [x, y, high], at: [b.x, b.y, z - (portrait ? 0.08 : 0.18)], fov }, portrait))) glideT = 0.68
  }
  const panel = new ConversationPanel(SITES, (line, replay) => {
    if (!speaker) return
    if (replay && sound.muted) setMuted(false)
    panel.voiceAction(sound.muted ? 'muted' : 'ready')
    const { voice, rate } = voiceFor(speaker)
    const level = sound.muted ? undefined : sound.speech?.play(line.clips, voice, rate, () => panel.voiceAction('error'))
    crowd.speak(line.text, level)
  }, destination => {
    if (!speaker) return
    sound.speech?.stop()
    speaker = null
    crowd.endTalk()
    if (world.past) world.past.hold = false
    panel.element.hidden = true
    setMode('walk')
    if (destination) {
      suggested = destination
      retarget()
      say('Follow the compass to ' + destination.name + '.', 6)
    }
    resumeWalk(true, relock)
  })
  const startTalk = () => {
    updateTalk()
    if (!candidate) return
    speaker = candidate
    setMode('talk')
    relock = player.locked
    player.enabled = false
    player.stop()
    player.unlock()
    if (world.past) world.past.hold = true
    crowd.startTalk(speaker)
    faceSpeaker(speaker)
    panel.open(conversation(speaker, world.era, world.past?.act ?? 0, XMAS, world.atmos.hour, !!speaker.met))
    hint.classList.remove('on'); hintT = 0
  }
  talk.onclick = startTalk

  // ---- hints
  const hint = $('hint'); let hintT = 0, hintDistance = 0
  const say = (t: string, s: number, metres = 9) => {
    hint.textContent = t
    hint.classList.add('on')
    hintT = s
    hintDistance = metres
  }
  let near: Site | null = null, tick = 0, street = ''; const look = $<HTMLButtonElement>('look')
  look.onclick = () => near && !shift.now && openStory(near); player.onStep = run => { sound.step(run); if (world.era === 'now') world.prints?.step(player.x, player.y, player.heading, Math.floor(player.phase * 2) % 2 === 0) }; crowd.onStep = (d, pan, b, left) => { if (d < 11) sound.passer(d, pan); if (world.era === 'now') world.prints?.step(b.x, b.y, b.yaw, left, b.scale) }; pigeons.onFlight = (d, pan) => sound.wings(d, pan)
  canvas.addEventListener('click', () => { if (mode === 'walk' && !touch && !player.locked) void player.lock() })
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const field = (e.target as HTMLElement).closest?.('input,select')
    if (shift.now && e.code !== 'KeyT') return
    if (mode === 'talk') panel.key(e)
    else if (mode === 'walk') {
      if (controls.key(e, world.era === 'now', () => player.unlock())) return
      if (e.code === 'KeyF' && !e.repeat) startTalk()
      else if (e.code === 'KeyT') { if (!e.repeat) cross() } else if (e.code === 'KeyE' && near) { e.preventDefault(); openStory(near) } else if (e.code === 'KeyM' && !e.repeat && world.era === 'now') openMap(); else if (e.code === 'KeyV' && !e.repeat) swap() }
    else if (mode === 'map') { if (e.code === 'Escape' || (e.code === 'KeyM' && !e.repeat)) closeMap() }
    else if (mode === 'story' && !field) { if (e.code === 'Escape') closeStory(); else if (e.code === 'ArrowRight' || (e.code === 'KeyE' && !e.repeat)) step(1); else if (e.code === 'ArrowLeft') step(-1) }
    // keep the focus inside an open panel
    if (e.code === 'Tab' && (mode === 'talk' || mode === 'story' || mode === 'map')) { const f = [...(mode === 'talk' ? panel.element : mode === 'story' ? story : map).querySelectorAll<HTMLButtonElement>('button:not(:disabled):not([tabindex="-1"])')], i = f.indexOf(document.activeElement as HTMLButtonElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus() } }
  })

  // ---- floating names, only for places you can actually see
  const v = new THREE.Vector3(), named: { label: [number, number, number]; era: Era; hide: () => boolean }[] = [...SITES.map(s => ({ label: s.label, era: 'now' as Era, hide: () => s === near })), ...GATES.map(g => ({ label: g.label, era: 'now' as Era, hide: () => g === gate })), ...GATES.map(g => ({ label: g.story.label, era: g.id as Era, hide: () => near === g.story }))], markOn = named.map(() => false)
  const moveMarks = (test: boolean) => named.forEach((s, i) => {
    const e = $('marks').children[i] as HTMLElement, L = s.label
    if (test) {
      const d = Math.hypot(L[0] - player.x, L[1] - player.y)
      const inset = Math.min(0.5, 1.6 / d)
      markOn[i] = s.era === world.era && !shift.now && d < 62 && !s.hide() && guide.clear(
        [cam.position.x, -cam.position.z, cam.position.y],
        [lerp(L[0], player.x, inset), lerp(L[1], player.y, inset), L[2]]
      )
    }
    v.set(L[0], L[2], -L[1]).project(cam)
    const on = markOn[i] && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1
    e.classList.toggle('on', on)
    if (on) {
      e.style.setProperty('--x', (v.x * 0.5 + 0.5) * innerWidth + 'px')
      e.style.setProperty('--y', (-v.y * 0.5 + 0.5) * innerHeight + 'px')
    }
  })

  const enter = () => {
    sound.start(); sound.setMuted(sound.muted); setMode('walk'); const returningVisitor = store.get('started', false); store.set('started', true)
    player.place(17, -7, -72 * Math.PI / 180, player.view === 'third' ? 0.02 : 0.10); player.update(0); const t = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: baseFov() }; cam.position.copy(shown.p); cam.quaternion.copy(shown.q); cam.fov = shown.fov; returning = true; if (!flyTo(t)) returning = false; else glideT = 4.2
    player.enabled = true; retarget(); marks(); canvas.focus({ preventScroll: true }); if (!touch) void player.lock()
    controls.update(0, false, returning)
    if (!returningVisitor) say(touch ? 'Drag the stick to walk · Pull past the ring to run · Swipe to look' : 'WASD to walk · Mouse to look · Esc for cursor', 8, 2)
  }
  startBtn.onclick = enter

  let T = 0
  const loop = (now: number) => {
    requestAnimationFrame(loop)
    const ms = world.pacer.step(now)
    if (!ms || dbg.hold || mode === 'map' || document.hidden) return
    world.calm = player.calm || mode !== 'walk'
    world.adapt(ms)
    advance(Math.min(0.1, Math.max(0.001, ms / 1000)))
  }
  const advance = (dt: number, draw = true) => {
    T += dt
    if (mode === 'loading' || mode === 'title') { const a = still ? 0 : Math.sin(T * 0.06) * 0.5; cam.position.set(19 - a * 3, 20.6 + a * 1.4, -3.5 + a * 5); cam.lookAt(-20 + a * 2, 21.6, (innerWidth > innerHeight ? 23 : 9) - a * 2); cam.fov = innerWidth < innerHeight ? 78 : 56; cam.updateProjectionMatrix() }
    else {
      const free = mode === 'walk' && !returning
      if (free && shift.now) { if (cam.fov !== baseFov()) { cam.fov = baseFov(); cam.updateProjectionMatrix() } }
      else if (free) { player.update(Math.min(dt, 0.05)); if (cam.fov !== baseFov()) { cam.fov = baseFov(); cam.updateProjectionMatrix() } }
      else if (!(onDark && fadeTo === 1)) {
        glide = Math.min(1, glide + dt / glideT); const e = glide * glide * glide * (glide * (glide * 6 - 15) + 10); cam.position.lerpVectors(from.p, pose.p, e); cam.quaternion.slerpQuaternions(from.q, pose.q, e); cam.fov = lerp(from.fov, pose.fov, e); cam.updateProjectionMatrix()
        if (glide >= 1) { if (returning) { returning = false; player.enabled = mode === 'walk' } else if (!still && mode !== 'talk') { drift += dt; const k = (1 - Math.exp(-drift * 0.4)) * 0.22; cam.translateX(Math.sin(drift * 0.16) * k); cam.translateY(Math.sin(drift * 0.11) * k * 0.4) } }
      }
    }
    shown.p.copy(cam.position); shown.q.copy(cam.quaternion); shown.fov = cam.fov
    if (fade !== fadeTo || onDark) { fade += clamp(fadeTo - fade, -dt * 2.6, dt * 4.2); if (fade >= 0.999 && onDark) { const f = onDark; onDark = null; f(); fadeTo = 0 } world.post.fade = fade }
    const wide = innerWidth > 760 && innerWidth > innerHeight; focusK += (((mode === 'story' || mode === 'talk') && wide ? 1 : 0) - focusK) * (1 - Math.exp(-dt * 3)); world.post.focus = focusK
    // Keep the hold button under the pointer until the crossing finishes or is cancelled.
    if (mode === 'walk' && !shift.now && (tick -= dt) <= 0) {
      tick = 0.2; const s = guide.street(player.x, player.y); if (s && s !== street) { street = s; const e = $('street'); e.classList.remove('turn'); void e.offsetWidth; e.classList.add('turn'); setTimeout(() => { e.textContent = s }, 190) }
      const b = world.era === 'now' ? guide.building(player.x, player.y) : ''; $('beside').textContent = b ? 'By ' + b : ''; const G0 = gateOf(world.era)
      near = (G0 ? [G0.story] : SITES).filter(q => Math.hypot(q.pos[0] - player.x, q.pos[1] - player.y) < q.r).sort((a, c) => Math.hypot(a.pos[0] - player.x, a.pos[1] - player.y) - Math.hypot(c.pos[0] - player.x, c.pos[1] - player.y))[0] ?? null
      gate = world.era === 'now' ? GATES.find(g => Math.hypot(g.pos[0] - player.x, g.pos[1] - player.y) < g.r) ?? null : null
      shiftBtn.hidden = !gate && world.era === 'now'
      shiftBtn.lastElementChild!.textContent = gate ? 'for ' + gate.year : 'to return'
      shiftBtn.setAttribute('aria-label', gate ? 'Hold to ' + gate.offer.toLowerCase() : 'Hold to return to today')
      look.hidden = !near
      if (near) {
        const label = world.era === 'now' ? (seen.has(near.id) ? 'Revisit ' : 'Explore ') + near.name : 'Read the story'
        look.querySelector('span')!.textContent = label
        look.title = label
      }
      const r = guide.route(player.x, player.y)
      const here = near === destination
      $('next').classList.toggle('here', here)
      const distance = !r || here ? '' : Math.max(5, Math.round(r.m / 5) * 5) + ' m · '
      $('nextInfo').textContent = distance + seen.size + ' of ' + SITES.length + ' visited'
      $('next').setAttribute('aria-label', 'Map, ' + destination.name + ', ' + $('nextInfo').textContent)
      bearing = r ? r.bearing : 0
      moveMarks(true)
    }
    if (mode === 'walk') {
      controls.update(dt, player.speed > 0.3, returning)
      $('needle').style.transform = `rotate(${bearing - player.yaw}rad)`
      moveMarks(false)
      if (!returning && hintT > 0) {
        hintT -= dt
        hintDistance -= player.speed * dt
        if (hintT <= 0 || hintDistance <= 0) { hintT = 0; hint.classList.remove('on') }
      }
    }
    // left to itself, the fire starts after a while
    if (world.era === '1697' && mode === 'walk' && !shift.now && world.past!.act === 0 && (calmFor += dt) > 55) { world.act(1); say('It is two in the afternoon. Smoke is rising above the Hall of State.', 9) }
    if (world.past) crowd.act = world.past.act; showYear()
    if (tick === 0.2 && world.past && !shift.now) { const g = gateOf(world.era)!; $('thenDate').textContent = world.past.act && g.later || g.date }
    sound.update(dt, { era: world.era, act: world.past?.act ?? 0, fire: world.fire, shore: city.shoreAt(player.x, player.y), ground: city.ground(player.x, player.y), sky: city.skyAt(player.x, player.y), sun: world.atmos.sun.y, high: mode === 'title' ? 0.6 : 0, chatter: mode === 'title' ? 0 : crowd.chatter, hour: world.atmos.hour, ...singing() })
    crowd.update(dt, T, world.atmos.hour, { x: player.x, y: player.y, h: player.h, yaw: player.yaw, heading: player.heading, pitch: player.pitch, speed: mode === 'walk' ? player.speed : 0, phase: player.phase, lean: player.lean, turning: player.turning, first: mode === 'talk' || mode === 'walk' && player.inside }, cam, mode === 'story' && site ? site.beats[beat].at : null, world.lean, world.sunny, pigeons.flock)
    updateTalk()
    pigeons.update(dt, mode === 'walk' ? player : { x: player.x, y: player.y, yaw: player.yaw, speed: 0 }, crowd.people, world.atmos.hour, cam.position)
    shift.before(dt)
    if (draw) world.frame(dt, T, mode === 'story' && site ? v.set(lerp(site.beats[beat].at[0], cam.position.x, 0.35), site.beats[beat].at[2] * 0.6, lerp(-site.beats[beat].at[1], cam.position.z, 0.35)) : mode === 'walk' ? v.set(player.x, player.h + 1, -player.y) : cam.position)
    if (draw) shift.after()
  }
  let bearing = 0, focusK = 0
  /** How loud the choir is where you stand, and from which side it comes. */
  const singing = () => { const c = world.plan?.choir; if (!c || !crowd.amount || world.era !== 'now') return { choir: 0, pan: 0 }; const dx = c.x - player.x, dy = c.y - player.y, d = Math.hypot(dx, dy); return { choir: mode === 'title' ? 0.5 : (d < 90 ? 1 / (1 + (d / 9) ** 1.7) : 0) * (guide.clear([player.x, player.y, player.h + 1.7], [c.x, c.y, player.h + 2]) ? 1 : 0.45), pan: Math.sin(Math.atan2(dx, dy) - player.yaw) * clamp(d / 6) } }
  const dbg = { shift, cross, enterEra, arrived, GATES, advance, world, player, crowd, pigeons, say, city, guide, sound, SITES, THREE, setHour, openStory, closeStory, showBeat, frame, seen, hold: false, get mode() { return mode } }
  if (import.meta.env.DEV) Object.assign(window, { sim: dbg })
  marks(); addEventListener('resize', () => { world.resize(); if (mode === 'map') { town.draw(player.x, player.y, player.yaw); town.place([...SITES, ...GATES]) } if (mode === 'story' && site) flyTo(frame(site.beats[beat])); if (speaker) faceSpeaker(speaker) })
  // the first picture is drawn before the button works, because the opening flight starts from what it shows
  setMode('title'); advance(1 / 60); world.warm(); startText.textContent = 'Start walking'; startBtn.disabled = false; requestAnimationFrame(loop); startBtn.focus({ preventScroll: true })
}
boot().catch(e => { console.error(e); fail('Something went wrong while building the town. Reload to try again.') })

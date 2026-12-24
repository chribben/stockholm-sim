import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { PerspectiveCamera } from 'three'
import { createServer } from 'vite'

// Use the game's TS loader without opening a listening port or requiring a GPU.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } })
after(() => vite.close())
const load = path => vite.ssrLoadModule('/src/' + path + '.ts')
const { conversation, voiceFor } = await load('content/conversations')
const { SwedishSpeech, PhoneSpeech } = await load('audio/speech')
const { default: levels } = await vite.ssrLoadModule('/src/audio/voice-levels.json')
const { SITES } = await load('content/sites')
const { findSpeaker } = await load('people/interaction')
const { Crowd } = await load('people/crowd')
const { pose } = await load('people/pose')
const { B } = await load('people/body')
const { CASTS } = await load('time/cast')
const { planChristmas, GOODS } = await load('world/christmas-plan')

const eye = { x: 0, y: 0, h: 0, yaw: 0, pitch: 0, heading: 0, lean: 0, turning: 0, speed: 0, phase: 0, first: true }
const cam = new PerspectiveCamera(62, 1.6, 0.08, 5000)
cam.position.y = 1.65
cam.updateMatrixWorld()
const clear = () => true
function makeCrowd() {
  const city = {
    d: { streets: [{ name: 'Stortorget', l: [[[-40, 0], [0, 40], [40, 0], [0, -40], [-40, 0]]] }], stairs: [] },
    ground: () => 0, shoreAt: () => 10, cell: () => 0, terrain: [0], roof: [0], n: 0,
  }
  const renderer = { dress() {}, begin() {}, add() {} }
  return new Crowd(city, renderer, (x, y) => [x, y], clear, [{ x: 1, y: 1, yaw: Math.PI, table: -1 }], [], planChristmas(city))
}
const step = (crowd, t) => crowd.update(1 / 30, t, 14, eye, cam, null, false, false)

test('speaker selection respects distance, facing, visibility, market walls and current act', () => {
  const person = (x, y) => ({ row: 1, on: true, fade: 1, veil: 1, body: { x, y, scale: 1, h: 0, sit: 0 } })
  const select = (...people) => findSpeaker(people, eye, cam, clear, [], 0, null)
  const target = person(0, 3)
  assert.equal(select(person(1, 1), target), target)
  assert.equal(select(person(0, -1), person(0, 5), { ...target, row: 0 }, { ...target, acts: 2 }, { ...target, fade: 0 }, { ...target, on: false }), null)
  assert.equal(findSpeaker([target], eye, cam, () => false, [], 0, null), null)
  assert.equal(findSpeaker([target], eye, cam, clear, [{ x: 0, y: 1.5 }], 0, null), null)
  assert.equal(findSpeaker([target], eye, cam, clear, undefined, 1, null), target)
  assert.equal(select({ ...target, front: [0, 1] }), null)
  const seller = { ...target, front: [0, -1] }
  assert.equal(findSpeaker([seller], eye, cam, clear, [{ x: 0.1, y: 3 }], 0, null), seller)
})

test('walking companions wait together, then continue along the street', () => {
  const crowd = makeCrowd()
  step(crowd, 0)
  const companion = crowd.people.find(p => p.on && p.lead?.edge)
  const pair = [companion, companion.lead]
  const positions = () => pair.map(p => [p.body.x, p.body.y])
  const before = positions()
  crowd.startTalk(companion)
  crowd.speak('Good morning!')
  for (let i = 1; i < 30; i++) step(crowd, i / 30)
  assert.deepEqual(positions(), before)
  assert.ok(companion.says)
  crowd.endTalk()
  step(crowd, 1)
  assert.ok(!companion.says)
  assert.notDeepEqual(positions(), before)
})

test('the speaker follows the audio through pauses and falls back when a clip fails', () => {
  const crowd = makeCrowd()
  step(crowd, 0)
  const p = crowd.people.find(p => p.on && p.edge)
  crowd.startTalk(p)
  let level = 0
  crowd.speak('Hej!', () => level)
  for (let i = 0; i < 60; i++) step(crowd, i / 30)
  assert.ok(p.body.mouth < 0.01)
  level = 0.85
  for (let i = 60; i < 70; i++) step(crowd, i / 30)
  assert.ok(p.body.mouth > 0.8 && p.says)
  level = 0
  for (let i = 70; i < 90; i++) step(crowd, i / 30)
  assert.ok(p.body.mouth < 0.01 && !p.says)
  crowd.speak('Hej igen!', () => level)
  for (let i = 90; i < 110; i++) step(crowd, i / 30)
  level = undefined
  step(crowd, 110 / 30)
  assert.ok(p.says)
})

test('Swedish clips cover both seasons, greetings, riddles and historical scenes', () => {
  const crowd = makeCrowd()
  const available = new Set(readdirSync('public/voices/sv', { recursive: true }).map(name => name.replaceAll('\\', '/')))
  for (const path of available) if (path.endsWith('.mp3')) {
    const envelope = levels[path.slice(0, -4)]
    assert.ok(envelope && /[1-9]/.test(envelope), 'Missing mobile mouth animation for ' + path)
  }
  const check = (p, era, act, winter, hour, met) => {
    const { opening } = conversation(p, era, act, winter, hour, met)
    const { voice } = voiceFor(p)
    const visit = line => {
      assert.ok(line.clips.length)
      for (const id of line.clips) {
        const path = voice + '/' + id + '.mp3'
        assert.ok(available.has(path), path + ' missing for ' + line.text)
      }
      for (const reply of line.replies ?? []) visit(reply.line)
    }
    visit(opening)
  }
  for (const p of crowd.people.slice(1)) {
    for (const met of [true, false]) for (const winter of [true, false]) {
      for (const hour of [6, 14, 22]) check(p, 'now', 0, winter, hour, met)
    }
  }
  for (const era of ['1520', '1697']) {
    crowd.addTime(era, CASTS[era](), { x: 0, y: 0, r: 100 })
    crowd.enter(era)
    for (const p of crowd.people.slice(1)) for (const act of era === '1520' ? [0, 1] : [0, 1, 2]) {
      if (p.acts === undefined || p.acts & (1 << act)) check(p, era, act, false, 14, false)
    }
  }
})

test('late downloads cannot restart speech after answering or leaving', async t => {
  const started = [], stopped = [], gains = []
  let finish
  const delayed = new Promise(resolve => { finish = resolve })
  const response = { ok: true, arrayBuffer: async () => ({ duration: 2 }) }
  t.mock.method(globalThis, 'fetch', async url => url.endsWith('/slow.mp3') ? delayed : response)
  const ctx = {
    currentTime: 5, resume: async () => {}, decodeAudioData: async b => b,
    createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }),
    createAnalyser: () => ({ connect() {}, getFloatTimeDomainData(a) { a.fill(0.1) } }),
    createBufferSource: () => ({
      playbackRate: {}, connect() {}, disconnect() {},
      start(time) { started.push(time) }, stop() { stopped.push(this) },
    }),
  }
  const speech = new SwedishSpeech(ctx, {}, { gain: { setTargetAtTime: value => gains.push(value) } })
  const old = speech.play(['slow'], 'f', 1)
  const fresh = speech.play(['yes', 'rune-clue'], 'f', 1)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(started, [5, 7])
  assert.ok(fresh() > 0 && old() === 0)
  speech.stop()
  finish(response)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(started, [5, 7])
  assert.equal(stopped.length, 2)
  assert.equal(fresh(), 0)
  assert.equal(gains.at(-1), 1)
})

test('phone dialogue starts on the tap, follows the clip clock and discards interrupted playback', async t => {
  const players = [], gains = [], retries = []
  const original = globalThis.Audio
  globalThis.Audio = class {
    currentTime = 0
    play() {
      players.push(this)
      return new Promise((resolve, reject) => { this.reject = reject })
    }
    pause() { this.paused = true }
    removeAttribute() {}
    load() {}
  }
  t.after(() => { if (original) globalThis.Audio = original; else delete globalThis.Audio })
  const speech = new PhoneSpeech(
    { context: { currentTime: 0, state: 'suspended' }, gain: { setTargetAtTime: value => gains.push(value) } },
    { stop() {}, play(clips) { retries.push(clips); return () => 0.6 } },
  )
  t.after(() => speech.stop())
  const first = speech.play(['again', 'market'], 'm', 1.03)
  const audio = players[0]
  assert.ok(audio.src.endsWith('/m/again.mp3'))
  assert.equal(first(), 0)
  audio.onplaying()
  audio.currentTime = levels['m/again'].search(/[1-9]/) / 20 + 0.01
  assert.ok(first() > 0)
  assert.ok(gains.at(-1) < 1)
  audio.onended()
  assert.equal(players[1], audio)
  assert.ok(audio.src.endsWith('/m/market.mp3'))
  assert.equal(first(), 0)
  const second = speech.play(['again'], 'f', 1)
  assert.ok(audio.paused)
  audio.reject(new Error('Superseded'))
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(retries, [])
  players[2].reject(new Error('Media unavailable'))
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(retries, [['again']])
  assert.equal(second(), 0.6)
  assert.equal(gains.at(-1), 1)
  let interrupted = false
  speech.play(['again'], 'm', 1, () => { interrupted = true })
  players.at(-1).onpause()
  assert.ok(interrupted)
  assert.equal(retries.length, 1)
})

test('a seated speaker looks at the player without rotating the seat', () => {
  const crowd = makeCrowd()
  step(crowd, 0)
  const p = crowd.people.find(p => p.sitOn) ?? crowd.people.find(p => p.on && p.ring)
  Object.assign(p.body, { x: 1, y: 1, yaw: Math.PI, sit: 1 })
  crowd.startTalk(p)
  for (let i = 1; i <= 30; i++) step(crowd, i / 30)
  const bones = new Float32Array(12 * B.count)
  pose(bones, 0, p.body, 1, null)
  assert.equal(p.body.yaw, Math.PI)
  // Forward axis of the head, in world coordinates (east and south).
  assert.ok(bones[12 * B.head + 2] < -0.5 && bones[12 * B.head + 10] > 0.5)
})

test('all eight stall types, riddles and time-specific roles have reachable replies', () => {
  const crowd = makeCrowd(), sites = new Set(SITES.map(s => s.id)), routes = new Set()
  const check = (line, era) => {
    assert.ok(line.text && !line.text.includes('undefined'))
    if (line.destination) {
      assert.equal(era, 'now')
      assert.ok(sites.has(line.destination))
      routes.add(line.destination)
    }
    for (const reply of line.replies ?? []) { assert.ok(reply.label); check(reply.line, era) }
  }
  function roles(era, act) {
    const found = new Set()
    for (const p of crowd.people.slice(1)) {
      if (p.acts !== undefined && !(p.acts & (1 << act))) continue
      const { name, role, opening } = conversation(p, era, act, true, 14, false)
      assert.ok(name && role && opening.replies.length >= 2)
      check(opening, era)
      found.add(role)
    }
    return found
  }
  roles('now', 0)
  assert.equal(routes.size, 8)
  const sellers = crowd.people.filter(p => p.goods !== undefined)
  assert.equal(new Set(sellers.map(p => conversation(p, 'now', 0, true, 14, false).role)).size, GOODS.length)
  for (const era of ['1520', '1697']) {
    crowd.addTime(era, CASTS[era](), { x: 0, y: 0, r: 100 })
    crowd.enter(era)
    const before = roles(era, 0), after = roles(era, 1)
    if (era === '1520') {
      assert.ok(before.has('Market trader') && !after.has('Market trader'))
      assert.ok(after.has('King’s guard'))
    } else {
      assert.ok(!before.has('Saving the library') && after.has('Saving the library'))
      assert.ok(roles(era, 2).has('Bucket line'))
    }
  }
})

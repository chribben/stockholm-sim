import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } })
after(() => vite.close())
const { Crowd } = await vite.ssrLoadModule('/src/people/crowd.ts')
const { PigeonChase } = await vite.ssrLoadModule('/src/people/square.ts')
const { planChristmas } = await vite.ssrLoadModule('/src/world/christmas-plan.ts')
const { conversation } = await vite.ssrLoadModule('/src/content/conversations.ts')
const { CASTS } = await vite.ssrLoadModule('/src/time/cast.ts')

function square(streets = []) {
  const city = {
    d: { streets, stairs: [] }, roof: [0], terrain: [0], cell: () => 0,
    ground: () => 0, shoreAt: () => 10, lamp: new Uint8Array(1), n: 0,
  }
  const renderer = { dress() {}, begin() {}, add() {} }
  const crowd = new Crowd(city, renderer, (x, y) => [x, y], () => true, [], [], planChristmas(city))
  const camera = new PerspectiveCamera(60, 1.5, 0.1, 200)
  const eye = { x: 17, y: -7, h: 0, yaw: 0, heading: 0, pitch: 0, speed: 0, phase: 0, lean: 0, turning: 0, first: true }
  let t = 0
  const advance = (seconds, hour = 14, birds = []) => {
    for (let i = 0; i < Math.round(seconds * 20); i++)
      crowd.update(0.05, t += 0.05, hour, eye, camera, null, false, false, birds)
  }
  return { crowd, eye, advance }
}

test('companions take turns chatting while solo joggers change pace with the clock', () => {
  const { crowd, advance } = square([
    { name: 'Stortorget', l: [[[-60, -60], [60, -60], [60, 60], [-60, 60], [-60, -60]]] },
  ])
  advance(2, 12)
  const pairs = crowd.people.filter(p => p.on && p.lead?.edge)
  const speakers = new Set()
  assert.ok(pairs.length)
  for (let i = 0; i < 50; i++) {
    advance(0.1)
    for (const p of pairs) {
      assert.ok(!(p.says && p.lead.says))
      for (const q of [p, p.lead]) if (q.says) {
        assert.equal(q.body.gesture, 'chat')
        speakers.add(q)
      }
    }
  }
  assert.ok(pairs.some(p => speakers.has(p) && speakers.has(p.lead)))
  const jogging = () => crowd.people.some(p => p.on && p.edge && !p.companion && p.body.speed > 2.7)
  assert.ok(!jogging())
  advance(2, 18)
  assert.ok(jogging())
  advance(2, 12)
  assert.ok(!jogging())
})

test('the guide points, the group photographs the sight and waits through a conversation', () => {
  const { crowd, advance } = square()
  advance(6.5)
  const group = crowd.people.filter(p => p.ring?.tour)
  const guide = group[0]
  assert.equal(guide.body.gesture, 'point')
  assert.equal(conversation(guide, 'now', 0, true, 14, false).role, 'Walking guide')
  assert.ok(group.some(p => p.body.gesture === 'photo' && p.look.wear.includes('phone')))
  advance(9)
  const locations = () => group.map(p => [p.body.x, p.body.y])
  const before = locations()
  assert.ok(guide.body.speed > 0.5)
  crowd.startTalk(group[1])
  advance(3)
  assert.deepEqual(locations(), before)
  crowd.endTalk()
  advance(1)
  assert.notDeepEqual(locations(), before)
  advance(14)
  assert.ok(guide.body.y > 4)
})

test('children ignore unreachable pigeons, follow a takeoff and return to the adult', () => {
  const { crowd, advance } = square()
  advance(0.1)
  const [adult, child] = crowd.people.filter(p => p.outing && !p.ring)
  const { x, y } = child.body
  const family = new PigeonChase(adult, child, (u, v) => [Math.min(x + 2, u), v])
  const bird = { x: x + 4, y, z: 0, fly: 0, alarm: -1 }
  const tick = (seconds, speaker = null) => {
    for (let i = 0; i < seconds * 20; i++) family.update(0.05, 14, speaker, [bird], { x, y })
  }
  tick(6)
  assert.equal(child.outing.x, x)
  bird.x = x
  bird.y += 4
  tick(2)
  assert.equal(child.outing.y, bird.y)
  tick(3, adult)
  assert.ok(child.outing.paused && child.outing.pace < 1)
  tick(2)
  assert.ok(child.outing.pace > 3)
  child.body.y += 3
  Object.assign(bird, { fly: 1, z: 3 })
  tick(1)
  assert.equal(child.body.gesture, 'point')
  tick(1.5)
  assert.equal(child.outing.y, y)
  assert.equal(adult.body.gesture, 'wave')
})

test('market and outing hours, crowd settings and time travel respect the current scene', () => {
  const { crowd, advance } = square()
  const present = () => ['tour', 'stall', 'family'].map(role => crowd.people.some(p =>
    p.on && (role === 'family' ? p.outing && !p.ring : p.ring?.[role])))
  advance(2, 6)
  assert.deepEqual(present(), [false, false, false])
  advance(2, 12)
  assert.deepEqual(present(), [true, true, true])
  advance(2, 18)
  assert.deepEqual(present(), [false, true, true])
  advance(2, 22)
  assert.deepEqual(present(), [false, false, false])
  crowd.amount = 0
  advance(2, 12)
  assert.deepEqual(present(), [false, false, false])
  crowd.amount = 1
  for (const era of ['1520', '1697']) {
    crowd.addTime(era, CASTS[era](), { x: 0, y: 0, r: 100 })
    crowd.enter(era)
    advance(0.2)
    assert.deepEqual(present(), [false, false, false])
    crowd.enter('now')
    advance(2)
    assert.deepEqual(present(), [true, true, true])
  }
})

test('a familiar face acknowledges a return once and lets Talk interrupt the wave', () => {
  const { crowd, eye, advance } = square()
  advance(1)
  const seller = crowd.people.find(p => p.goods !== undefined)
  const b = seller.body
  eye.x = b.x + seller.front[0] * 2
  eye.y = b.y + seller.front[1] * 2
  crowd.notice(seller)
  advance(0.3)
  assert.notEqual(b.gesture, 'wave')
  crowd.startTalk(seller)
  crowd.endTalk()
  assert.ok(seller.met)
  crowd.notice(seller)
  advance(0.3)
  assert.notEqual(b.gesture, 'wave')
  eye.x += 12
  advance(0.2)
  eye.x -= 12
  crowd.notice(seller)
  advance(0.35)
  assert.equal(b.gesture, 'wave')
  crowd.startTalk(seller)
  crowd.speak('Hej igen!')
  advance(0.2)
  assert.equal(b.gesture, 'talk')
  crowd.endTalk()
  advance(0.2)
  assert.notEqual(b.gesture, 'wave')
})

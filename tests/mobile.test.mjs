import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { BoxGeometry, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4, Sphere } from 'three'
import { createServer } from 'vite'

const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true } })
after(() => vite.close())
const { sampleStick } = await vite.ssrLoadModule('/src/player/stick.ts')
const { Pacer, Resolution, phoneLimit } = await vite.ssrLoadModule('/src/core/pace.ts')
const { distantGround, FacadeBatch } = await vite.ssrLoadModule('/src/world/detail.ts')

test('thumbstick ignores centre jitter and limits diagonal speed and thumb travel', () => {
  const idle = sampleStick(2, 1, 60, false)
  assert.equal(Math.hypot(idle.x, idle.y), 0)
  const walk = sampleStick(0, -20, 60, false)
  assert.ok(walk.y > 0 && walk.y < 1 && !walk.run)
  const run = sampleStick(-90, -120, 60, false)
  assert.ok(run.x < 0 && run.y > 0 && run.run)
  assert.equal(Math.hypot(run.x, run.y), 1)
  assert.equal(Math.hypot(run.dx, run.dy), 36)
  assert.equal(sampleStick(55, 0, 60, true).run, true)
  assert.equal(sampleStick(55, 0, 60, false).run, false)
  assert.equal(sampleStick(44, 0, 60, true).run, false)
})

test('automatic quality preserves detail at 30 Hz, adapts to overload and recovers at rest', () => {
  const p = new Pacer(true), resolution = new Resolution(p, true)
  const limit = phoneLimit(390, 844, 3)
  let ratio = 1.4
  const frames = (n, ms, calm = true) => {
    for (let i = 0; i < n; i++) ratio = resolution.sample(ms, ratio, limit, calm)
  }
  frames(120, 1000 / 60)
  frames(1, 3000)
  assert.equal(ratio, 1.4)
  frames(140, 1000 / 30)
  assert.equal(p.half, true)
  assert.equal(ratio, 1.25)
  frames(110, 100)
  assert.equal(ratio, 0.9)
  frames(450, 1000 / 30, false)
  assert.equal(ratio, 0.9)
  frames(400, 1000 / 30)
  assert.ok(ratio > 0.9 && ratio <= limit)
  assert.ok(phoneLimit(1024, 1024, 2) <= 1)
  assert.equal(phoneLimit(320, 568, 1), 1)
})

test('distant terrain covers each tile once and keeps every vertex along all four seams', () => {
  for (const size of [32, 64]) {
    const indices = distantGround(size).array, used = new Set(indices)
    assert.ok(indices.length < size * size * 3)
    const stride = size + 1
    for (let i = 0; i <= size; i++) {
      for (const v of [i, i * stride, i * stride + size, size * stride + i]) assert.ok(used.has(v))
    }
    let area = 0
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.subarray(i, i + 3)
      const x = k => k % stride, y = k => Math.floor(k / stride)
      const twice = (x(b) - x(a)) * (y(c) - y(a)) - (x(c) - x(a)) * (y(b) - y(a))
      assert.ok(twice > 0)
      area += twice / 2
    }
    assert.equal(area, size ** 2)
  }
})

test('turning restores offscreen instances with their original window attributes', () => {
  const geometry = new BoxGeometry(0.1, 0.1, 0.1)
  const positions = [4, -0.5, 6, 0, -2, 0.5]
  const mesh = new InstancedMesh(geometry, undefined, positions.length)
  const tint = new InstancedBufferAttribute(new Float32Array(positions.flatMap(x => [x, x + 1, x + 2])), 3)
  geometry.setAttribute('iTint', tint)
  positions.forEach((x, i) => mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0, 0)))
  const batch = new FacadeBatch(mesh), matrix = new Matrix4()
  for (const dx of [0, -1.5, 2, -5, 0, null]) {
    const view = dx === null ? null : new Frustum().setFromProjectionMatrix(new Matrix4().makeTranslation(dx, 0, 0))
    batch.update(view)
    const visible = []
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      const x = matrix.elements[12]
      assert.equal(tint.getZ(i), x + 2)
      visible.push(x)
    }
    const expected = positions.filter(x => !view || view.intersectsSphere(new Sphere().copy(geometry.boundingSphere).applyMatrix4(matrix.makeTranslation(x, 0, 0))))
    assert.deepEqual(visible.sort(), expected.sort())
  }
})

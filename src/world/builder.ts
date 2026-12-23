import * as THREE from 'three'

/** Collects vertices with arbitrary attributes and turns them into one mesh. */
export class Geo {
  pos: number[] = []; nor: number[] = []; idx: number[] = []; att: Record<string, { n: number; d: number[] }> = {}
  constructor(attrs: Record<string, number>) { for (const k in attrs) this.att[k] = { n: attrs[k], d: [] } }
  get count() { return this.pos.length / 3 }
  vert(p: ArrayLike<number>, n: ArrayLike<number>, a: Record<string, ArrayLike<number>>) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2])
    for (const k in this.att) { const v = a[k]; for (let i = 0; i < this.att[k].n; i++) this.att[k].d.push(v ? v[i] : 0) }
    return this.count - 1
  }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d) }
  /** Flat quad with its own normal; corners counter-clockwise seen from outside. */
  face(p: ArrayLike<number>[], attrs: Record<string, ArrayLike<number>>) {
    const [a, b, c] = p, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    let l = Math.hypot(nx, ny, nz)
    if (l < 1e-9 && p[3]) { const d = p[3], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; nx = vy * wz - vz * wy; ny = vz * wx - vx * wz; nz = vx * wy - vy * wx; l = Math.hypot(nx, ny, nz) }
    if (l < 1e-9) return
    const n = [nx / l, ny / l, nz / l], i = p.map(q => this.vert(q, n, attrs))
    for (let k = 1; k + 1 < i.length; k++) this.idx.push(i[0], i[k], i[k + 1])
  }
  build(): THREE.BufferGeometry | null {
    if (!this.idx.length) return null
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    for (const k in this.att) g.setAttribute(k, new THREE.Float32BufferAttribute(this.att[k].d, this.att[k].n))
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1))
    g.computeBoundingSphere(); return g
  }
}

/** Small modelling kit for parts that get instanced or merged: boxes, arches, lathes with a "part" index per vertex. */
export class Kit {
  g = new Geo({ part: 1 })
  /** `only` leaves out faces nobody sees: 'z' keeps the front, 'x' the two sides. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, part = 0, back = false, only = 'xyz') {
    const X = [x - w / 2, x + w / 2], Y = [y - h / 2, y + h / 2], Z = [z - d / 2, z + d / 2], a = { part: [part] }
    const p = (i: number, j: number, k: number) => [X[i], Y[j], Z[k]]
    this.g.face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], a); if (only.includes('x')) { this.g.face([p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1)], a); this.g.face([p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)], a) }
    if (only.includes('y')) { this.g.face([p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)], a); this.g.face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], a) }
    if (back) this.g.face([p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0)], a)
    return this
  }
  /** Any three.js geometry, transformed. */
  add(geo: THREE.BufferGeometry, part = 0, m?: THREE.Matrix4) {
    const q = geo.index ? geo.toNonIndexed() : geo.clone(); if (m) q.applyMatrix4(m)
    const p = q.getAttribute('position'), n = q.getAttribute('normal')
    for (let i = 0; i < p.count; i++) { this.g.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], { part: [part] }); this.g.idx.push(this.g.count - 1) }
    return this
  }
  /** Extruded outline (optionally with a hole), z from 0 to d. */
  shape(outer: THREE.Shape, d: number, part = 0, z = 0, y = 0) { return this.add(new THREE.ExtrudeGeometry(outer, { depth: d, bevelEnabled: false, curveSegments: 10 }), part, new THREE.Matrix4().makeTranslation(0, y, z)) }
  build() { return this.g.build()! }
}
export const archPath = (w: number, h: number, rise: number) => {
  const s = new THREE.Shape(); const r = (w * w / 4 + rise * rise) / (2 * rise), cy = h - r, a = Math.asin(Math.min(1, w / 2 / r))
  s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - rise); s.absarc(0, cy, r, Math.PI / 2 - a, Math.PI / 2 + a, false); s.lineTo(-w / 2, 0); return s
}
export const T3 = (x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz))

/** Instances grouped by area, so distant blocks can be skipped. */
export class Scatter {
  private cells = new Map<string, { m: number[]; a: Record<string, number[]>; x: number; z: number }>()
  constructor(readonly size: number, readonly attrs: Record<string, number>) {}
  add(m: THREE.Matrix4, attrs: Record<string, ArrayLike<number>> = {}) {
    const x = m.elements[12], z = m.elements[14], k = Math.floor(x / this.size) + ',' + Math.floor(z / this.size)
    let c = this.cells.get(k); if (!c) this.cells.set(k, c = { m: [], a: Object.fromEntries(Object.keys(this.attrs).map(q => [q, []])), x: (Math.floor(x / this.size) + 0.5) * this.size, z: (Math.floor(z / this.size) + 0.5) * this.size })
    c.m.push(...m.elements); for (const q in this.attrs) for (let i = 0; i < this.attrs[q]; i++) c.a[q].push(attrs[q]?.[i] ?? 0)
  }
  build(geo: THREE.BufferGeometry, mat: THREE.Material, opts: { cast?: boolean; range?: number } = {}): THREE.InstancedMesh[] {
    return [...this.cells.values()].map(c => {
      const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index)
      for (const q in this.attrs) g.setAttribute(q, new THREE.InstancedBufferAttribute(new Float32Array(c.a[q]), this.attrs[q]))
      const im = new THREE.InstancedMesh(g, mat, c.m.length / 16); im.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(c.m), 16)
      im.computeBoundingSphere(); im.castShadow = !!opts.cast; im.receiveShadow = true; im.matrixAutoUpdate = false
      if (opts.range) im.userData = { range: opts.range, cx: c.x, cz: c.z }
      return im
    })
  }
}

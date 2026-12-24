import * as THREE from 'three'

/** Reuse the terrain vertices and normals. Each large square is a fan with
 * extra triangles along tile boundaries, so adjacent levels always meet. */
export function distantGround(size: number) {
  const stride = size + 1, step = size / 8, indices: number[] = []
  for (let y = 0; y < size; y += step) for (let x = 0; x < size; x += step) {
    const a = y * stride + x, b = a + step, c = b + step * stride, d = c - step
    const center = (a + c) / 2
    const edge = (from: number, to: number, boundary: boolean) => {
      const count = boundary ? step : 1, increment = (to - from) / count
      for (let i = 0; i < count; i++) indices.push(center, from + i * increment, from + (i + 1) * increment)
    }
    edge(a, b, y === 0)
    edge(b, c, x + step === size)
    edge(c, d, y + step === size)
    edge(d, a, x === 0)
  }
  return new THREE.Uint16BufferAttribute(indices, 1)
}

/** The town batches hundreds of windows or doors into one draw. On a
 * narrow screen most of a visible batch may still be outside the camera.
 * Partition in place, keeping colours and glass coordinates with each frame. */
export class FacadeBatch {
  private attributes: THREE.InstancedBufferAttribute[]
  private matrix = new THREE.Matrix4()
  private sphere = new THREE.Sphere()

  constructor(private mesh: THREE.InstancedMesh) {
    this.attributes = [mesh.instanceMatrix]
    for (const attr of Object.values(mesh.geometry.attributes)) {
      if (attr instanceof THREE.InstancedBufferAttribute) this.attributes.push(attr)
    }
    if (!mesh.boundingSphere) mesh.computeBoundingSphere()
  }

  update(view: THREE.Frustum | null) {
    const mesh = this.mesh, total = mesh.instanceMatrix.count
    if (!view) { mesh.count = total; return }
    if (!mesh.visible || !view.intersectsSphere(mesh.boundingSphere!)) return
    let front = 0, back = total, changed = false
    while (front < back) {
      mesh.getMatrixAt(front, this.matrix)
      this.sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(this.matrix)
      if (view.intersectsSphere(this.sphere)) { front++; continue }
      // Scan from the tail for a visible replacement. Steady views need no swaps.
      do {
        if (--back === front) break
        mesh.getMatrixAt(back, this.matrix)
        this.sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(this.matrix)
      } while (!view.intersectsSphere(this.sphere))
      if (front === back) break
      for (const { array, itemSize } of this.attributes) {
        for (let i = 0; i < itemSize; i++) {
          const a = front * itemSize + i, b = back * itemSize + i
          const value = array[a]; array[a] = array[b]; array[b] = value
        }
      }
      changed = true
      front++
    }
    mesh.count = front
    if (changed) for (const attribute of this.attributes) attribute.needsUpdate = true
  }
}

/** All geometry here is baked in world coordinates. */
export class StreetDetail {
  private facades: FacadeBatch[] = []
  private view = new THREE.Frustum()
  private projection = new THREE.Matrix4()
  private levels: { geometry: THREE.BufferGeometry; center: THREE.Vector3; range: number; near: THREE.BufferAttribute; far: THREE.BufferAttribute }[] = []
  private ground = new Map<number, THREE.BufferAttribute>()
  private last = new THREE.Matrix4()
  private reduced = false

  facade(mesh: THREE.InstancedMesh) { this.facades.push(new FacadeBatch(mesh)) }
  tile(geometry: THREE.BufferGeometry, size: number) {
    if (!this.ground.has(size)) this.ground.set(size, distantGround(size))
    this.levels.push({ geometry, center: geometry.boundingSphere!.center, range: 120, near: geometry.index!, far: this.ground.get(size)! })
  }
  branches(mesh: THREE.InstancedMesh, far: THREE.BufferAttribute) {
    const { center, radius } = mesh.boundingSphere!
    this.levels.push({ geometry: mesh.geometry, center, range: 120 + radius, near: mesh.geometry.index!, far })
  }
  update(camera: THREE.Camera, reduced: boolean) {
    if (!reduced && !this.reduced) return
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (reduced === this.reduced && this.last.equals(this.projection)) return
    this.last.copy(this.projection)
    this.reduced = reduced
    this.view.setFromProjectionMatrix(this.projection)
    for (const batch of this.facades) batch.update(reduced ? this.view : null)
    for (const { center, range, geometry, near, far } of this.levels) {
      const distant = reduced && camera.position.distanceToSquared(center) > range * range
      geometry.setIndex(distant ? far : near)
    }
  }
}

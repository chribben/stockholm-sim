// Runs in the background while the town loads, several at a time, so the people cost no waiting time.
import { LEVELS, type Mesh, sculpt, type Wear } from './body'
import { bakeFace } from './head'

export type Job = { what: Wear } | { face: number }
export type Done = { what: Wear; meshes: Mesh[] } | { face: number; data: Uint8Array }
self.onmessage = (e: MessageEvent<Job>) => {
  const j = e.data
  if ('face' in j) { const data = bakeFace(j.face >> 1, j.face & 1); self.postMessage({ face: j.face, data } satisfies Done, { transfer: [data.buffer] }) }
  else { const meshes = LEVELS.map((_, i) => sculpt(j.what, i)); self.postMessage({ what: j.what, meshes } satisfies Done, { transfer: meshes.flatMap(m => [m.pos.buffer, m.nor.buffer, m.skin.buffer, m.wgt.buffer, m.idx.buffer]) }) }
}

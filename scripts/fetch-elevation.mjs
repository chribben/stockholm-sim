// Samples coarse ground elevation (EU-DEM 25 m, Copernicus) on a grid. Used for the districts around
// Gamla stan and as a sanity check for the hand-set street levels in build-city.mjs.
import { writeFile } from 'node:fs/promises'
const S = 59.3120, W = 18.0400, N = 59.3370, E = 18.1020, NX = 30, NY = 24
const pts = []
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++)
  pts.push([S + (N - S) * j / (NY - 1), W + (E - W) * i / (NX - 1)])
const ele = []
for (let k = 0; k < pts.length; k += 100) {
  for (let t = 0; ; t++) {
    const r = await fetch('https://api.opentopodata.org/v1/eudem25m', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ locations: pts.slice(k, k + 100).map(p => p.map(v => v.toFixed(6)).join(',')).join('|') }),
    }).catch(e => ({ ok: false, status: e.message }))
    if (r.ok) { ele.push(...(await r.json()).results.map(x => x.elevation ?? 0)); break }
    if (t > 3) throw new Error('elevation service: ' + r.status)
    await new Promise(s => setTimeout(s, 2500))
  }
  await new Promise(s => setTimeout(s, 1100))
}
await writeFile(new URL('../data/raw/elevation.json', import.meta.url), JSON.stringify({ S, W, N, E, NX, NY, ele: ele.map(v => +v.toFixed(1)) }))
console.log(ele.length, 'samples', Math.min(...ele), Math.max(...ele))

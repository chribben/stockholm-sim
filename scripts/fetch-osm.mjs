// Downloads the OpenStreetMap extracts the city is built from (ODbL, © OpenStreetMap contributors).
// Usage: node scripts/fetch-osm.mjs [core|backdrop]   (no argument = both)
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('../data/raw/', import.meta.url))
const CORE = '59.3203,18.0585,59.3302,18.0805'
const WIDE = '59.3120,18.0400,59.3370,18.1020'

const QUERIES = {
  core: `[out:json][timeout:60];(
    way["building"](${CORE});relation["building"](${CORE});
    way["building:part"](${CORE});relation["building:part"](${CORE});
    way["highway"](${CORE});way["area:highway"](${CORE});relation["highway"](${CORE});
    way["leisure"](${CORE});way["landuse"](${CORE});way["man_made"](${CORE});way["railway"](${CORE});
    way["barrier"](${CORE});
    node["natural"="tree"](${CORE});nwr["historic"](${CORE});nwr["tourism"](${CORE});
    node["amenity"](${CORE});node["shop"](${CORE});node["highway"="street_lamp"](${CORE});
    node["entrance"](${CORE});node["ele"](${CORE});
  );out geom;`,
  backdrop: `[out:json][timeout:60];(
    way["building"](${WIDE});relation["building"](${WIDE});
    way["natural"~"^(water|coastline)$"](${WIDE});relation["natural"="water"](${WIDE});
    way["place"~"^(island|islet)$"](${WIDE});relation["place"~"^(island|islet)$"](${WIDE});
    way["bridge"]["highway"](${WIDE});way["man_made"="bridge"](${WIDE});
    way["leisure"="park"](${WIDE});
  );out geom;`,
}
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

async function get(name) {
  for (let i = 0; i < 6; i++) {
    const host = HOSTS[i % HOSTS.length]
    try {
      const r = await fetch(host, {
        method: 'POST', body: new URLSearchParams({ data: QUERIES[name] }),
        headers: { 'User-Agent': 'osm-city-builder/1.0' }, signal: AbortSignal.timeout(75000),
      })
      if (r.ok) {
        const j = await r.json()
        if (j.elements?.length) {
          await writeFile(`${OUT}${name}.json`, JSON.stringify(j))
          console.log(name, j.elements.length, 'elements from', new URL(host).host)
          return
        }
      }
      console.log(name, 'attempt', i + 1, r.status)
    } catch (e) { console.log(name, 'attempt', i + 1, e.message) }
    await new Promise(s => setTimeout(s, 4000 * (i + 1)))
  }
  throw new Error(`could not fetch ${name}`)
}
await mkdir(OUT, { recursive: true })
await Promise.all((process.argv[2] ? [process.argv[2]] : Object.keys(QUERIES)).map(get))

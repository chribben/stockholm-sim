import type { Site } from '../content/sites'
import type { City } from '../core/data'

/** A small town plan, coloured with the houses’ own façade colours. */
export class TownMap {
  private base: HTMLCanvasElement; private x0 = -550; private x1 = 470; private y0 = -510; private y1 = 510; private S = 1; private ox = 0; private oy = 0
  constructor(private city: City, private canvas: HTMLCanvasElement, private pins: HTMLElement, colour: (id: string) => string) {
    const q = 3, W = (this.x1 - this.x0) * q, H = (this.y1 - this.y0) * q, b = this.base = document.createElement('canvas'); b.width = W; b.height = H; const x = b.getContext('2d')!
    const small = document.createElement('canvas'), w = this.x1 - this.x0, h = this.y1 - this.y0; small.width = w; small.height = h; const sx = small.getContext('2d')!, im = sx.createImageData(w, h)
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = city.cell(this.x0 + i, this.y1 - j), a = Math.max(0, Math.min(1, (city.shore[k] - 122) / 10)), g = city.grass[k] / 255; im.data.set([238 - g * 50, 240 - g * 18, 244 - g * 70, a * 255], (j * w + i) * 4) }
    sx.putImageData(im, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(small, 0, 0, W, H)
    x.lineWidth = 1.6; x.strokeStyle = '#ffffffd0'
    for (const o of city.d.buildings) { x.fillStyle = colour(o.id); x.beginPath(); for (const r of o.rings) { r.forEach((p, i) => { const X = (p[0] - this.x0) * q, Y = (this.y1 - p[1]) * q; if (i) x.lineTo(X, Y); else x.moveTo(X, Y) }); x.closePath() } x.fill('evenodd'); x.stroke() }
  }
  draw(px: number, py: number, yaw: number) {
    const r = this.canvas.parentElement!.getBoundingClientRect(), d = Math.min(2, devicePixelRatio), c = this.canvas; c.width = r.width * d; c.height = r.height * d; const x = c.getContext('2d')!; x.scale(d, d)
    const w = this.x1 - this.x0, h = this.y1 - this.y0; this.S = Math.min(r.width / 500, r.height / 640) * 0.98; this.ox = r.width / 2 - (20 - this.x0) * this.S; this.oy = r.height / 2 - (this.y1 - 25) * this.S
    x.imageSmoothingQuality = 'high'; x.drawImage(this.base, this.ox, this.oy, w * this.S, h * this.S)
    const [X, Y] = this.at(px, py); x.translate(X, Y); x.rotate(yaw); x.fillStyle = '#0b1220'; x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -15); x.lineTo(10, 11); x.lineTo(0, 6); x.lineTo(-10, 11); x.closePath(); x.stroke(); x.fill()
  }
  at(px: number, py: number): [number, number] { return [this.ox + (px - this.x0) * this.S, this.oy + (this.y1 - py) * this.S] }
  place(sites: Pick<Site, 'pos'>[]) { sites.forEach((s, i) => { const [X, Y] = this.at(s.pos[0], s.pos[1]), e = this.pins.children[i] as HTMLElement; e.style.left = X + 'px'; e.style.top = Y + 'px' }); void this.city }
}

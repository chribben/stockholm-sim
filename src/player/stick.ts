/** Screen displacement to walking input. The thumb stops at the rim, but the
 * finger can keep moving to run. Separate thresholds avoid toggling mid-stride. */
export function sampleStick(dx: number, dy: number, radius: number, running: boolean) {
  const distance = Math.hypot(dx, dy), travel = radius * 0.6
  const amount = Math.min(1, Math.max(0, (distance / travel - 0.14) / 0.86))
  const scale = distance ? amount / distance : 0
  const offset = Math.min(1, travel / (distance || 1))
  return {
    x: dx * scale, y: -dy * scale, run: distance > radius * (running ? 0.85 : 1),
    dx: dx * offset, dy: dy * offset,
  }
}

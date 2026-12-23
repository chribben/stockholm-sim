/** The town can be visited at Christmas or in late summer. The choice is made once, while the town is being built. */
const read = (): unknown => { try { return JSON.parse(localStorage.getItem('gamlastan.season') ?? 'null') } catch { return null } }
export const SEASON: 'christmas' | 'summer' = read() === 'summer' ? 'summer' : 'christmas'
export const XMAS = SEASON === 'christmas'

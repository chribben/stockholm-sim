/** Held in the hand: a phone or a tablet. Its chip is slower and has to stay cool, so it gets a lighter town. */
export const HAND = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

import type { FootSide } from '../types/insole';

/**
 * Which foot a paired board sits in, from its id.
 *
 * One convention, one place: the flashing script names the left board
 * `insole-01` and the right board `insole-02`, and the header's device switcher
 * labels the same ids. Repeating the mapping in the map, the switcher and the
 * context is how the three would drift apart.
 *
 * An id outside the convention returns null. That is not an error: an
 * administrator can pair a board under any id, and the honest answer is "this
 * board's side is unknown", not a guessed foot.
 */
const SIDE_BY_ID: Record<string, FootSide> = {
  'insole-01': 'left',
  'insole-02': 'right',
};

export const deviceSide = (id: string | null | undefined): FootSide | null => {
  if (!id) return null;
  return SIDE_BY_ID[id] ?? null;
};

/** The other foot. */
export const otherSide = (side: FootSide): FootSide =>
  side === 'left' ? 'right' : 'left';

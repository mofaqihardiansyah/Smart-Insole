import { describe, it, expect } from 'vitest';
import { deviceSide, otherSide } from './deviceSide';

describe('deviceSide', () => {
  it('names the two flashing ids, and only those', () => {
    expect(deviceSide('insole-01')).toBe('left');
    expect(deviceSide('insole-02')).toBe('right');
    // An administrator can pair a board under any id; guessing a foot would
    // put the numbers on the wrong side of the diagram.
    expect(deviceSide('insole-03')).toBeNull();
    expect(deviceSide('board-9')).toBeNull();
    expect(deviceSide(null)).toBeNull();
    expect(deviceSide(undefined)).toBeNull();
  });

  it('flips sides for the partner board lookup', () => {
    expect(otherSide('left')).toBe('right');
    expect(otherSide('right')).toBe('left');
  });
});

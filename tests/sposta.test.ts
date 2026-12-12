import { describe, expect, it } from 'vitest';
import { sposta } from '../src/views/Sposta';

describe('riordino degli elenchi', () => {
  it('sposta su e giù senza modificare l\'originale', () => {
    const xs = ['a', 'b', 'c', 'd'];
    expect(sposta(xs, 2, -1)).toEqual(['a', 'c', 'b', 'd']);
    expect(sposta(xs, 0, 1)).toEqual(['b', 'a', 'c', 'd']);
    expect(xs).toEqual(['a', 'b', 'c', 'd']);
  });
  it('resta nei limiti', () => {
    expect(sposta(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(sposta(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(sposta(['a', 'b'], 5, -1)).toEqual(['a', 'b']);
  });
});

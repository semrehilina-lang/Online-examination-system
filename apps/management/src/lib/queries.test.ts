import { describe, expect, it } from 'vitest';
import { safeNextPath } from './queries';

describe('safeNextPath', () => {
  it.each([
    [null, '/'],
    ['', '/'],
    ['/i/greenfield/exams', '/i/greenfield/exams'],
    ['https://evil.example/', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['/login?next=/x', '/'],
    ['javascript:alert(1)', '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
});

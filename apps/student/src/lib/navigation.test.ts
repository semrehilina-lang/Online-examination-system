import { effectivePermissions } from '@oes/contracts';
import { describe, expect, it } from 'vitest';
import { findSection, studentNavigation } from './navigation';

describe('student navigation', () => {
  it('matches ROLE_PERMISSION_MATRIX.md section 9 for a student', () => {
    const items = studentNavigation('highland', effectivePermissions(['STUDENT']));
    expect(items.map((i) => i.label)).toEqual([
      'Home',
      'My Exams',
      'Results',
      'Notifications',
      'Profile',
    ]);
    expect(items[0]?.href).toBe('/i/highland');
    expect(items[2]?.href).toBe('/i/highland/results');
  });

  it('shows only the always-available items without student permissions', () => {
    expect(studentNavigation('x', {}).map((i) => i.label)).toEqual(['Notifications']);
  });

  it('resolves only known sections', () => {
    const items = studentNavigation('highland', effectivePermissions(['STUDENT']));
    expect(findSection(items, ['results'])?.key).toBe('results');
    expect(findSection(items, ['grading'])).toBeUndefined();
  });
});

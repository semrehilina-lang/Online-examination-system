import { effectivePermissions, type RoleKey } from '@oes/contracts';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findSection, institutionNavigation, platformNavigation } from './navigation';

/** ROLE_PERMISSION_MATRIX.md section 9, read from the document so code and doc stay in step. */
function documentedNavigation(): Record<string, string[]> {
  const doc = readFileSync(
    resolve(process.cwd(), '../../docs/architecture/ROLE_PERMISSION_MATRIX.md'),
    'utf8',
  );
  const section = doc.slice(doc.indexOf('## 9. Navigation by role'), doc.indexOf('## 10.'));
  const rows: Record<string, string[]> = {};
  for (const line of section.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells[1] !== 'Management') continue;
    rows[cells[2]!] = cells[3]!.split('·').map((item) => item.trim().replace(/\s*\(.*\)$/, ''));
  }
  return rows;
}

const labels = (roles: RoleKey[], platform: boolean) =>
  (platform
    ? platformNavigation(effectivePermissions(roles))
    : institutionNavigation('greenfield', effectivePermissions(roles))
  ).map((item) => item.label);

describe('management navigation', () => {
  const doc = documentedNavigation();
  const cases: [string, RoleKey[], boolean][] = [
    ['Super Admin', ['SUPER_ADMIN'], true],
    ['Platform Support', ['PLATFORM_SUPPORT'], true],
    ['Institution Admin', ['INSTITUTION_ADMIN'], false],
    ['Institution Staff', ['INSTITUTION_STAFF'], false],
    ['Teacher', ['TEACHER'], false],
    ['Supervisor', ['EXAM_SUPERVISOR'], false],
  ];

  it.each(cases)('matches section 9 for %s', (docRole, roles, platform) => {
    expect(labels(roles, platform)).toEqual(doc[docRole]);
  });

  it('gives a user with several roles the union of their items, in catalogue order', () => {
    expect(labels(['TEACHER', 'EXAM_SUPERVISOR'], false)).toEqual([
      'My Courses',
      "Today's Sittings",
      'Question Banks',
      'Exams',
      'Monitoring',
      'Grading',
      'Results',
      'Reports',
    ]);
  });

  it('shows nothing to a student', () => {
    expect(labels(['STUDENT'], false)).toEqual([]);
  });

  it('builds hrefs under the institution and resolves only permitted sections', () => {
    const teacher = institutionNavigation('highland', effectivePermissions(['TEACHER']));
    expect(teacher.find((i) => i.key === 'grading')?.href).toBe('/i/highland/grading');
    expect(findSection(teacher, ['grading'])?.label).toBe('Grading');
    expect(findSection(teacher, ['people'])).toBeUndefined();
    expect(findSection(teacher, ['grading', 'extra'])).toBeUndefined();
  });
});

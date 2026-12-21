import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { permissionCatalogue, type PermissionKey } from './permissions';
import {
  effectivePermissions,
  hasPermission,
  institutionMatrix,
  type InstitutionRoleKey,
  platformMatrix,
  type PlatformRoleKey,
} from './roles';

const docPath = fileURLToPath(
  new URL('../../../../docs/architecture/ROLE_PERMISSION_MATRIX.md', import.meta.url),
);
const doc = readFileSync(docPath, 'utf8').replace(/\r\n/g, '\n');

function section(start: string, end: string): string {
  const from = doc.indexOf(start);
  const to = doc.indexOf(end, from + start.length);
  if (from < 0 || to < 0)
    throw new Error(`Section ${start} not found in ROLE_PERMISSION_MATRIX.md`);
  return doc.slice(from, to);
}

function tableRows(text: string): string[][] {
  return text
    .split('\n')
    .filter((line) => /^\| `/.test(line))
    .map((line) =>
      line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    );
}

const stripTicks = (s: string) => s.replace(/`/g, '');

describe('permission catalogue matches ROLE_PERMISSION_MATRIX.md section 4', () => {
  const documented = [
    ...tableRows(section('### 4.1 Platform permissions', '### 4.2')),
    ...tableRows(section('### 4.2 Institution permissions', '### 4.3')),
  ].map(([key, description, sensitive]) => ({
    key: stripTicks(key!),
    description: stripTicks(description!),
    sensitive: sensitive === 'Yes',
  }));
  const documentedSelf = tableRows(section('### 4.3 Self permissions', '## 5.')).map(
    ([key, description]) => ({
      key: stripTicks(key!),
      description: stripTicks(description!),
      sensitive: false,
    }),
  );

  it('has exactly the documented keys, descriptions and sensitivity, in order', () => {
    const code = permissionCatalogue.map(({ key, description, sensitive }) => ({
      key,
      description,
      sensitive,
    }));
    expect(code).toEqual([...documented, ...documentedSelf]);
  });
});

describe('default matrix matches ROLE_PERMISSION_MATRIX.md section 5', () => {
  const cellScope = (cell: string) => {
    const token = cell.split(/\s/)[0]!;
    return token === '—' ? undefined : token;
  };

  it('platform roles (5.1)', () => {
    const rows = tableRows(section('### 5.1 Platform', '### 5.2'));
    const roles: PlatformRoleKey[] = ['SUPER_ADMIN', 'PLATFORM_SUPPORT'];
    const fromDoc = Object.fromEntries(roles.map((r) => [r, {} as Record<string, string>]));
    for (const [key, ...cells] of rows) {
      roles.forEach((role, i) => {
        const scope = cellScope(cells[i]!);
        if (scope) fromDoc[role]![stripTicks(key!)] = scope;
      });
    }
    expect(platformMatrix).toEqual(fromDoc);
  });

  it('institution roles (5.2), including self.* for every role', () => {
    const rows = tableRows(section('### 5.2 Institution', '## 6.'));
    const roles: InstitutionRoleKey[] = [
      'INSTITUTION_ADMIN',
      'INSTITUTION_STAFF',
      'TEACHER',
      'EXAM_SUPERVISOR',
      'STUDENT',
    ];
    const fromDoc = Object.fromEntries(roles.map((r) => [r, {} as Record<string, string>]));
    const selfKeys = permissionCatalogue.filter((d) => d.scope === 'SELF').map((d) => d.key);
    for (const [rawKey, ...cells] of rows) {
      const key = stripTicks(rawKey!);
      roles.forEach((role, i) => {
        const cell = cells[i]!;
        if (key === 'self.*') {
          expect(cell).toBe('own');
          for (const k of selfKeys) fromDoc[role]![k] = 'OWN';
          return;
        }
        const scope = cellScope(cell);
        if (scope) fromDoc[role]![key] = scope;
      });
    }
    expect(institutionMatrix).toEqual(fromDoc);
  });
});

describe('effective permissions', () => {
  it('unions the grants of several roles and keeps the broadest scope first', () => {
    const effective = effectivePermissions(['TEACHER', 'INSTITUTION_STAFF']);
    expect(effective['exams.view']).toEqual(['I', 'O']);
    expect(effective['exams.content.view']).toEqual(['O']);
    expect(hasPermission(effective, 'institution.users.manage')).toBe(true);
    expect(hasPermission(effective, { permission: 'exams.view', scopes: ['O'] })).toBe(true);
    expect(hasPermission(effective, 'audit.view')).toBe(false);
  });

  it('gives platform roles no institution permissions', () => {
    const effective = effectivePermissions(['SUPER_ADMIN']);
    const institutionKeys = Object.keys(effective).filter((k) => !k.startsWith('platform.'));
    expect(institutionKeys).toEqual([]);
  });

  it('keeps Institution Staff away from exam content and grading (5.2 notes)', () => {
    const staff = effectivePermissions(['INSTITUTION_STAFF']);
    for (const key of [
      'exams.content.view',
      'results.grade',
      'results.publish',
      'questions.view',
    ] as PermissionKey[]) {
      expect(hasPermission(staff, key)).toBe(false);
    }
    expect(hasPermission(staff, 'exams.credentials.manage')).toBe(true);
  });
});

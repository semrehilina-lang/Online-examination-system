import { DEV_PASSWORD, DEV_TOTP_CODE } from './seed';

export { DEV_PASSWORD, DEV_TOTP_CODE };

/** Seeded accounts shown on the development sign-in panel. Development only. */
export interface DevAccount {
  identifier: string;
  name: string;
  description: string;
  portal: 'MANAGEMENT' | 'STUDENT';
  mfa: boolean;
}

export const devAccounts: DevAccount[] = [
  {
    identifier: 'superadmin@platform.example',
    name: 'Grace Mwangi',
    description: 'Super Admin',
    portal: 'MANAGEMENT',
    mfa: true,
  },
  {
    identifier: 'support@platform.example',
    name: 'Daniel Otieno',
    description: 'Platform Support',
    portal: 'MANAGEMENT',
    mfa: true,
  },
  {
    identifier: 'admin@greenfield.example',
    name: 'Ruth Achieng',
    description: 'Institution Admin, Greenfield (school)',
    portal: 'MANAGEMENT',
    mfa: true,
  },
  {
    identifier: 'registrar@greenfield.example',
    name: 'Peter Kamau',
    description: 'Institution Staff, Greenfield',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 'j.njoroge@greenfield.example',
    name: 'Joseph Njoroge',
    description: 'Teacher, Greenfield',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 'm.wanjiru@greenfield.example',
    name: 'Mary Wanjiru',
    description: 'Exam Supervisor, Greenfield',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 'admin@highland.example',
    name: 'Samuel Bekele',
    description: 'Institution Admin, Highland (university)',
    portal: 'MANAGEMENT',
    mfa: true,
  },
  {
    identifier: 'exams.office@highland.example',
    name: 'Hana Tesfaye',
    description: 'Institution Staff, Highland',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 's.kimani@highland.example',
    name: 'Dr. Sarah Kimani',
    description: 'Lecturer, Highland',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 'e.nakato@highland.example',
    name: 'Esther Nakato',
    description: 'Teacher at Highland and Greenfield; student at Highland',
    portal: 'MANAGEMENT',
    mfa: false,
  },
  {
    identifier: 'brian.ochieng@greenfield.example',
    name: 'Brian Ochieng',
    description: 'Student, Greenfield',
    portal: 'STUDENT',
    mfa: false,
  },
  {
    identifier: 's-104233.greenfield',
    name: 'Faith Atieno',
    description: 'Student without email (username), Greenfield',
    portal: 'STUDENT',
    mfa: false,
  },
  {
    identifier: 'abel.girma@highland.example',
    name: 'Abel Girma',
    description: 'Student, Highland',
    portal: 'STUDENT',
    mfa: false,
  },
  {
    identifier: 'e.nakato@highland.example',
    name: 'Esther Nakato',
    description: 'Student at Highland (also a teacher)',
    portal: 'STUDENT',
    mfa: false,
  },
];

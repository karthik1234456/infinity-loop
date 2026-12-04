export interface DemoRoleConfig {
  key: string;
  label: string;
  org: string;
  role: string;
  email: string;
  password: string;
  switchTestId: string;
}

const DEFAULT_DEMO_EMAIL =
  (import.meta.env.VITE_DEMO_EMAIL as string | undefined)?.trim() ||
  'meridian.admin@consortiumiq.test';

const DEFAULT_DEMO_PASSWORD =
  (import.meta.env.VITE_DEMO_PASSWORD as string | undefined)?.trim() || 'Password@123';

export const DEMO_ROLES: DemoRoleConfig[] = [
  {
    key: 'bank_admin',
    label: 'Bank Admin',
    org: 'Meridian National Bank',
    role: 'org_admin',
    email:
      (import.meta.env.VITE_DEMO_BANK_ADMIN_EMAIL as string | undefined)?.trim() ||
      DEFAULT_DEMO_EMAIL,
    password:
      (import.meta.env.VITE_DEMO_BANK_ADMIN_PASSWORD as string | undefined)?.trim() ||
      DEFAULT_DEMO_PASSWORD,
    switchTestId: 'switch-bank-admin',
  },
  {
    key: 'second_bank_admin',
    label: 'Second Bank Admin',
    org: 'Coastal Trust Bank',
    role: 'org_admin',
    email:
      (import.meta.env.VITE_DEMO_SECOND_BANK_ADMIN_EMAIL as string | undefined)?.trim() ||
      'coastal.admin@consortiumiq.test',
    password:
      (import.meta.env.VITE_DEMO_SECOND_BANK_ADMIN_PASSWORD as string | undefined)?.trim() ||
      DEFAULT_DEMO_PASSWORD,
    switchTestId: 'switch-second-bank-admin',
  },
  {
    key: 'hospital_admin',
    label: 'Hospital Admin',
    org: 'St. Aurelius Medical Center',
    role: 'org_admin',
    email:
      (import.meta.env.VITE_DEMO_HOSPITAL_ADMIN_EMAIL as string | undefined)?.trim() ||
      'aurelius.admin@consortiumiq.test',
    password:
      (import.meta.env.VITE_DEMO_HOSPITAL_ADMIN_PASSWORD as string | undefined)?.trim() ||
      DEFAULT_DEMO_PASSWORD,
    switchTestId: 'switch-hospital-admin',
  },
  {
    key: 'auditor',
    label: 'Auditor',
    org: 'Meridian National Bank',
    role: 'auditor',
    email:
      (import.meta.env.VITE_DEMO_AUDITOR_EMAIL as string | undefined)?.trim() ||
      'auditor@consortiumiq.test',
    password:
      (import.meta.env.VITE_DEMO_AUDITOR_PASSWORD as string | undefined)?.trim() ||
      DEFAULT_DEMO_PASSWORD,
    switchTestId: 'switch-auditor',
  },
  {
    key: 'consortium_admin',
    label: 'Consortium Admin',
    org: 'Global Consortium',
    role: 'consortium_admin',
    email:
      (import.meta.env.VITE_DEMO_CONSORTIUM_ADMIN_EMAIL as string | undefined)?.trim() ||
      'admin@consortiumiq.test',
    password:
      (import.meta.env.VITE_DEMO_CONSORTIUM_ADMIN_PASSWORD as string | undefined)?.trim() ||
      DEFAULT_DEMO_PASSWORD,
    switchTestId: 'switch-consortium-admin',
  },
];

export const DEFAULT_DEMO_ROLE = DEMO_ROLES[0];

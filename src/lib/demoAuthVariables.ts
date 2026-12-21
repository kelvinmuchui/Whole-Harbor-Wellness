const env = import.meta.env || ({} as ImportMetaEnv);

export const DEMO_AUTH_VARS = {
  mfaCode: env.VITE_TEST_MFA_CODE || '849201',
  fallbackMfaCode: '123456',
  demoPasswords: {
    admin: 'WhwTestAdmin!2026',
    partner: 'WhwTestPartner!2026',
    customer: 'WhwTestClient!2026'
  }
} as const;

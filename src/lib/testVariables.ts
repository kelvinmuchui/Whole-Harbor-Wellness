/**
 * WHOLE HARBOR WELLNESS — CENTRAL TEST VARIABLES
 * Reads Vite environment variables.
 * In development (DEV), safe test-mode defaults let local previews run out of the box.
 * Deployed builds default to live production mode unless explicitly opted in via env vars.
 */

const env = import.meta.env || ({} as ImportMetaEnv);
const isDev = Boolean(env.DEV);

const defaultAppMode = isDev ? 'test' : 'production';
const defaultAuthMode = isDev ? 'test' : 'live';
const defaultTestSeed = isDev ? 'true' : 'false';

export const TEST_VARS = {
  appMode: env.VITE_APP_MODE || defaultAppMode,
  appUrl: env.VITE_APP_URL || 'http://localhost:3000',
  authMode: env.VITE_AUTH_MODE || defaultAuthMode,
  paymentMode: env.VITE_PAYMENT_MODE || defaultAppMode,
  enableTestSeed: (env.VITE_ENABLE_TEST_SEED ?? defaultTestSeed) === 'true',

  auth: {
    adminEmail: env.VITE_TEST_ADMIN_EMAIL || 'admin@wholeharborwellness.com'
  },

  partner: {
    commissionRate: Number(env.VITE_PARTNER_COMMISSION_RATE || 0.25),
    memberDiscountRate: Number(env.VITE_MEMBER_DISCOUNT_RATE || 0.15),
    attributionWindowDays: Number(env.VITE_ATTRIBUTION_WINDOW_DAYS || 30)
  }
} as const;

export const demoModeEnabled =
  TEST_VARS.appMode === 'test' &&
  TEST_VARS.authMode === 'test' &&
  TEST_VARS.enableTestSeed;

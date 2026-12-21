import { ORDER_CONSTANTS, PARTNER_CONSTANTS } from '../../config/constants.ts';
import { dbService } from '../services/dbService.ts';

export interface PlatformSettings {
  defaultCommissionRate: number;
  memberDiscountRate: number;
  freeShippingThreshold: number;
  coldChainNotice: string;
  announcementBanner: string;
  wholesaleAutoReview: boolean;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  defaultCommissionRate: PARTNER_CONSTANTS.DEFAULT_COMMISSION_RATE * 100,
  memberDiscountRate: PARTNER_CONSTANTS.DEFAULT_MEMBER_DISCOUNT_RATE * 100,
  freeShippingThreshold: ORDER_CONSTANTS.FREE_SHIPPING_THRESHOLD,
  coldChainNotice: 'Insulated cold-chain dispatch details are confirmed with each order.',
  announcementBanner: `Complimentary cold-chain shipping on qualifying orders over $${ORDER_CONSTANTS.FREE_SHIPPING_THRESHOLD}.`,
  wholesaleAutoReview: false
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validateSettings(settings: PlatformSettings): PlatformSettings {
  if (
    !Number.isFinite(settings.defaultCommissionRate) ||
    settings.defaultCommissionRate < 0 ||
    settings.defaultCommissionRate > 100 ||
    !Number.isFinite(settings.memberDiscountRate) ||
    settings.memberDiscountRate < 0 ||
    settings.memberDiscountRate > 100 ||
    !Number.isFinite(settings.freeShippingThreshold) ||
    settings.freeShippingThreshold < 0 ||
    settings.freeShippingThreshold > 100_000 ||
    typeof settings.coldChainNotice !== 'string' ||
    typeof settings.announcementBanner !== 'string' ||
    typeof settings.wholesaleAutoReview !== 'boolean'
  ) {
    throw new Error('Platform settings contain invalid values.');
  }
  return settings;
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const page = await dbService.getCmsPageBySlug('platform-settings');
  if (!page) return DEFAULT_PLATFORM_SETTINGS;

  let value: unknown;
  try {
    value = JSON.parse(page.body);
  } catch {
    throw new Error('Saved platform settings are not valid JSON.');
  }
  if (!isRecord(value)) {
    throw new Error('Saved platform settings have an invalid format.');
  }
  if (
    (value.defaultCommissionRate !== undefined && typeof value.defaultCommissionRate !== 'number') ||
    (value.memberDiscountRate !== undefined && typeof value.memberDiscountRate !== 'number') ||
    (value.freeShippingThreshold !== undefined && typeof value.freeShippingThreshold !== 'number') ||
    (value.coldChainNotice !== undefined && typeof value.coldChainNotice !== 'string') ||
    (value.announcementBanner !== undefined && typeof value.announcementBanner !== 'string') ||
    (value.wholesaleAutoReview !== undefined && typeof value.wholesaleAutoReview !== 'boolean')
  ) {
    throw new Error('Saved platform settings contain invalid value types.');
  }

  return validateSettings({
    defaultCommissionRate: readNumber(value, 'defaultCommissionRate', DEFAULT_PLATFORM_SETTINGS.defaultCommissionRate),
    memberDiscountRate: readNumber(value, 'memberDiscountRate', DEFAULT_PLATFORM_SETTINGS.memberDiscountRate),
    freeShippingThreshold: readNumber(value, 'freeShippingThreshold', DEFAULT_PLATFORM_SETTINGS.freeShippingThreshold),
    coldChainNotice: readString(value, 'coldChainNotice', DEFAULT_PLATFORM_SETTINGS.coldChainNotice),
    announcementBanner: readString(value, 'announcementBanner', DEFAULT_PLATFORM_SETTINGS.announcementBanner),
    wholesaleAutoReview: readBoolean(value, 'wholesaleAutoReview', DEFAULT_PLATFORM_SETTINGS.wholesaleAutoReview)
  });
}

function readNumber(record: Record<string, unknown>, key: string, fallback: number): number {
  const value = record[key];
  return value === undefined ? fallback : typeof value === 'number' ? value : Number.NaN;
}

function readString(record: Record<string, unknown>, key: string, fallback: string): string {
  const value = record[key];
  return value === undefined ? fallback : typeof value === 'string' ? value : '';
}

function readBoolean(record: Record<string, unknown>, key: string, fallback: boolean): boolean {
  const value = record[key];
  return value === undefined ? fallback : typeof value === 'boolean' ? value : !fallback;
}

export async function savePlatformSettings(settings: PlatformSettings): Promise<PlatformSettings> {
  const validatedSettings = validateSettings(settings);
  const existing = await dbService.getCmsPageBySlug('platform-settings');
  await dbService.upsertCmsPage({
    id: existing?.id || 'platform-settings',
    slug: 'platform-settings',
    title: 'Platform settings',
    category: 'Custom Page',
    body: JSON.stringify(validatedSettings),
    status: 'PUBLISHED'
  });
  return validatedSettings;
}

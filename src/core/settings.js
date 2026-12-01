// Settings are clamped here, in the core, so no host or hand-edited storage can
// turn the mechanism off: thresholds stay finite and ordered, the increment
// stays positive, and cooling cannot be made instant.
export const HEAT_CAP = 13;

export const DEFAULT_SETTINGS = Object.freeze({
  incrementPerShort: 1,
  thresholds: Object.freeze({ reminder: 3, low: 5, medium: 8, high: 11 }),
  coolingMinutes: 75,
  grayscaleEnabled: false,
  escalationEnabled: true,
});

export const SETTING_LIMITS = Object.freeze({
  incrementPerShort: Object.freeze({ min: 0.25, max: 5 }),
  coolingMinutes: Object.freeze({ min: 30, max: 1440 }),
  thresholds: Object.freeze({
    reminder: Object.freeze({ min: 1, max: 9 }),
    low: Object.freeze({ max: 10 }),
    medium: Object.freeze({ max: 11 }),
    high: Object.freeze({ max: HEAT_CAP - 1 }),
  }),
});

function clampNumber(value, min, max, fallback) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  const boundedFallback = Math.min(max, Math.max(min, fallback));
  if (typeof number !== 'number' || !Number.isFinite(number)) return boundedFallback;
  return Math.min(max, Math.max(min, number));
}

export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const thresholds = source.thresholds && typeof source.thresholds === 'object' ? source.thresholds : {};
  const defaults = DEFAULT_SETTINGS.thresholds;
  const reminder = clampNumber(thresholds.reminder, 1, SETTING_LIMITS.thresholds.reminder.max, defaults.reminder);
  const low = clampNumber(thresholds.low, reminder + 0.5, SETTING_LIMITS.thresholds.low.max, defaults.low);
  const medium = clampNumber(thresholds.medium, low + 0.5, SETTING_LIMITS.thresholds.medium.max, defaults.medium);
  const high = clampNumber(thresholds.high, medium + 0.5, SETTING_LIMITS.thresholds.high.max, defaults.high);
  return {
    incrementPerShort: clampNumber(
      source.incrementPerShort,
      SETTING_LIMITS.incrementPerShort.min,
      SETTING_LIMITS.incrementPerShort.max,
      DEFAULT_SETTINGS.incrementPerShort,
    ),
    thresholds: { reminder, low, medium, high },
    coolingMinutes: clampNumber(
      source.coolingMinutes,
      SETTING_LIMITS.coolingMinutes.min,
      SETTING_LIMITS.coolingMinutes.max,
      DEFAULT_SETTINGS.coolingMinutes,
    ),
    // Opt-in only: visual filtering is never applied unless explicitly enabled.
    grayscaleEnabled: source.grayscaleEnabled === true,
    // Only an explicit false turns escalation off; anything else keeps it on.
    escalationEnabled: source.escalationEnabled !== false,
  };
}

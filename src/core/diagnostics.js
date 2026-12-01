import { coolState, normalizeHeatState, STALE_VIEWING_MS } from './heat.js';
import { HEAT_CAP } from './settings.js';
import { getTierState } from './tiers.js';

// Pure diagnostics for the dev panel. Kept out of the UI so the timing math
// (especially staleness and time-to-clean) is unit-testable next to heat.js.
export function describeHeat(rawState, now, settings) {
  const state = normalizeHeatState(rawState, now);
  const cooled = coolState(state, now, settings);
  const heat = cooled.value;
  const stale = state.viewing && now - state.updatedAt > STALE_VIEWING_MS;
  const status = stale ? 'stale' : state.viewing ? 'viewing' : heat > 0 ? 'cooling' : 'cold';

  const steps = [
    { name: 'reminder', at: settings.thresholds.reminder },
    { name: 'low', at: settings.thresholds.low },
    { name: 'medium', at: settings.thresholds.medium },
    { name: 'high', at: settings.thresholds.high },
  ];
  const next = steps.find((step) => heat < step.at) ?? null;

  return {
    storedValue: state.value,
    heat,
    viewedCount: cooled.viewedCount,
    status,
    lastUpdateAgeMinutes: Math.max(0, now - state.updatedAt) / 60_000,
    nextThreshold: next,
    // Distinct shorts needed to reach the next tier, if the user keeps going.
    shortsToNextThreshold: next
      ? Math.max(0, Math.ceil((next.at - heat) / settings.incrementPerShort))
      : 0,
    // Time to clean if the user walks away now; zero while already cold.
    minutesToFullCool: (heat / HEAT_CAP) * settings.coolingMinutes,
    tier: getTierState(heat, settings),
  };
}

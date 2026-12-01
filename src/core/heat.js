import { HEAT_CAP } from './settings.js';

const MAX_REMEMBERED_IDS = 200;
// A viewing state that stops being refreshed means the surface is gone (tab
// closed, browser killed, navigated somewhere the script does not run), so
// cooling starts once this much time has passed without a heartbeat.
export const STALE_VIEWING_MS = 5 * 60_000;

function clampHeat(value) {
  return Math.min(HEAT_CAP, Math.max(0, value));
}

export function createHeatState(now = 0) {
  return { value: 0, updatedAt: now, viewing: false, seen: [], viewedCount: 0 };
}

// Persisted state is untrusted input: anything malformed falls back to a safe
// value rather than breaking tracking or producing a negative/NaN heat.
export function normalizeHeatState(raw, now = 0) {
  if (!raw || typeof raw !== 'object') return createHeatState(now);
  const value = typeof raw.value === 'number' && Number.isFinite(raw.value) ? clampHeat(raw.value) : 0;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : now;
  return {
    value,
    updatedAt,
    viewing: raw.viewing === true,
    seen: Array.isArray(raw.seen) ? raw.seen.filter((id) => typeof id === 'string').slice(-MAX_REMEMBERED_IDS) : [],
    viewedCount: typeof raw.viewedCount === 'number' && Number.isFinite(raw.viewedCount) && raw.viewedCount >= 0
      ? Math.floor(raw.viewedCount)
      : 0,
  };
}

function cooledValue(state, now, settings) {
  const elapsed = Math.max(0, now - state.updatedAt);
  if (state.viewing && elapsed <= STALE_VIEWING_MS) return state.value;
  const awayMs = state.viewing ? elapsed - STALE_VIEWING_MS : elapsed;
  const cooled = state.value - (awayMs / (settings.coolingMinutes * 60_000)) * HEAT_CAP;
  return clampHeat(cooled);
}

// Pure read: what is the heat right now, without mutating persisted state.
export function readHeat(state, now, settings) {
  return cooledValue(state, now, settings);
}

// Materialized cooling, used before writes. A fully cooled state also forgets
// the viewing period, so the next session starts with a clean count.
export function coolState(state, now, settings) {
  const stale = state.viewing && now - state.updatedAt > STALE_VIEWING_MS;
  if (state.viewing && !stale) return state;
  const value = cooledValue(state, now, settings);
  if (value === state.value && state.updatedAt === now) return state;
  return {
    ...state,
    value,
    viewing: stale ? false : state.viewing,
    updatedAt: now,
    seen: value === 0 ? [] : state.seen,
    viewedCount: value === 0 ? 0 : state.viewedCount,
  };
}

export function viewShort(rawState, videoId, now, settings) {
  const normalized = normalizeHeatState(rawState, now);
  // Arriving at shorts first banks whatever cooling the time away earned.
  const activelyViewing = normalized.viewing && now - normalized.updatedAt <= STALE_VIEWING_MS;
  const state = activelyViewing ? normalized : coolState(normalized, now, settings);
  const next = { ...state, viewing: true, updatedAt: now };
  if (videoId && !next.seen.includes(videoId)) {
    next.value = clampHeat(next.value + settings.incrementPerShort);
    next.viewedCount += 1;
    next.seen = [...next.seen, videoId].slice(-MAX_REMEMBERED_IDS);
  }
  return next;
}

export function leaveShorts(rawState, now) {
  const state = normalizeHeatState(rawState, now);
  if (!state.viewing) return state;
  return { ...state, viewing: false, updatedAt: now };
}

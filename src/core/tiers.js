// The tier table is data derived from settings; interventions read it rather
// than hardcoding thresholds, so retuning never touches behavior code.
export const TIERS = Object.freeze([
  Object.freeze({ tier: 0, name: 'clean' }),
  Object.freeze({ tier: 1, name: 'reminder' }),
  Object.freeze({ tier: 2, name: 'low' }),
  Object.freeze({ tier: 3, name: 'medium' }),
  Object.freeze({ tier: 4, name: 'high' }),
]);

export const GENTLE_DELAY_SECONDS = 3;

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

export function getTierState(heat, settings) {
  const { reminder, low, medium, high } = settings.thresholds;
  const steps = [
    { tier: 0, at: 0 },
    { tier: 1, at: reminder },
    { tier: 2, at: low },
    { tier: 3, at: medium },
    { tier: 4, at: high },
  ];
  let index = 0;
  for (let i = 0; i < steps.length; i += 1) {
    if (heat >= steps[i].at) index = i;
  }
  if (settings.escalationEnabled === false) {
    // Gentle mode: the reminder still arrives, but afterwards every short gets
    // the same small fixed delay instead of an escalating one.
    const gentleTier = heat >= low ? 2 : index;
    return {
      tier: gentleTier,
      name: TIERS[gentleTier].name,
      progress: 0,
      intensity: 0,
      reminder: gentleTier === 1,
      visual: gentleTier >= 2,
      delay: gentleTier >= 2,
      gentle: true,
    };
  }

  const current = steps[index];
  const next = steps[index + 1];
  const progress = next ? clamp01((heat - current.at) / (next.at - current.at)) : 1;
  // Sensory intensity rises continuously from the first friction threshold to
  // the highest one, independent of where the tier boundaries sit.
  const intensity = clamp01((heat - low) / Math.max(0.001, high - low));
  return {
    tier: current.tier,
    name: TIERS[current.tier].name,
    progress,
    intensity,
    reminder: current.tier === 1,
    visual: current.tier >= 2,
    delay: current.tier >= 2,
  };
}

// Seconds of forced pause before the next short, always finite and resolvable.
export function interClipDelaySeconds(tierState) {
  if (!tierState.delay) return 0;
  if (tierState.gentle) return GENTLE_DELAY_SECONDS;
  return Math.round((2 + tierState.intensity * 6) * 10) / 10;
}



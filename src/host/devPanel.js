// Development-only diagnostics panel. It renders nothing and subscribes to
// nothing unless explicitly opened, so normal viewing carries no overhead.
export function createDevPanel({ controller, store, doc = globalThis.document }) {
  let panel = null;
  let interval = null;
  let unsubscribes = [];
  const rows = new Map();

  function close() {
    panel?.remove();
    panel = null;
    if (interval) clearInterval(interval);
    interval = null;
    for (const unsubscribe of unsubscribes) unsubscribe();
    unsubscribes = [];
    rows.clear();
  }

  function setRow(label, value) {
    const cell = rows.get(label);
    if (cell) cell.textContent = value;
  }

  async function refresh() {
    if (!panel) return;
    const { diagnostics: d, settings } = await controller.getDebugSnapshot();
    const thresholds = settings.thresholds;
    setRow('Status', d.status);
    setRow('Stored heat', d.storedValue.toFixed(2));
    setRow('Cooled heat', d.heat.toFixed(2));
    setRow('Tier', `${d.tier.tier} (${d.tier.name})`);
    setRow('Shorts viewed', String(d.viewedCount));
    setRow('Last update', `${d.lastUpdateAgeMinutes.toFixed(1)} min ago`);
    setRow(
      'Next threshold',
      d.nextThreshold
        ? `${d.nextThreshold.name} at ${d.nextThreshold.at} (${d.shortsToNextThreshold} more shorts)`
        : 'none, top tier reached',
    );
    setRow('Fully cold in', `${d.minutesToFullCool.toFixed(1)} min if you leave now`);
    setRow(
      'Settings',
      `+${settings.incrementPerShort}/short · tiers ${thresholds.reminder}/${thresholds.low}/` +
        `${thresholds.medium}/${thresholds.high} · cool ${settings.coolingMinutes}m · ` +
        `${settings.escalationEnabled === false ? 'gentle' : 'escalating'} · ` +
        `grayscale ${settings.grayscaleEnabled ? 'on' : 'off'}`,
    );
  }

  function makeButton(label, onClick) {
    const button = doc.createElement('button');
    button.textContent = label;
    button.style.cssText = 'padding:4px 8px;cursor:pointer;font:11px monospace';
    button.addEventListener('click', async () => {
      await onClick();
      await refresh();
    });
    return button;
  }

  async function open() {
    if (panel) return;
    panel = doc.createElement('div');
    panel.id = 'shortshorts-dev';
    panel.style.cssText = [
      'position:fixed', 'bottom:12px', 'right:12px', 'width:330px', 'padding:12px',
      'background:rgba(20,20,20,0.95)', 'color:#9f9', 'font:11px/1.6 monospace',
      'z-index:2147483647', 'border:1px solid #444', 'border-radius:8px',
    ].join(';');

    const title = doc.createElement('div');
    title.textContent = 'ShortShorts dev';
    title.style.cssText = 'font-weight:bold;color:#fff';
    panel.appendChild(title);

    const labels = [
      'Status', 'Stored heat', 'Cooled heat', 'Tier', 'Shorts viewed', 'Last update',
      'Next threshold', 'Fully cold in', 'Settings',
    ];
    for (const label of labels) {
      const line = doc.createElement('div');
      const name = doc.createElement('span');
      name.textContent = `${label}: `;
      name.style.cssText = 'color:#888';
      const value = doc.createElement('span');
      value.textContent = '…';
      line.appendChild(name);
      line.appendChild(value);
      panel.appendChild(line);
      rows.set(label, value);
    }

    const seedInput = doc.createElement('input');
    seedInput.type = 'number';
    seedInput.placeholder = 'heat';
    seedInput.style.cssText = 'width:56px;background:#222;color:#9f9;border:1px solid #555;font:11px monospace';

    const controls = doc.createElement('div');
    controls.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:10px';
    controls.appendChild(makeButton('Reset heat', () => controller.resetHeat()));
    controls.appendChild(seedInput);
    controls.appendChild(makeButton('Set heat', () => controller.setHeat(Number(seedInput.value))));
    controls.appendChild(makeButton('Reset settings', () => controller.resetSettings()));
    // Closing the panel turns dev mode off, so the two never disagree.
    controls.appendChild(makeButton('Close', async () => {
      await store.write('devMode', false);
      close();
    }));
    panel.appendChild(controls);

    doc.body.appendChild(panel);
    interval = setInterval(() => {
      refresh().catch(() => {});
    }, 1000);
    if (typeof store.subscribe === 'function') {
      unsubscribes = [store.subscribe('heat', refresh), store.subscribe('settings', refresh)];
    }
    await refresh();
  }

  return { open, close, isOpen: () => panel !== null };
}

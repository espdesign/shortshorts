import { SETTING_LIMITS } from '../core/settings.js';

const FIELDS = [
  { key: 'incrementPerShort', label: 'Heat added per short', ...SETTING_LIMITS.incrementPerShort, step: 0.25 },
  { key: 'reminder', label: 'Reminder threshold', ...SETTING_LIMITS.thresholds.reminder, step: 0.5 },
  { key: 'low', label: 'First friction threshold', min: 1.5, ...SETTING_LIMITS.thresholds.low, step: 0.5 },
  { key: 'medium', label: 'Longer delay threshold', min: 2, ...SETTING_LIMITS.thresholds.medium, step: 0.5 },
  { key: 'high', label: 'Top delay threshold', min: 2.5, ...SETTING_LIMITS.thresholds.high, step: 0.5 },
  { key: 'coolingMinutes', label: 'Minutes to cool fully', ...SETTING_LIMITS.coolingMinutes, step: 5 },
];

// One control by default: whether anything happens beyond the first warning.
// Everything numeric, plus the optional grayscale, lives under Advanced.
// There is deliberately no disable control, and escalation-off is gentle mode
// rather than a message-only or zero-friction state.
export function createSettingsPanel({ controller, doc = globalThis.document }) {
  let panel = null;

  function close() {
    panel?.remove();
    panel = null;
  }

  function makeCheckbox(labelText, checked) {
    const row = doc.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;margin:10px 0;cursor:pointer';
    const input = doc.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    const text = doc.createElement('span');
    text.textContent = labelText;
    row.appendChild(input);
    row.appendChild(text);
    return { row, input };
  }

  async function open() {
    if (panel) return;
    const settings = await controller.getSettings();
    const values = { ...settings, ...settings.thresholds };

    panel = doc.createElement('div');
    panel.id = 'shortshorts-settings';
    panel.style.cssText = [
      'position:fixed', 'top:50%', 'left:50%', 'transform:translate(-50%,-50%)',
      'background:#141414', 'color:#fff', 'padding:20px', 'border-radius:12px',
      'font:14px/1.5 sans-serif', 'z-index:2147483647', 'width:340px',
      'box-shadow:0 8px 40px rgba(0,0,0,0.6)',
    ].join(';');

    const title = doc.createElement('div');
    title.textContent = 'ShortShorts settings';
    title.style.cssText = 'font-weight:bold;margin-bottom:8px';
    panel.appendChild(title);

    const escalation = makeCheckbox(
      'Escalate friction after the first warning',
      settings.escalationEnabled !== false,
    );
    panel.appendChild(escalation.row);

    const hint = doc.createElement('div');
    hint.textContent = 'Off: gentle mode — the exit choice plus a short pause between shorts.';
    hint.style.cssText = 'color:#999;font-size:12px;margin-bottom:10px';
    panel.appendChild(hint);

    const advanced = doc.createElement('details');
    const summary = doc.createElement('summary');
    summary.textContent = 'Advanced';
    summary.style.cssText = 'cursor:pointer;color:#aaa;margin-bottom:8px';
    advanced.appendChild(summary);
    panel.appendChild(advanced);

    const inputs = new Map();
    for (const field of FIELDS) {
      const row = doc.createElement('label');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px';
      const text = doc.createElement('span');
      text.textContent = field.label;
      const input = doc.createElement('input');
      input.type = 'number';
      input.min = String(field.min);
      input.max = String(field.max);
      input.step = String(field.step);
      input.value = String(values[field.key]);
      input.style.cssText = 'width:80px;padding:4px;background:#222;color:#fff;border:1px solid #555;border-radius:6px';
      row.appendChild(text);
      row.appendChild(input);
      advanced.appendChild(row);
      inputs.set(field.key, { input, field });
    }

    const grayscale = makeCheckbox('Enable grayscale during friction (optional)', settings.grayscaleEnabled === true);
    advanced.appendChild(grayscale.row);

    const error = doc.createElement('div');
    error.style.cssText = 'color:#ff8080;min-height:18px;margin:6px 0';
    panel.appendChild(error);

    const buttons = doc.createElement('div');
    buttons.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
    const save = doc.createElement('button');
    save.textContent = 'Save';
    save.style.cssText = 'padding:6px 14px;cursor:pointer';
    const cancel = doc.createElement('button');
    cancel.textContent = 'Close';
    cancel.style.cssText = 'padding:6px 14px;cursor:pointer';
    buttons.appendChild(cancel);
    buttons.appendChild(save);
    panel.appendChild(buttons);
    cancel.addEventListener('click', close);

    save.addEventListener('click', async () => {
      const parsed = {};
      for (const [key, { input, field }] of inputs) {
        const value = Number(input.value);
        if (input.value.trim() === '' || !Number.isFinite(value)) {
          error.textContent = `${field.label} must be a number.`;
          return;
        }
        if (value < field.min || value > field.max) {
          error.textContent = `${field.label} must be between ${field.min} and ${field.max}.`;
          return;
        }
        parsed[key] = value;
      }
      if (!(parsed.reminder < parsed.low && parsed.low < parsed.medium && parsed.medium < parsed.high)) {
        error.textContent = 'Thresholds must increase: reminder < low < medium < high.';
        return;
      }
      await controller.updateSettings({
        incrementPerShort: parsed.incrementPerShort,
        coolingMinutes: parsed.coolingMinutes,
        grayscaleEnabled: grayscale.input.checked,
        escalationEnabled: escalation.input.checked,
        thresholds: {
          reminder: parsed.reminder,
          low: parsed.low,
          medium: parsed.medium,
          high: parsed.high,
        },
      });
      close();
    });

    doc.body.appendChild(panel);
  }

  return { open, close, isOpen: () => panel !== null };
}

import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSettings } from '../src/core/settings.js';
import { createSettingsPanel } from '../src/host/settingsPanel.js';

function element(tagName = 'div') {
  return {
    tagName,
    children: [],
    style: {},
    listeners: new Map(),
    appendChild(child) { this.children.push(child); return child; },
    remove() { this.removed = true; },
    addEventListener(type, callback) { this.listeners.set(type, callback); },
  };
}

function fakeDocument() {
  return { body: element('body'), createElement: (tag) => element(tag) };
}

function flatten(root) {
  const out = [];
  const visit = (node) => {
    out.push(node);
    for (const child of node.children ?? []) visit(child);
  };
  visit(root);
  return out;
}

function fakeController() {
  const saved = [];
  return {
    saved,
    async getSettings() { return normalizeSettings(null); },
    async updateSettings(patch) {
      saved.push(patch);
      return normalizeSettings(patch);
    },
  };
}

async function openPanel() {
  const doc = fakeDocument();
  const controller = fakeController();
  const panel = createSettingsPanel({ controller, doc });
  await panel.open();
  const nodes = flatten(doc.body);
  return {
    doc,
    controller,
    panel,
    inputs: nodes.filter((node) => node.tagName === 'input' && node.type === 'number'),
    error: nodes.find((node) => String(node.style.cssText).includes('#ff8080')),
    save: nodes.find((node) => node.tagName === 'button' && node.textContent === 'Save'),
    rendered: nodes.find((node) => node.id === 'shortshorts-settings'),
  };
}

const setValues = (inputs, values) => {
  values.forEach((value, index) => { inputs[index].value = String(value); });
};

test('the panel rejects blank and non-numeric values', async () => {
  const { controller, inputs, error, save } = await openPanel();
  inputs[0].value = '';
  await save.listeners.get('click')();
  assert.match(error.textContent, /must be a number/);
  assert.equal(controller.saved.length, 0, 'nothing is written');
});

test('the panel rejects out-of-range values', async () => {
  const { controller, inputs, error, save } = await openPanel();
  inputs[0].value = '99';
  await save.listeners.get('click')();
  assert.match(error.textContent, /must be between 0\.25 and 5/);
  assert.equal(controller.saved.length, 0);
});

test('the panel rejects a threshold below its allowed range', async () => {
  const { controller, inputs, error, save } = await openPanel();
  setValues(inputs, [1, 3, 1, 8, 11, 75]);
  await save.listeners.get('click')();
  assert.match(error.textContent, /must be between 1\.5 and 10/);
  assert.equal(controller.saved.length, 0);
});

test('the panel rejects thresholds that do not increase', async () => {
  const { controller, inputs, error, save } = await openPanel();
  setValues(inputs, [1, 3, 5, 11, 11, 75]);
  await save.listeners.get('click')();
  assert.match(error.textContent, /Thresholds must increase/);
  assert.equal(controller.saved.length, 0);
});

test('the panel saves a valid form and closes', async () => {
  const { controller, inputs, save, rendered } = await openPanel();
  setValues(inputs, [1, 3, 5, 8, 11, 75]);
  await save.listeners.get('click')();
  assert.equal(controller.saved.length, 1);
  assert.deepEqual(controller.saved[0].thresholds, { reminder: 3, low: 5, medium: 8, high: 11 });
  assert.equal(controller.saved[0].escalationEnabled, true);
  assert.equal(rendered.removed, true, 'the panel closes after saving');
});

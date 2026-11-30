// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEFAULT_CONFIG, ZONE_TYPES } from '../src/config.js';
import { AREA_STATUS } from '../src/devices/index.js';
import {
  CONNECTION_STATES,
  SCENE_ACTIONS,
  SCENE_TRIGGERS,
  ZONE_STATUS_CODES,
} from '../src/scenes.js';
import { WIDGET_KEY } from '../src/widget.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

// Every list of form fields the manifest can declare (same field grammar).
const allFields = [
  ...(manifest.config_schema ?? []),
  ...(manifest.contact_schema ?? []),
  ...[
    ...(manifest.actions ?? []),
    ...(manifest.scene_triggers ?? []),
    ...(manifest.scene_actions ?? []),
  ].flatMap((item) => item.fields ?? []),
  ...(manifest.widgets ?? []).flatMap((widget) => widget.settings ?? []),
];

// Actions registered in index.js. Kept in sync by hand: index.js connects to
// Gladys on import, so the test cannot load it.
const HANDLED_ACTIONS = ['test_connection'];

// Manifest fields older Gladys releases reject as unknown, with the first
// release accepting them. The store validator refuses a manifest whose
// `gladys_version` minimum is lower: these tests catch it before a release.
const CAPABILITY_FIELDS = ['scene_triggers', 'scene_actions', 'widgets'];
const CAPABILITY_MIN_GLADYS_VERSION = [5, 1, 0];
const CATEGORIES_MIN_GLADYS_VERSION = [4, 86, 0];

const keysOf = (list) => (list ?? []).map((entry) => entry.key);

// Minimum version of the manifest `gladys_version` range, e.g. [5, 1, 0].
function minGladysVersion() {
  const match = manifest.gladys_version.match(/>=\s*(\d+)\.(\d+)\.(\d+)/);
  assert.ok(match, 'gladys_version must declare a minimum version');
  return match.slice(1).map(Number);
}

function isAtLeast(version, required) {
  for (let i = 0; i < required.length; i += 1) {
    if (version[i] !== required[i]) {
      return version[i] > required[i];
    }
  }
  return true;
}

test('every manifest action has a registered handler, and vice versa', async () => {
  const declared = keysOf(manifest.actions);
  assert.deepEqual([...declared].sort(), [...HANDLED_ACTIONS].sort());
  const index = await readFile(new URL('../index.js', import.meta.url), 'utf8');
  for (const key of HANDLED_ACTIONS) {
    assert.ok(index.includes(`gladys.onAction('${key}'`), `index.js registers "${key}"`);
  }
});

test('declaring catalog categories requires Gladys >= 4.86.0', () => {
  // The store vocabulary itself is checked by the store validator (unknown
  // keys are dropped with a warning there) — what this test pins is the
  // coupling rule: older cores reject any unknown manifest field, so a
  // manifest declaring `categories` must not claim compatibility below the
  // first release that accepts it.
  assert.ok(manifest.categories.length >= 1 && manifest.categories.length <= 3);
  assert.ok(
    isAtLeast(minGladysVersion(), CATEGORIES_MIN_GLADYS_VERSION),
    `categories requires gladys_version >= 4.86.0, got "${manifest.gladys_version}"`,
  );
});

test('declaring scene triggers, scene actions or widgets requires Gladys >= 5.1.0', () => {
  const declared = CAPABILITY_FIELDS.filter((field) => manifest[field] !== undefined);
  if (declared.length > 0) {
    assert.ok(
      isAtLeast(minGladysVersion(), CAPABILITY_MIN_GLADYS_VERSION),
      `${declared.join(', ')} requires gladys_version >= 5.1.0, got "${manifest.gladys_version}"`,
    );
  }
});

test('every scene trigger is fired by the code, and vice versa', async () => {
  assert.deepEqual(keysOf(manifest.scene_triggers).sort(), Object.values(SCENE_TRIGGERS).sort());
  const scenes = await readFile(new URL('../src/scenes.js', import.meta.url), 'utf8');
  const panel = await readFile(new URL('../src/panel.js', import.meta.url), 'utf8');
  assert.ok(panel.includes('gladys.publishSceneEvent('), 'src/panel.js fires the scene events');
  for (const name of Object.keys(SCENE_TRIGGERS)) {
    assert.ok(scenes.includes(`SCENE_TRIGGERS.${name}`), `src/scenes.js builds ${name}`);
  }
});

test('every scene action has a registered handler, and vice versa', async () => {
  assert.deepEqual(keysOf(manifest.scene_actions).sort(), Object.values(SCENE_ACTIONS).sort());
  const index = await readFile(new URL('../index.js', import.meta.url), 'utf8');
  for (const name of Object.keys(SCENE_ACTIONS)) {
    assert.ok(
      index.includes(`gladys.onSceneAction(SCENE_ACTIONS.${name}`),
      `index.js registers ${name}`,
    );
  }
});

test('the widget has its content and action handlers', async () => {
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  const index = await readFile(new URL('../index.js', import.meta.url), 'utf8');
  assert.ok(index.includes('gladys.onWidgetGet(WIDGET_KEY'), 'index.js serves the content');
  assert.ok(index.includes('gladys.onWidgetAction(WIDGET_KEY'), 'index.js serves the buttons');
});

test('the scene filters offer exactly the values the events carry', () => {
  const optionsOf = (triggerKey, fieldKey) =>
    manifest.scene_triggers
      .find((trigger) => trigger.key === triggerKey)
      .fields.find((field) => field.key === fieldKey)
      .options.map((option) => option.value)
      .sort();
  assert.deepEqual(
    optionsOf(SCENE_TRIGGERS.AREA_STATUS_CHANGED, 'status'),
    Object.values(AREA_STATUS).sort(),
  );
  assert.deepEqual(
    optionsOf(SCENE_TRIGGERS.ZONE_CHANGED, 'status'),
    Object.values(ZONE_STATUS_CODES).sort(),
  );
  assert.deepEqual(
    optionsOf(SCENE_TRIGGERS.CONNECTION_CHANGED, 'state'),
    Object.values(CONNECTION_STATES).sort(),
  );
  assert.deepEqual(optionsOf(SCENE_TRIGGERS.USER_IDENTIFIED, 'method'), ['code', 'tag']);
});

test('every multi-language text of the manifest exists in English, French, German and Spanish', () => {
  // Walks the whole manifest: labels, descriptions, placeholders, options,
  // sections, triggers, actions, widgets.
  const missing = [];
  const walk = (node, path) => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (node === null || typeof node !== 'object') {
      return;
    }
    if (typeof node.en === 'string') {
      for (const lang of ['en', 'fr', 'de', 'es']) {
        if (typeof node[lang] !== 'string' || node[lang].trim() === '') {
          missing.push(`${path}.${lang}`);
        }
      }
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      walk(value, path ? `${path}.${key}` : key);
    }
  };
  walk(manifest, '');
  assert.deepEqual(missing, []);
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  for (const field of manifest.config_schema) {
    if (field.default !== undefined) {
      assert.equal(
        DEFAULT_CONFIG[field.key],
        field.default,
        `DEFAULT_CONFIG.${field.key} must match the manifest default`,
      );
    }
  }
});

test('section fields are purely presentational', () => {
  const sections = manifest.config_schema.filter((f) => f.type === 'section');
  assert.ok(sections.length > 0, 'the form opens with a section block');
  for (const section of sections) {
    // A section stores NO value: declaring `required`, `default` or
    // `placeholder` on it rejects the manifest, and its key must never leak
    // into the config the code manipulates.
    assert.equal(section.required, undefined, `section "${section.key}" must not be required`);
    assert.equal(section.default, undefined, `section "${section.key}" must not have a default`);
    assert.equal(
      section.placeholder,
      undefined,
      `section "${section.key}" must not have a placeholder`,
    );
    assert.ok(section.label?.en, `section "${section.key}" needs an English label`);
    assert.ok(
      !(section.key in DEFAULT_CONFIG),
      `section "${section.key}" stores no value and must not appear in DEFAULT_CONFIG`,
    );
    for (const link of section.links ?? []) {
      assert.match(link.url, /^https:\/\//, 'section links must be https');
    }
  }
});

test('dynamic selects declare a source and no static options', () => {
  for (const field of allFields.filter((f) => f.source !== undefined)) {
    assert.equal(field.source, 'devices', 'the only core-defined source in V1 is "devices"');
    assert.equal(
      field.options,
      undefined,
      `field "${field.key}": declaring source and options together rejects the manifest`,
    );
  }
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  // The Release workflow writes all three: a mismatch means one was edited by
  // hand, and Gladys would offer a version whose image is another one.
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(
    manifest.docker_image.endsWith(`:${manifest.version}`),
    `docker_image must be tagged :${manifest.version}, got "${manifest.docker_image}"`,
  );
});

test('the catalog description holds 10 to 100 characters per language', () => {
  // A store rule (the catalog card is short): a longer text rejects the
  // manifest.
  assert.ok(manifest.description.en, 'the description needs an English text');
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(
      text.length >= 10 && text.length <= 100,
      `description.${lang} has ${text.length} characters (10 to 100 allowed)`,
    );
  }
});

test('field placeholders are multi-language objects', () => {
  // Like `label` and `description`: a plain string rejects the manifest.
  const withPlaceholder = allFields.filter((f) => f.placeholder !== undefined);
  assert.ok(withPlaceholder.length > 0, 'the host field shows an example');
  for (const field of withPlaceholder) {
    assert.equal(typeof field.placeholder, 'object', `field "${field.key}": placeholder`);
    assert.ok(field.placeholder.en, `field "${field.key}": placeholder needs an English text`);
  }
});

test('every config field the code reads is declared in config_schema', () => {
  const keys = keysOf(manifest.config_schema);
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    assert.ok(keys.includes(key), `DEFAULT_CONFIG.${key} is not in config_schema`);
  }
});

test('the zones field documents every detector type the code knows', () => {
  const zones = manifest.config_schema.find((field) => field.key === 'zones');
  for (const [lang, text] of Object.entries(zones.description)) {
    for (const type of ZONE_TYPES) {
      assert.ok(text.includes(type), `zones.description.${lang} must mention "${type}"`);
    }
  }
});

test('the integration is local only', () => {
  // The panel is reached on the home network (ComIP / SmartCom): no cloud,
  // hence no "prefer the local connection" choice to read.
  assert.deepEqual(manifest.transports, ['local']);
});

test('the integration works in every country', () => {
  // Texecom panels are sold worldwide and the link is local: no `countries`.
  assert.equal(manifest.countries, undefined);
});

test('the catalog description exists in English, French, German and Spanish', () => {
  for (const lang of ['en', 'fr', 'de', 'es']) {
    assert.ok(manifest.description[lang], `description.${lang} is missing`);
  }
});

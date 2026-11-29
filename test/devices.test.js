import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { AREA_STATUS, buildDiscoveredDevices, statesForMessage } from '../src/devices/index.js';
import { nextAreaStatus } from '../src/devices/area.js';
import { normalizeConfig, ZONE_TYPES } from '../src/config.js';
import { parseMessage } from '../src/protocol.js';

const gladys = createFakeGladys();
const config = normalizeConfig({
  host: '192.168.1.50',
  areas: '1:House, 2:Garage',
  zones:
    '1:Front door:opening, 2:Hall:motion, 3:Kitchen:smoke, 4:Bathroom:leak, 5:Window:vibration',
});

const byName = (devices, name) => devices.find((device) => device.name === name);
const stateOf = (states, suffix) =>
  states.find((s) => s.device_feature_external_id.endsWith(`:${suffix}`));

test('one device per configured area and zone', () => {
  const devices = buildDiscoveredDevices(gladys, config);
  assert.deepEqual(
    devices.map((device) => device.name),
    ['House', 'Garage', 'Front door', 'Hall', 'Kitchen', 'Bathroom', 'Window'],
  );
});

test('Gladys accepts the discovery payload', async () => {
  // The fake checks the payload like the host API does: external_id prefix,
  // known category/type/unit, the NOT NULL feature columns. A refusal is a
  // 400 for the WHOLE list.
  const fresh = createFakeGladys();
  await fresh.publishDiscoveredDevices(buildDiscoveredDevices(fresh, config));
  assert.equal(fresh.fake.discoveredDevices.length, 7);
});

test('every feature carries the columns Gladys needs to create it', () => {
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name ?? feature.external_id}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min must be a finite number`);
      assert.ok(Number.isFinite(feature.max), `${where}: max must be a finite number`);
      assert.ok(feature.min <= feature.max, `${where}: min must not exceed max`);
      assert.equal(feature.read_only, true, `${where}: the panel is monitored only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('no device is polled: the panel pushes its events', () => {
  for (const device of buildDiscoveredDevices(gladys, config)) {
    assert.equal(device.poll_frequency, undefined, device.name);
  }
});

test('external ids come from the zone and area numbers, never from the names', () => {
  const renamed = normalizeConfig({ areas: '1:Home', zones: '2:Corridor:opening' });
  const before = buildDiscoveredDevices(gladys, config);
  const after = buildDiscoveredDevices(gladys, renamed);
  assert.equal(after[0].external_id, byName(before, 'House').external_id);
  assert.equal(after[0].external_id, 'ext:test-integration:area:1');
  assert.equal(after[1].external_id, byName(before, 'Hall').external_id);
  assert.equal(after[1].external_id, 'ext:test-integration:zone:2');
});

test('device and feature external ids are unique', () => {
  const devices = buildDiscoveredDevices(gladys, config);
  const deviceIds = devices.map((d) => d.external_id);
  const featureIds = devices.flatMap((d) => d.features.map((f) => f.external_id));
  assert.equal(new Set(deviceIds).size, deviceIds.length);
  assert.equal(new Set(featureIds).size, featureIds.length);
});

test('each detector type maps to its Gladys category', () => {
  const expected = {
    'Front door': DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
    Hall: DEVICE_FEATURE_CATEGORIES.MOTION_SENSOR,
    Kitchen: DEVICE_FEATURE_CATEGORIES.SMOKE_SENSOR,
    Bathroom: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
    Window: DEVICE_FEATURE_CATEGORIES.VIBRATION_SENSOR,
  };
  assert.equal(Object.keys(expected).length, ZONE_TYPES.length, 'every type is covered');
  const devices = buildDiscoveredDevices(gladys, config);
  for (const [name, category] of Object.entries(expected)) {
    const [state, tamper] = byName(devices, name).features;
    assert.equal(state.category, category, name);
    assert.equal(tamper.category, DEVICE_FEATURE_CATEGORIES.TAMPER);
    assert.equal(tamper.type, DEVICE_FEATURE_TYPES.TAMPER.BINARY);
  }
});

test('an area carries armed, alarm and status features', () => {
  const house = byName(buildDiscoveredDevices(gladys, config), 'House');
  assert.deepEqual(
    house.features.map((f) => f.external_id),
    [
      'ext:test-integration:area:1:armed',
      'ext:test-integration:area:1:alarm',
      'ext:test-integration:area:1:status',
    ],
  );
  const status = house.features[2];
  assert.equal(status.category, DEVICE_FEATURE_CATEGORIES.TEXT);
  assert.equal(status.min, 0);
  assert.equal(status.max, 0);
});

test('a motion zone is 1 while active, its tamper 1 on a tamper', () => {
  const areaStatuses = new Map();
  const active = statesForMessage(gladys, config, parseMessage('"Z0021'), areaStatuses);
  assert.equal(stateOf(active, 'zone:2:state').state, 1);
  assert.equal(stateOf(active, 'zone:2:tamper').state, 0);
  const secure = statesForMessage(gladys, config, parseMessage('"Z0020'), areaStatuses);
  assert.equal(stateOf(secure, 'zone:2:state').state, 0);
  const tamper = statesForMessage(gladys, config, parseMessage('"Z0022'), areaStatuses);
  assert.equal(stateOf(tamper, 'zone:2:state').state, 0);
  assert.equal(stateOf(tamper, 'zone:2:tamper').state, 1);
});

test('an opening zone reads 1 when closed (secure) and 0 when open (active)', () => {
  const areaStatuses = new Map();
  const open = statesForMessage(gladys, config, parseMessage('"Z0011'), areaStatuses);
  assert.equal(stateOf(open, 'zone:1:state').state, 0);
  const closed = statesForMessage(gladys, config, parseMessage('"Z0010'), areaStatuses);
  assert.equal(stateOf(closed, 'zone:1:state').state, 1);
});

test('events of zones and areas the user did not list are ignored', () => {
  const areaStatuses = new Map();
  assert.deepEqual(statesForMessage(gladys, config, parseMessage('"Z0091'), areaStatuses), []);
  assert.deepEqual(statesForMessage(gladys, config, parseMessage('"A0032'), areaStatuses), []);
  assert.deepEqual(statesForMessage(gladys, config, parseMessage('"U0012'), areaStatuses), []);
  assert.deepEqual(statesForMessage(gladys, config, null, areaStatuses), []);
  assert.equal(areaStatuses.size, 0);
});

test('an area follows the arming cycle', () => {
  const areaStatuses = new Map();
  const step = (line) => {
    const states = statesForMessage(gladys, config, parseMessage(line), areaStatuses);
    return {
      armed: stateOf(states, 'area:1:armed').state,
      alarm: stateOf(states, 'area:1:alarm').state,
      status: stateOf(states, 'area:1:status').text,
    };
  };
  assert.deepEqual(step('"X0010'), { armed: 0, alarm: 0, status: 'arming' });
  assert.deepEqual(step('"A0012'), { armed: 1, alarm: 0, status: 'armed' });
  assert.deepEqual(step('"E0010'), { armed: 1, alarm: 0, status: 'entry' });
  assert.deepEqual(step('"L0010'), { armed: 1, alarm: 1, status: 'alarm' });
  assert.deepEqual(step('"D0012'), { armed: 0, alarm: 0, status: 'disarmed' });
});

test('the ASTATUS answer updates every listed area', () => {
  const areaStatuses = new Map();
  const states = statesForMessage(gladys, config, parseMessage('"NYNN'), areaStatuses);
  assert.equal(stateOf(states, 'area:1:status').text, 'disarmed');
  assert.equal(stateOf(states, 'area:2:status').text, 'armed');
  assert.equal(stateOf(states, 'area:2:armed').state, 1);
});

test('an ASTATUS answer shorter than the area list leaves the others alone', () => {
  const areaStatuses = new Map();
  const states = statesForMessage(gladys, config, parseMessage('"Y'), areaStatuses);
  assert.equal(stateOf(states, 'area:1:status').text, 'armed');
  assert.equal(stateOf(states, 'area:2:status'), undefined);
});

test('ASTATUS keeps the finer status it agrees with and corrects the others', () => {
  const armed = { type: 'area-status', armed: true };
  const notArmed = { type: 'area-status', armed: false };
  assert.equal(nextAreaStatus(undefined, armed), AREA_STATUS.ARMED);
  assert.equal(nextAreaStatus(AREA_STATUS.ENTRY, armed), AREA_STATUS.ENTRY);
  assert.equal(nextAreaStatus(AREA_STATUS.ALARM, armed), AREA_STATUS.ALARM);
  assert.equal(nextAreaStatus(AREA_STATUS.ARMING, armed), AREA_STATUS.ARMED);
  assert.equal(nextAreaStatus(AREA_STATUS.DISARMED, armed), AREA_STATUS.ARMED);
  assert.equal(nextAreaStatus(undefined, notArmed), AREA_STATUS.DISARMED);
  assert.equal(nextAreaStatus(AREA_STATUS.ARMED, notArmed), AREA_STATUS.DISARMED);
  assert.equal(nextAreaStatus(AREA_STATUS.ENTRY, notArmed), AREA_STATUS.DISARMED);
  assert.equal(nextAreaStatus(AREA_STATUS.ARMING, notArmed), AREA_STATUS.ARMING);
  // A 24 h zone alarm in a disarmed area stays visible until "disarmed".
  assert.equal(nextAreaStatus(AREA_STATUS.ALARM, notArmed), AREA_STATUS.ALARM);
});

test('Gladys accepts the published states', async () => {
  const fresh = createFakeGladys();
  const areaStatuses = new Map();
  for (const line of ['"Z0011', '"A0012', '"NY']) {
    await fresh.publishStates(statesForMessage(fresh, config, parseMessage(line), areaStatuses));
  }
  assert.equal(fresh.fake.lastState('ext:test-integration:zone:1:state'), 0);
  assert.equal(fresh.fake.lastState('ext:test-integration:area:2:armed'), 1);
});

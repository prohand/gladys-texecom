import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../src/config.js';
import { statesForMessage } from '../src/devices/index.js';
import { parseMessage } from '../src/protocol.js';
import { connectionEvent, sceneEventsForMessage, SCENE_TRIGGERS } from '../src/scenes.js';

const gladys = createFakeGladys();
const config = normalizeConfig({
  host: '192.168.1.50',
  areas: '1:House, 2:Garage',
  zones: '1:Front door:opening, 2:Hall:motion',
});

// Applies lines like the panel does: states first, then the scene events.
function feeder() {
  const areas = new Map();
  const zones = new Map();
  return (line) => {
    const message = parseMessage(line);
    const before = new Map(areas);
    statesForMessage(gladys, config, message, areas);
    return sceneEventsForMessage(gladys, config, message, { before, after: areas, zones });
  };
}

test('an area event fires the status change with the user who did it', () => {
  const feed = feeder();
  assert.deepEqual(feed('"A0012'), [
    {
      key: SCENE_TRIGGERS.AREA_STATUS_CHANGED,
      data: {
        area: 'ext:test-integration:area:1',
        area_number: 1,
        area_name: 'House',
        status: 'armed',
        previous_status: null,
        user: 2,
      },
    },
  ]);
  const [disarmed] = feed('"D0013');
  assert.equal(disarmed.data.status, 'disarmed');
  assert.equal(disarmed.data.previous_status, 'armed');
  assert.equal(disarmed.data.user, 3);
});

test('an alarm fires both the status change and the alarm trigger', () => {
  const feed = feeder();
  feed('"A0012');
  const events = feed('"L001');
  assert.deepEqual(
    events.map((event) => event.key),
    [SCENE_TRIGGERS.AREA_STATUS_CHANGED, SCENE_TRIGGERS.ALARM_TRIGGERED],
  );
  assert.deepEqual(events[1].data, {
    area: 'ext:test-integration:area:1',
    area_number: 1,
    area_name: 'House',
  });
  // The panel repeating itself is no new event.
  assert.deepEqual(feed('"L001'), []);
});

test('the first ASTATUS answer fires nothing, a later change does', () => {
  const feed = feeder();
  assert.deepEqual(feed('"NY'), [], 'the startup state is no news');
  assert.deepEqual(feed('"NY'), [], 'the keepalive repeats itself');
  const events = feed('"YY');
  assert.equal(events.length, 1);
  assert.equal(events[0].data.area_name, 'House');
  assert.equal(events[0].data.status, 'armed');
  assert.equal(events[0].data.previous_status, 'disarmed');
  assert.equal(events[0].data.user, null);
});

test('a zone fires on every change, with its name, type and status', () => {
  const feed = feeder();
  assert.deepEqual(feed('"Z0011'), [
    {
      key: SCENE_TRIGGERS.ZONE_CHANGED,
      data: {
        zone: 'ext:test-integration:zone:1',
        zone_number: 1,
        zone_name: 'Front door',
        zone_type: 'opening',
        status: 'active',
        previous_status: null,
      },
    },
  ]);
  assert.deepEqual(feed('"Z0011'), [], 'same status twice: one event');
  const [tamper] = feed('"Z0012');
  assert.equal(tamper.data.status, 'tamper');
  assert.equal(tamper.data.previous_status, 'active');
});

test('zones and areas the user did not list fire nothing', () => {
  const feed = feeder();
  assert.deepEqual(feed('"Z0091'), []);
  assert.deepEqual(feed('"A0032'), []);
  assert.deepEqual(feed('"  Welcome Back'), []);
});

test('a code or a tag fires the user trigger', () => {
  const feed = feeder();
  assert.deepEqual(feed('"U0012'), [
    { key: SCENE_TRIGGERS.USER_IDENTIFIED, data: { user: 1, method: 'code' } },
  ]);
  assert.deepEqual(feed('"T0050')[0].data, { user: 5, method: 'tag' });
});

test('the connection event carries the state and the module address', () => {
  assert.deepEqual(connectionEvent(false, config), {
    key: SCENE_TRIGGERS.CONNECTION_CHANGED,
    data: { state: 'disconnected', host: '192.168.1.50' },
  });
  assert.equal(connectionEvent(true, config).data.state, 'connected');
});

test('Gladys accepts every scene event', async () => {
  const fresh = createFakeGladys();
  const feed = feeder();
  const events = [
    ...['"A0012', '"L001', '"Z0021', '"U0012'].flatMap(feed),
    connectionEvent(false, config),
  ];
  for (const { key, data } of events) {
    await fresh.publishSceneEvent(key, data);
  }
  assert.equal(fresh.fake.sceneEvents.length, events.length);
});

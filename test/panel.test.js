import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { TexecomClient } from '../src/client.js';
import { normalizeConfig } from '../src/config.js';
import { createPanel, TEST_ANSWER_TIMEOUT_MS, TEST_CONNECT_TIMEOUT_MS } from '../src/panel.js';
import { SCENE_ACTIONS, SCENE_TRIGGERS } from '../src/scenes.js';
import { WIDGET_KEY } from '../src/widget.js';
import { fakeConnector, flush } from './helpers.js';

const CONFIG = {
  host: '192.168.1.50',
  port: 10001,
  areas: '1:House',
  zones: '1:Front door:opening, 2:Hall:motion',
};

function setup() {
  const gladys = createFakeGladys();
  const connector = fakeConnector();
  const clients = [];
  const panel = createPanel(gladys, {
    createClient: (options) => {
      const client = new TexecomClient({ ...options, connect: connector.connect });
      clients.push(client);
      return client;
    },
  });
  return { gladys, connector, clients, panel };
}

test('without a host, the panel asks for one and opens nothing', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig({}));
  assert.equal(connector.sockets.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /IP address/);
  assert.ok(gladys.fake.connectionStatus.message.fr);
  const message = await panel.testConnection();
  assert.match(message.en, /IP address/);
});

test('the connection status follows the panel link', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  await flush();
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.ok(panel.connected);

  connector.last().destroy();
  await flush();
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /192\.168\.1\.50:10001/);
  panel.stop();
});

test('panel events become Gladys states', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  socket.receive('"Z0021\r\n"Z0011\r\n"A0012\r\n"  Welcome Back\r\n');
  await panel.idle();
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:2:state'), 1);
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:1:state'), 0, 'door open');
  assert.equal(gladys.fake.lastState('ext:test-integration:area:1:armed'), 1);
  assert.equal(gladys.fake.lastState('ext:test-integration:area:1:status'), 'armed');
  panel.stop();
});

test('an unchanged value is not published again', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  socket.receive('"Y\r\n');
  await panel.idle();
  const count = gladys.fake.states.length;
  // The keepalive ASTATUS answers the same thing every minute.
  socket.receive('"Y\r\n"Y\r\n');
  await panel.idle();
  assert.equal(gladys.fake.states.length, count);
  panel.stop();
});

test('a publication failure does not stop the next events', async (t) => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  const original = gladys.publishChangedStates.bind(gladys);
  const mock = t.mock.method(gladys, 'publishChangedStates', async () => {
    throw new Error('rate limited');
  });
  socket.receive('"Z0021\r\n');
  await panel.idle();
  mock.mock.mockImplementation(original);
  socket.receive('"Z0020\r\n');
  await panel.idle();
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:2:state'), 0);
  panel.stop();
});

test('a new zone list keeps the connection, a new host reopens it', async () => {
  const { connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  await panel.configure(normalizeConfig({ ...CONFIG, zones: '3:Garage' }));
  assert.equal(connector.sockets.length, 1, 'same host and port: same connection');
  assert.deepEqual(connector.last().written, ['ASTATUS\r\n', 'ASTATUS\r\n'], 'areas refreshed');

  await panel.configure(normalizeConfig({ ...CONFIG, host: '192.168.1.51' }));
  await flush();
  assert.equal(connector.sockets.length, 2);
  assert.ok(connector.sockets[0].destroyed, 'the old connection is closed');
  assert.equal(connector.last().options.host, '192.168.1.51');
  panel.stop();
});

test('a zone event uses the latest zone list', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  await panel.configure(normalizeConfig({ ...CONFIG, zones: '3:Garage:opening' }));
  connector.last().receive('"Z0031\r\n"Z0021\r\n');
  await panel.idle();
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:3:state'), 0);
  assert.equal(gladys.fake.lastState('ext:test-integration:zone:2:state'), undefined);
  panel.stop();
});

test('the test action reports the armed areas', async () => {
  const { gladys, connector, panel } = setup();
  gladys.onAction('test_connection', () => panel.testConnection());
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  const pending = gladys.fake.action('test_connection');
  await flush();
  assert.equal(socket.written.at(-1), 'ASTATUS\r\n');
  socket.receive('"NYNY\r\n');
  const ack = await pending;
  assert.equal(ack.success, true);
  assert.match(ack.data.message.en, /Armed areas: 2, 4/);
  assert.match(ack.data.message.fr, /Secteurs armés : 2, 4/);
  panel.stop();
});

test('the test action waits for the connection', async () => {
  const { connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const pending = panel.testConnection();
  connector.last().accept();
  await flush();
  connector.last().receive('"N\r\n');
  const message = await pending;
  assert.match(message.en, /Armed areas: none/);
  assert.match(message.fr, /aucun/);
  panel.stop();
});

test('the test action explains a missing connection', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const pending = panel.testConnection();
  t.mock.timers.tick(TEST_CONNECT_TIMEOUT_MS);
  const message = await pending;
  assert.match(message.en, /No connection to 192\.168\.1\.50:10001/);
  assert.ok(message.fr);
  panel.stop();
});

test('the test action explains a panel that does not answer', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  const pending = panel.testConnection();
  connector.last().receive('"Z0011\r\n');
  t.mock.timers.tick(TEST_ANSWER_TIMEOUT_MS);
  const message = await pending;
  assert.match(message.en, /Crestron System/);
  assert.match(message.fr, /Crestron System/);
  panel.stop();
});

test('stop() closes the panel link', async () => {
  const { connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  panel.stop();
  await flush();
  assert.ok(connector.last().destroyed);
  assert.equal(panel.connected, false);
});

// --- Scenes and dashboard ------------------------------------------------------

// Registers the scene and widget handlers like index.js does.
function setupWithHandlers() {
  const context = setup();
  const { gladys, panel } = context;
  gladys.onSceneAction(SCENE_ACTIONS.REFRESH_STATUS, (fields) => panel.refreshStatus(fields));
  gladys.onWidgetGet(WIDGET_KEY, ({ language }) => panel.widgetContent(language));
  gladys.onWidgetAction(WIDGET_KEY, () => panel.refreshFromWidget());
  return context;
}

test('panel events fire the scene triggers and nudge the widget', async () => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  socket.receive('"N\r\n');
  await panel.idle();
  assert.deepEqual(gladys.fake.sceneEvents, [], 'the startup state fires nothing');
  const refreshes = gladys.fake.widgetRefreshes.length;

  socket.receive('"Z0021\r\n"A0012\r\n"L001\r\n"U0012\r\n');
  await panel.idle();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.key),
    [
      SCENE_TRIGGERS.ZONE_CHANGED,
      SCENE_TRIGGERS.AREA_STATUS_CHANGED,
      SCENE_TRIGGERS.AREA_STATUS_CHANGED,
      SCENE_TRIGGERS.ALARM_TRIGGERED,
      SCENE_TRIGGERS.USER_IDENTIFIED,
    ],
  );
  assert.equal(gladys.fake.sceneEvents[0].data.zone_name, 'Hall');
  assert.equal(gladys.fake.sceneEvents[3].data.area, 'ext:test-integration:area:1');
  assert.ok(gladys.fake.widgetRefreshes.length > refreshes);
  assert.ok(gladys.fake.widgetRefreshes.every((key) => key === WIDGET_KEY));
  panel.stop();
});

test('a lost and restored link fires one event per transition', async () => {
  const { gladys, connector, clients, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  connector.last().accept();
  await panel.idle();
  assert.deepEqual(gladys.fake.sceneEvents, [], 'the first connection is no news');

  connector.last().destroy();
  await flush();
  await panel.idle();
  // A failed reconnection reports "disconnected" again.
  clients[0].emit('disconnected');
  await panel.idle();
  clients[0].emit('connected');
  await panel.idle();
  assert.deepEqual(
    gladys.fake.sceneEvents.map((event) => event.data),
    [
      { state: 'disconnected', host: '192.168.1.50' },
      { state: 'connected', host: '192.168.1.50' },
    ],
  );
  assert.ok(
    gladys.fake.sceneEvents.every((event) => event.key === SCENE_TRIGGERS.CONNECTION_CHANGED),
  );
  panel.stop();
});

test('a scene event failure does not stop the next events', async (t) => {
  const { gladys, connector, panel } = setup();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  const original = gladys.publishSceneEvent.bind(gladys);
  const mock = t.mock.method(gladys, 'publishSceneEvent', async () => {
    throw new Error('429');
  });
  socket.receive('"Z0021\r\n');
  await panel.idle();
  mock.mock.mockImplementation(original);
  socket.receive('"Z0020\r\n');
  await panel.idle();
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].data.status, 'secure');
  panel.stop();
});

test('the refresh_status scene action asks the panel and returns the outputs', async () => {
  const { gladys, connector, panel } = setupWithHandlers();
  await panel.configure(normalizeConfig({ ...CONFIG, areas: '1:House, 2:Garage' }));
  const socket = connector.last();
  socket.accept();
  socket.receive('"L001\r\n');
  await panel.idle();
  const pending = gladys.fake.sceneAction(SCENE_ACTIONS.REFRESH_STATUS, {
    area: 'ext:test-integration:area:2',
  });
  await flush();
  assert.equal(socket.written.at(-1), 'ASTATUS\r\n');
  socket.receive('"YY\r\n');
  const ack = await pending;
  assert.equal(ack.success, true);
  assert.deepEqual(ack.data.outputs, {
    connected: true,
    armed_count: 2,
    armed_areas: 'House, Garage',
    alarm: true,
    alarm_areas: 'House',
    area_status: 'armed',
  });
  panel.stop();
});

test('refresh_status reports a panel that does not answer, without failing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { gladys, panel } = setupWithHandlers();
  await panel.configure(normalizeConfig(CONFIG));
  const ack = await gladys.fake.sceneAction(SCENE_ACTIONS.REFRESH_STATUS, {});
  assert.equal(ack.success, true);
  assert.equal(ack.data.outputs.connected, false);
  assert.equal(ack.data.outputs.area_status, '');
  panel.stop();
});

test('refresh_status fails on an unknown area or without configuration', async () => {
  const { gladys, connector, panel } = setupWithHandlers();
  await panel.configure(normalizeConfig({}));
  const unconfigured = await gladys.fake.sceneAction(SCENE_ACTIONS.REFRESH_STATUS, {});
  assert.equal(unconfigured.success, false);
  assert.match(unconfigured.error, /IP address/);

  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  const pending = gladys.fake.sceneAction(SCENE_ACTIONS.REFRESH_STATUS, {
    area: 'ext:test-integration:zone:1',
  });
  await flush();
  socket.receive('"N\r\n');
  const ack = await pending;
  assert.equal(ack.success, false);
  assert.match(ack.error, /not an area/);
  panel.stop();
});

test('the widget is filled from what the panel reported', async () => {
  const { gladys, connector, panel } = setupWithHandlers();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  socket.receive('"Z0011\r\n"A0012\r\n');
  await panel.idle();
  const ack = await gladys.fake.widgetGet(WIDGET_KEY, { language: 'fr' });
  assert.equal(ack.success, true);
  const { components } = ack.data.content;
  const status = components.find((c) => c.type === 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Centrale', 'Connectée'],
      ['House', 'Armé'],
    ],
  );
  const body = components.find((c) => c.type === 'text');
  assert.equal(body.text, 'Actives : Front door');
  panel.stop();
});

test('the widget refresh button asks the panel and answers with a toast', async () => {
  const { gladys, connector, panel } = setupWithHandlers();
  await panel.configure(normalizeConfig(CONFIG));
  const socket = connector.last();
  socket.accept();
  const pending = gladys.fake.widgetAction(WIDGET_KEY, 'refresh');
  await flush();
  assert.equal(socket.written.at(-1), 'ASTATUS\r\n');
  socket.receive('"Y\r\n');
  const ack = await pending;
  assert.equal(ack.success, true);
  assert.equal(ack.data.message.en, 'Area statuses refreshed.');
  assert.ok(ack.data.message.es);
  panel.stop();
});

test('panel messages exist in English, French, German and Spanish', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { gladys, panel } = setup();
  await panel.configure(normalizeConfig({}));
  await panel.configure(normalizeConfig(CONFIG));
  const pending = panel.testConnection();
  t.mock.timers.tick(TEST_CONNECT_TIMEOUT_MS);
  const messages = [...gladys.fake.connectionStatuses.map((s) => s.message), await pending];
  for (const message of messages.filter(Boolean)) {
    assert.deepEqual(Object.keys(message).sort(), ['de', 'en', 'es', 'fr']);
  }
  panel.stop();
});

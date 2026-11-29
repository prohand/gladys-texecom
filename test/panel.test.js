import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { TexecomClient } from '../src/client.js';
import { normalizeConfig } from '../src/config.js';
import { createPanel, TEST_ANSWER_TIMEOUT_MS, TEST_CONNECT_TIMEOUT_MS } from '../src/panel.js';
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

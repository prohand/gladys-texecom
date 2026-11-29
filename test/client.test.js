import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECT_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  KEEPALIVE_INTERVAL_MS,
  RECONNECT_BASE_DELAY_MS,
  RECONNECT_MAX_DELAY_MS,
  TexecomClient,
} from '../src/client.js';
import { fakeConnector, flush } from './helpers.js';

function createClient() {
  const connector = fakeConnector();
  const client = new TexecomClient({ host: '192.168.1.50', port: 10001, ...connector });
  return { client, connector };
}

test('the client connects to the configured host and asks the area status', () => {
  const { client, connector } = createClient();
  let connected = false;
  client.on('connected', () => {
    connected = true;
  });
  client.start();
  const socket = connector.last();
  assert.deepEqual(socket.options, { host: '192.168.1.50', port: 10001 });
  assert.equal(socket.timeout, IDLE_TIMEOUT_MS, 'an idle connection is dropped');
  socket.accept();
  assert.ok(connected && client.connected);
  assert.deepEqual(socket.written, ['ASTATUS\r\n']);
  client.stop();
});

test('start() twice opens a single connection', () => {
  const { client, connector } = createClient();
  client.start();
  client.start();
  assert.equal(connector.sockets.length, 1);
  client.stop();
});

test('lines are split on CR/LF, even across chunks, and blank lines skipped', () => {
  const { client, connector } = createClient();
  const lines = [];
  client.on('line', (line) => lines.push(line));
  client.start();
  const socket = connector.last();
  socket.accept();
  socket.receive('"Z0011\r\n"A0');
  socket.receive('012\r\n\r\n"YN\0');
  socket.receive('"D00');
  assert.deepEqual(lines, ['"Z0011', '"A0012', '"YN']);
  client.stop();
});

test('an endless line is dropped instead of filling the memory', () => {
  const { client, connector } = createClient();
  const lines = [];
  client.on('line', (line) => lines.push(line));
  client.start();
  const socket = connector.last();
  socket.accept();
  socket.receive('x'.repeat(5000));
  socket.receive('\r\n"Z0011\r\n');
  assert.deepEqual(lines, ['"Z0011']);
  client.stop();
});

test('the area status is asked again every minute', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { client, connector } = createClient();
  client.start();
  const socket = connector.last();
  socket.accept();
  t.mock.timers.tick(KEEPALIVE_INTERVAL_MS);
  t.mock.timers.tick(KEEPALIVE_INTERVAL_MS);
  assert.equal(socket.written.length, 3);
  client.stop();
});

test('send() is refused while not connected', () => {
  const { client, connector } = createClient();
  assert.equal(client.send('ASTATUS'), false);
  client.start();
  assert.equal(client.send('ASTATUS'), false, 'not before the connect event');
  assert.deepEqual(connector.last().written, []);
  client.stop();
});

test('a lost connection is reported and reopened with a growing delay', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { client, connector } = createClient();
  const errors = [];
  client.on('disconnected', (err) => errors.push(err));
  client.start();
  connector.last().accept();

  connector.last().emit('error', new Error('ECONNRESET'));
  connector.last().destroy();
  await flush();
  assert.equal(client.connected, false);
  assert.equal(errors.at(-1).message, 'ECONNRESET');

  t.mock.timers.tick(RECONNECT_BASE_DELAY_MS - 1);
  assert.equal(connector.sockets.length, 1, 'not before the delay');
  t.mock.timers.tick(1);
  assert.equal(connector.sockets.length, 2, 'reopened after 2 s');

  // The second attempt fails too: the delay doubles.
  connector.last().destroy();
  await flush();
  t.mock.timers.tick(RECONNECT_BASE_DELAY_MS * 2 - 1);
  assert.equal(connector.sockets.length, 2);
  t.mock.timers.tick(1);
  assert.equal(connector.sockets.length, 3);

  // A successful connection resets the backoff.
  connector.last().accept();
  connector.last().destroy();
  await flush();
  t.mock.timers.tick(RECONNECT_BASE_DELAY_MS);
  assert.equal(connector.sockets.length, 4);
  client.stop();
});

test('the reconnection delay is capped at one minute', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { client, connector } = createClient();
  client.start();
  for (let i = 0; i < 10; i += 1) {
    connector.last().destroy();
    await flush();
    t.mock.timers.tick(RECONNECT_MAX_DELAY_MS);
  }
  assert.equal(connector.sockets.length, 11, 'one attempt per minute at most');
  client.stop();
});

test('a connection attempt that hangs is aborted', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { client, connector } = createClient();
  const errors = [];
  client.on('disconnected', (err) => errors.push(err));
  client.start();
  t.mock.timers.tick(CONNECT_TIMEOUT_MS);
  await flush();
  assert.ok(connector.sockets[0].destroyed);
  assert.match(errors[0].message, /timed out/);
  client.stop();
});

test('a silent connection is dropped on the idle timeout', async () => {
  const { client, connector } = createClient();
  const errors = [];
  client.on('disconnected', (err) => errors.push(err));
  client.start();
  connector.last().accept();
  connector.last().emit('timeout');
  await flush();
  assert.match(errors[0].message, /no data/);
  client.stop();
});

test('stop() closes the connection for good', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { client, connector } = createClient();
  let disconnections = 0;
  client.on('disconnected', () => {
    disconnections += 1;
  });
  client.start();
  connector.last().accept();
  client.stop();
  await flush();
  t.mock.timers.tick(RECONNECT_MAX_DELAY_MS * 2);
  assert.ok(connector.sockets[0].destroyed);
  assert.equal(connector.sockets.length, 1, 'no reconnection after stop()');
  assert.equal(disconnections, 0, 'a wanted stop is not a lost connection');
  assert.equal(client.connected, false);
});

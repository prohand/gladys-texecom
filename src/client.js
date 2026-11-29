// -----------------------------------------------------------------------------
// TCP client of the panel: one persistent connection to the ComIP / SmartCom
// module, split into lines, with automatic reconnection.
//
// A ComIP serves a single client at a time: the integration keeps ONE
// connection open for its whole life and never opens a second one (the
// "Test the connection" action reuses it, see src/panel.js).
//
// Events:
//   'connected'               the TCP connection is up
//   'disconnected' (error?)   the connection dropped (a reconnection follows)
//   'line'         (line)     one line received from the panel
// -----------------------------------------------------------------------------

import { EventEmitter } from 'node:events';
import net from 'node:net';
import { createLogger } from '@gladysassistant/integration-sdk';
import { COMMANDS, LINE_SEPARATOR, encodeCommand } from './protocol.js';

const logger = createLogger({ name: 'texecom-client' });

// The panel only talks when something happens: ASTATUS every minute keeps the
// area states fresh and proves the link is alive. Without any byte for three
// minutes the connection is considered dead (a module rebooted behind a NAT
// never sends its FIN).
export const KEEPALIVE_INTERVAL_MS = 60 * 1000;
export const IDLE_TIMEOUT_MS = 3 * 60 * 1000;
export const CONNECT_TIMEOUT_MS = 10 * 1000;
export const RECONNECT_BASE_DELAY_MS = 2 * 1000;
export const RECONNECT_MAX_DELAY_MS = 60 * 1000;

// A line longer than this is garbage (wrong port, another protocol): drop it
// instead of growing the buffer forever.
const MAX_LINE_LENGTH = 1024;

export class TexecomClient extends EventEmitter {
  /**
   * @param {{ host: string, port: number, connect?: Function }} options
   *   `connect` defaults to `net.createConnection`; the tests pass a fake socket.
   */
  constructor({ host, port, connect = net.createConnection }) {
    super();
    this.host = host;
    this.port = port;
    this.connectFn = connect;
    this.connected = false;
    this.socket = null;
    this.buffer = '';
    this.stopped = true;
    this.attempts = 0;
    this.lastError = null;
    this.reconnectTimer = null;
    this.keepaliveTimer = null;
    this.connectTimer = null;
  }

  /** Open the connection; reconnects by itself until stop(). */
  start() {
    if (!this.stopped) {
      return;
    }
    this.stopped = false;
    this.open();
  }

  /** Close the connection for good. */
  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.teardown();
  }

  /**
   * Send a command to the panel. Returns `false` when not connected: the
   * callers treat a lost command as a missed refresh, never as a crash.
   */
  send(command) {
    if (!this.connected || !this.socket) {
      return false;
    }
    this.socket.write(encodeCommand(command), 'latin1');
    return true;
  }

  open() {
    logger.info(`Connecting to the panel at ${this.host}:${this.port}`);
    this.lastError = null;
    this.buffer = '';
    const socket = this.connectFn({ host: this.host, port: this.port });
    this.socket = socket;
    socket.setEncoding?.('latin1');
    socket.setNoDelay?.(true);
    socket.setTimeout?.(IDLE_TIMEOUT_MS);

    // net only times out an idle connection, not a connection attempt that
    // hangs (host down, packets dropped): bound the attempt ourselves.
    this.connectTimer = setTimeout(() => {
      this.lastError = new Error(`connection timed out after ${CONNECT_TIMEOUT_MS / 1000} s`);
      socket.destroy();
    }, CONNECT_TIMEOUT_MS);

    socket.on('connect', () => this.onConnect(socket));
    socket.on('data', (chunk) => this.onData(chunk));
    socket.on('timeout', () => {
      this.lastError = new Error('no data from the panel');
      socket.destroy();
    });
    socket.on('error', (err) => {
      this.lastError = err;
    });
    socket.on('close', () => this.onClose(socket));
  }

  onConnect(socket) {
    if (socket !== this.socket) {
      return;
    }
    clearTimeout(this.connectTimer);
    this.connected = true;
    this.attempts = 0;
    logger.info('Connected to the panel');
    this.emit('connected');
    this.send(COMMANDS.AREA_STATUS);
    this.keepaliveTimer = setInterval(() => this.send(COMMANDS.AREA_STATUS), KEEPALIVE_INTERVAL_MS);
  }

  onData(chunk) {
    this.buffer += typeof chunk === 'string' ? chunk : chunk.toString('latin1');
    const lines = this.buffer.split(LINE_SEPARATOR);
    this.buffer = lines.pop();
    if (this.buffer.length > MAX_LINE_LENGTH) {
      this.buffer = '';
    }
    for (const line of lines) {
      if (line.trim() !== '') {
        this.emit('line', line);
      }
    }
  }

  onClose(socket) {
    if (socket !== this.socket) {
      return;
    }
    const wasConnected = this.connected;
    this.teardown();
    if (wasConnected || this.attempts === 0) {
      logger.warn(
        `Connection to the panel lost${this.lastError ? `: ${this.lastError.message}` : ''}`,
      );
    }
    this.emit('disconnected', this.lastError);
    if (!this.stopped) {
      this.scheduleReconnect();
    }
  }

  teardown() {
    clearTimeout(this.connectTimer);
    clearInterval(this.keepaliveTimer);
    this.connectTimer = null;
    this.keepaliveTimer = null;
    this.connected = false;
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.removeAllListeners?.('data');
      socket.destroy();
    }
  }

  // Exponential backoff, 2 s doubling up to one minute.
  scheduleReconnect() {
    const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** this.attempts, RECONNECT_MAX_DELAY_MS);
    this.attempts += 1;
    logger.debug(`Reconnecting to the panel in ${delay / 1000} s`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.stopped) {
        this.open();
      }
    }, delay);
  }
}

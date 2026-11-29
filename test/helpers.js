// Test doubles for the TCP side: no test opens a real socket.

import { EventEmitter } from 'node:events';

// The subset of net.Socket that src/client.js uses.
export class FakeSocket extends EventEmitter {
  constructor(options) {
    super();
    this.options = options;
    this.written = [];
    this.destroyed = false;
  }

  setEncoding() {}

  setNoDelay() {}

  setTimeout(ms) {
    this.timeout = ms;
  }

  write(data) {
    this.written.push(data);
    return true;
  }

  destroy() {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    // net emits 'close' asynchronously after a destroy.
    queueMicrotask(() => this.emit('close'));
  }

  // Helpers for the tests.
  accept() {
    this.emit('connect');
  }

  receive(text) {
    this.emit('data', Buffer.from(text, 'latin1'));
  }
}

// A `connect` function recording every socket it opens.
export function fakeConnector() {
  const sockets = [];
  const connect = (options) => {
    const socket = new FakeSocket(options);
    sockets.push(socket);
    return socket;
  };
  return { connect, sockets, last: () => sockets.at(-1) };
}

// Let the microtasks (socket close, promise chains) run.
export function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

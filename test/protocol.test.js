import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeCommand, parseMessage } from '../src/protocol.js';

test('a zone message gives the zone number and its status', () => {
  assert.deepEqual(parseMessage('"Z0091'), { type: 'zone', zone: 9, status: 1 });
  assert.deepEqual(parseMessage('"Z1200'), { type: 'zone', zone: 120, status: 0 });
  assert.deepEqual(parseMessage('"Z0032'), { type: 'zone', zone: 3, status: 2 });
});

test('a zone status the protocol does not define is dropped', () => {
  assert.equal(parseMessage('"Z0097'), null);
});

test('area messages give the area, the event and the user', () => {
  assert.deepEqual(parseMessage('"A0012'), { type: 'area', area: 1, event: 'armed', user: 2 });
  assert.deepEqual(parseMessage('"D00210'), { type: 'area', area: 2, event: 'disarmed', user: 10 });
  assert.deepEqual(parseMessage('"X0010'), { type: 'area', area: 1, event: 'arming', user: 0 });
  assert.deepEqual(parseMessage('"E0010'), { type: 'area', area: 1, event: 'entry', user: 0 });
  assert.deepEqual(parseMessage('"L003'), { type: 'area', area: 3, event: 'alarm', user: null });
});

test('user logins are decoded', () => {
  assert.deepEqual(parseMessage('"U0012'), { type: 'user', user: 1, method: 'code' });
  assert.deepEqual(parseMessage('"T0050'), { type: 'user', user: 5, method: 'tag' });
});

test('the ASTATUS answer gives one armed flag per area', () => {
  assert.deepEqual(parseMessage('"YNNY'), {
    type: 'area-status',
    armed: [true, false, false, true],
  });
  assert.deepEqual(parseMessage('"NNNNN'), {
    type: 'area-status',
    armed: [false, false, false, false, false],
  });
});

test('keypad screen text and garbage are ignored', () => {
  for (const line of [
    '"Area FULL ARMED',
    '"  Welcome Back',
    '"Night',
    '"Do you want to  Arm System?',
    'OK',
    '',
    undefined,
  ]) {
    assert.equal(parseMessage(line), null, JSON.stringify(line));
  }
});

test('surrounding whitespace is tolerated', () => {
  assert.deepEqual(parseMessage('  "Z0011 '), { type: 'zone', zone: 1, status: 1 });
});

test('commands end with CR/LF', () => {
  assert.equal(encodeCommand('ASTATUS'), 'ASTATUS\r\n');
});

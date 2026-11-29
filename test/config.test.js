import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, parseAreas, parseZones, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  const config = normalizeConfig();
  assert.equal(config.host, DEFAULT_CONFIG.host);
  assert.equal(config.port, DEFAULT_CONFIG.port);
  assert.deepEqual(config.areaList, [{ number: 1, name: 'Area 1' }]);
  assert.deepEqual(config.zoneList, []);
});

test('normalizeConfig trims the host and coerces a port typed as text', () => {
  const config = normalizeConfig({ host: ' 192.168.1.50 ', port: '10002' });
  assert.equal(config.host, '192.168.1.50');
  assert.equal(config.port, 10002);
});

test('normalizeConfig falls back to the factory port for an invalid one', () => {
  for (const port of ['abc', 0, 70000, 12.5]) {
    assert.equal(normalizeConfig({ port }).port, 10001, `port ${port}`);
  }
});

test('parseZones reads number, name and type', () => {
  assert.deepEqual(parseZones('1:Front door:opening, 2:Hall:motion; 3:Kitchen:smoke'), [
    { number: 1, name: 'Front door', type: 'opening' },
    { number: 2, name: 'Hall', type: 'motion' },
    { number: 3, name: 'Kitchen', type: 'smoke' },
  ]);
});

test('parseZones fills a missing name or type', () => {
  assert.deepEqual(parseZones('4\n5:Garage\n6:leak'), [
    { number: 4, name: 'Zone 4', type: 'motion' },
    { number: 5, name: 'Garage', type: 'motion' },
    { number: 6, name: 'Zone 6', type: 'leak' },
  ]);
});

test('parseZones is case-insensitive on the type and keeps colons in names', () => {
  assert.deepEqual(parseZones('7:Shed: back door:OPENING'), [
    { number: 7, name: 'Shed: back door', type: 'opening' },
  ]);
});

test('parseZones drops invalid numbers and duplicates', () => {
  assert.deepEqual(parseZones('0:Bad, x:Bad, 641:Bad, 2:First, 2:Second, ,'), [
    { number: 2, name: 'First', type: 'motion' },
  ]);
});

test('parseAreas reads number and name', () => {
  assert.deepEqual(parseAreas('1:House, 2:Garage, 3'), [
    { number: 1, name: 'House' },
    { number: 2, name: 'Garage' },
    { number: 3, name: 'Area 3' },
  ]);
  assert.deepEqual(parseAreas('65, 0, nope'), []);
});

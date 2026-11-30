import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { AREA_STATUS } from '../src/devices/index.js';
import { ZONE_STATUS } from '../src/protocol.js';
import { areaStatusLabel, buildWidgetContent, LANGUAGES, pick } from '../src/widget.js';

const SNAPSHOT = {
  configured: true,
  connected: true,
  areas: [
    { number: 1, name: 'House', status: AREA_STATUS.ARMED },
    { number: 2, name: 'Garage', status: AREA_STATUS.DISARMED },
    { number: 3, name: 'Shed', status: undefined },
  ],
  zones: [
    { number: 1, name: 'Front door', status: ZONE_STATUS.ACTIVE },
    { number: 2, name: 'Hall', status: ZONE_STATUS.TAMPER },
    { number: 3, name: 'Kitchen', status: ZONE_STATUS.SECURE },
    { number: 4, name: 'Loft', status: undefined },
  ],
};

const byType = (content, type) => content.components.filter((c) => c.type === type);

test('the widget shows the link, the areas, the zone counts and a refresh button', () => {
  const content = buildWidgetContent(SNAPSHOT, 'en');
  assert.deepEqual(validateWidgetContent(content), []);
  const [armed, active, tampers] = byType(content, 'value');
  assert.equal(armed.value, '1/3');
  assert.equal(active.value, 1);
  assert.equal(tampers.value, 1);
  const [status] = byType(content, 'status');
  assert.deepEqual(
    status.items.map((item) => [item.label, item.value]),
    [
      ['Panel', 'Connected'],
      ['House', 'Armed'],
      ['Garage', 'Disarmed'],
      ['Shed', 'Unknown'],
    ],
  );
  const [body] = byType(content, 'text');
  assert.equal(body.text, 'Active: Front door\nTamper: Hall');
  const [button] = byType(content, 'button');
  assert.deepEqual(button.action, { key: 'refresh' });
});

test('an alarm turns the armed tile red', () => {
  const content = buildWidgetContent(
    { ...SNAPSHOT, areas: [{ number: 1, name: 'House', status: AREA_STATUS.ALARM }] },
    'en',
  );
  const [armed] = byType(content, 'value');
  assert.equal(armed.color, 'danger');
  assert.equal(byType(content, 'status')[0].items[1].value, 'ALARM');
});

test('the widget speaks English, French, German and Spanish', () => {
  for (const language of LANGUAGES) {
    const content = buildWidgetContent(SNAPSHOT, language);
    assert.deepEqual(validateWidgetContent(content), [], language);
  }
  assert.equal(byType(buildWidgetContent(SNAPSHOT, 'fr'), 'value')[0].label, 'Secteurs armés');
  assert.equal(byType(buildWidgetContent(SNAPSHOT, 'de'), 'button')[0].label, 'Aktualisieren');
  assert.equal(
    byType(buildWidgetContent(SNAPSHOT, 'es-ES'), 'status')[0].items[0].value,
    'Conectada',
  );
  assert.equal(byType(buildWidgetContent(SNAPSHOT, 'it'), 'value')[0].label, 'Armed areas');
  for (const status of Object.values(AREA_STATUS)) {
    for (const language of LANGUAGES) {
      assert.ok(areaStatusLabel(status, language), `${status} in ${language}`);
    }
  }
});

test('an unconfigured integration explains what to do, without a button', () => {
  const content = buildWidgetContent(
    { configured: false, connected: false, areas: [], zones: [] },
    'fr',
  );
  assert.deepEqual(validateWidgetContent(content), []);
  assert.match(byType(content, 'text')[0].text, /adresse IP/);
  assert.equal(byType(content, 'button').length, 0);
  assert.equal(byType(content, 'status')[0].items[0].value, 'Non configurée');
});

test('a disconnected panel says its statuses may be out of date', () => {
  const content = buildWidgetContent({ ...SNAPSHOT, connected: false }, 'en');
  assert.deepEqual(validateWidgetContent(content), []);
  const caption = byType(content, 'text').find((c) => c.variant === 'caption');
  assert.match(caption.text, /does not answer/);
  assert.equal(byType(content, 'status')[0].items[0].color, 'danger');
});

test('the widget stays within the content budget with many areas and zones', () => {
  const many = {
    configured: true,
    connected: true,
    areas: Array.from({ length: 20 }, (_, i) => ({
      number: i + 1,
      name: `A very long area name number ${i + 1} that goes on and on`,
      status: AREA_STATUS.ARMED,
    })),
    zones: Array.from({ length: 100 }, (_, i) => ({
      number: i + 1,
      name: `Zone with a long name ${i + 1}`,
      status: ZONE_STATUS.ACTIVE,
    })),
  };
  const content = buildWidgetContent(many, 'en');
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(byType(content, 'status')[0].items.length, 10);
});

test('pick falls back to English', () => {
  assert.equal(pick({ en: 'a', fr: 'b' }, 'fr'), 'b');
  assert.equal(pick({ en: 'a', fr: 'b' }, undefined), 'a');
});

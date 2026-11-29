// -----------------------------------------------------------------------------
// Device type: ZONE — one detector wired to the panel (PIR, door contact,
// smoke detector...). Read-only: the Crestron protocol reports the zone state,
// it never changes it.
//
// Two features:
//   - `state`: the detection, in the category of the detector type chosen by
//     the user (motion, opening, smoke, leak, vibration);
//   - `tamper`: the zone reports a tamper (cover open, wire cut).
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { ZONE_STATUS } from '../protocol.js';

export const DEVICE_TYPE = 'zone';

export const FEATURE = {
  STATE: 'state',
  TAMPER: 'tamper',
};

// Detector type (config) -> Gladys feature. `activeValue` is the value the
// feature takes while the zone is active: 1 everywhere, except for an opening
// sensor, which Gladys reads as 1 = closed, 0 = open.
const STATE_FEATURES = {
  motion: {
    name: 'Motion',
    category: DEVICE_FEATURE_CATEGORIES.MOTION_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
    activeValue: 1,
  },
  opening: {
    name: 'Opening',
    category: DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
    activeValue: 0,
  },
  smoke: {
    name: 'Smoke',
    category: DEVICE_FEATURE_CATEGORIES.SMOKE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
    activeValue: 1,
  },
  leak: {
    name: 'Leak',
    category: DEVICE_FEATURE_CATEGORIES.LEAK_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
    activeValue: 1,
  },
  vibration: {
    name: 'Vibration',
    category: DEVICE_FEATURE_CATEGORIES.VIBRATION_SENSOR,
    type: DEVICE_FEATURE_TYPES.VIBRATION_SENSOR.BINARY,
    activeValue: 1,
  },
};

/**
 * External ids of a zone. The zone NUMBER is the identifier the panel gives
 * it: it never changes, whatever name or detector type the user picks.
 */
export function zoneIds(gladys, zoneNumber) {
  return gladys.externalIds(DEVICE_TYPE, String(zoneNumber));
}

/**
 * Discovery payload of a zone of the config (`{ number, name, type }`).
 */
export function buildZoneDevice(gladys, zone) {
  const ids = zoneIds(gladys, zone.number);
  const state = STATE_FEATURES[zone.type] ?? STATE_FEATURES.motion;
  return {
    name: zone.name,
    external_id: ids.device,
    features: [
      {
        name: state.name,
        external_id: ids.feature(FEATURE.STATE),
        category: state.category,
        type: state.type,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Tamper',
        external_id: ids.feature(FEATURE.TAMPER),
        category: DEVICE_FEATURE_CATEGORIES.TAMPER,
        type: DEVICE_FEATURE_TYPES.TAMPER.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
    params: [{ name: 'zone_number', value: String(zone.number) }],
  };
}

/**
 * States to publish for a zone status received from the panel.
 * @returns {{ device_feature_external_id: string, state: number }[]}
 */
export function zoneStates(gladys, zone, status) {
  const ids = zoneIds(gladys, zone.number);
  const { activeValue } = STATE_FEATURES[zone.type] ?? STATE_FEATURES.motion;
  const active = status === ZONE_STATUS.ACTIVE;
  return [
    {
      device_feature_external_id: ids.feature(FEATURE.STATE),
      state: active ? activeValue : 1 - activeValue,
    },
    {
      device_feature_external_id: ids.feature(FEATURE.TAMPER),
      state: status === ZONE_STATUS.TAMPER ? 1 : 0,
    },
  ];
}

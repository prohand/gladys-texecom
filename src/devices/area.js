// -----------------------------------------------------------------------------
// Device type: AREA — a part of the building the panel arms on its own (the
// house, the garage...). Read-only, like the Home Assistant integration: the
// Crestron protocol reports the arming, arming from Gladys is not supported.
//
// Three features:
//   - `armed`: 1 while the area is armed (also during the entry delay and the
//     alarm), 0 when disarmed or still in its exit delay;
//   - `alarm`: 1 while the area is in alarm, back to 0 when it is disarmed;
//   - `status`: the detailed status as text, one of AREA_STATUS.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'area';

export const FEATURE = {
  ARMED: 'armed',
  ALARM: 'alarm',
  STATUS: 'status',
};

// Values of the `status` text feature: stable codes, usable in scenes.
export const AREA_STATUS = {
  DISARMED: 'disarmed',
  ARMING: 'arming',
  ARMED: 'armed',
  ENTRY: 'entry',
  ALARM: 'alarm',
};

const ARMED_STATUSES = [AREA_STATUS.ARMED, AREA_STATUS.ENTRY, AREA_STATUS.ALARM];

/**
 * External ids of an area: its number on the panel, which never changes.
 */
export function areaIds(gladys, areaNumber) {
  return gladys.externalIds(DEVICE_TYPE, String(areaNumber));
}

/**
 * Discovery payload of an area of the config (`{ number, name }`).
 */
export function buildAreaDevice(gladys, area) {
  const ids = areaIds(gladys, area.number);
  return {
    name: area.name,
    external_id: ids.device,
    features: [
      {
        name: 'Armed',
        external_id: ids.feature(FEATURE.ARMED),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Intruder alarm',
        external_id: ids.feature(FEATURE.ALARM),
        category: DEVICE_FEATURE_CATEGORIES.SIREN,
        type: DEVICE_FEATURE_TYPES.SIREN.BINARY,
        min: 0,
        max: 1,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Status',
        external_id: ids.feature(FEATURE.STATUS),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
    ],
    params: [{ name: 'area_number', value: String(area.number) }],
  };
}

/**
 * Next status of an area after an event of the panel.
 *
 * @param {string | undefined} current status known so far (undefined: none yet)
 * @param {{ type: 'area', event: string } | { type: 'area-status', armed: boolean }} input
 *   an area event, or the armed flag of the area in an ASTATUS answer
 * @returns {string | undefined} the new status, or `current` when unchanged
 */
export function nextAreaStatus(current, input) {
  if (input.type === 'area') {
    // The events carry the very status names (armed, disarmed, arming...).
    return Object.values(AREA_STATUS).includes(input.event) ? input.event : current;
  }
  // ASTATUS only says armed / not armed: keep the finer status it agrees with
  // (entry, alarm), correct the one it contradicts (a missed event while the
  // connection was down).
  if (input.armed) {
    return ARMED_STATUSES.includes(current) ? current : AREA_STATUS.ARMED;
  }
  // Not armed: an exit delay is still running ("arming"), and an alarm stays
  // until the panel says "disarmed" explicitly — a 24 h zone (fire, panic)
  // raises an alarm in a disarmed area, and hiding it would be worse than
  // showing it a little too long.
  if (current === AREA_STATUS.ARMING || current === AREA_STATUS.ALARM) {
    return current;
  }
  return AREA_STATUS.DISARMED;
}

/**
 * States to publish for an area status.
 * @returns {import('@gladysassistant/integration-sdk').DeviceState[]}
 */
export function areaStates(gladys, area, status) {
  const ids = areaIds(gladys, area.number);
  return [
    {
      device_feature_external_id: ids.feature(FEATURE.ARMED),
      state: ARMED_STATUSES.includes(status) ? 1 : 0,
    },
    {
      device_feature_external_id: ids.feature(FEATURE.ALARM),
      state: status === AREA_STATUS.ALARM ? 1 : 0,
    },
    { device_feature_external_id: ids.feature(FEATURE.STATUS), text: status },
  ];
}

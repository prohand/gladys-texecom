// -----------------------------------------------------------------------------
// Scene triggers and scene actions of the integration.
//
// The keys below are declared in the manifest (`scene_triggers`,
// `scene_actions`) and stored in the users' scenes: like external ids, they
// are forever. test/manifest.test.js ties both sides.
//
// A trigger says "this happened": it is fired once per transition, never
// for a value the panel repeats (the keepalive ASTATUS answers the same thing
// every minute). The states themselves stay on the devices.
// -----------------------------------------------------------------------------

import { ZONE_STATUS } from './protocol.js';
import { AREA_STATUS, areaIds } from './devices/area.js';
import { zoneIds } from './devices/zone.js';

export const SCENE_TRIGGERS = {
  AREA_STATUS_CHANGED: 'area_status_changed',
  ALARM_TRIGGERED: 'alarm_triggered',
  ZONE_CHANGED: 'zone_changed',
  USER_IDENTIFIED: 'user_identified',
  CONNECTION_CHANGED: 'connection_changed',
};

export const SCENE_ACTIONS = {
  REFRESH_STATUS: 'refresh_status',
};

// Zone status (protocol number) -> the code scenes filter on.
export const ZONE_STATUS_CODES = {
  [ZONE_STATUS.SECURE]: 'secure',
  [ZONE_STATUS.ACTIVE]: 'active',
  [ZONE_STATUS.TAMPER]: 'tamper',
};

export const CONNECTION_STATES = {
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
};

/**
 * Scene events of one decoded panel message.
 *
 * @param gladys the SDK client (external ids)
 * @param config the normalized configuration
 * @param message a decoded panel message (see parseMessage)
 * @param {{ before: Map<number, string>, after: Map<number, string>, zones: Map<number, number> }} memory
 *   the area statuses before and after the message was applied, and the last
 *   known zone statuses — updated in place here
 * @returns {{ key: string, data: Record<string, string | number | boolean | null> }[]}
 */
export function sceneEventsForMessage(gladys, config, message, { before, after, zones }) {
  if (!message) {
    return [];
  }
  if (message.type === 'zone') {
    const zone = config.zoneList.find((z) => z.number === message.zone);
    if (!zone) {
      return [];
    }
    const previous = zones.get(zone.number);
    zones.set(zone.number, message.status);
    // The panel only reports changes: a zone never seen yet did change.
    if (previous === message.status) {
      return [];
    }
    return [
      {
        key: SCENE_TRIGGERS.ZONE_CHANGED,
        data: {
          zone: zoneIds(gladys, zone.number).device,
          zone_number: zone.number,
          zone_name: zone.name,
          zone_type: zone.type,
          status: ZONE_STATUS_CODES[message.status],
          previous_status: previous === undefined ? null : ZONE_STATUS_CODES[previous],
        },
      },
    ];
  }
  if (message.type === 'area') {
    const area = config.areaList.find((a) => a.number === message.area);
    // An explicit event of the panel is a real transition, even for an area
    // whose status was unknown so far.
    return area ? areaEvents(gladys, area, before, after, message.user) : [];
  }
  if (message.type === 'area-status') {
    // The ASTATUS answer right after a connection only tells what the areas
    // already were: an area without a known status fires nothing.
    return config.areaList
      .filter((area) => before.has(area.number))
      .flatMap((area) => areaEvents(gladys, area, before, after, null));
  }
  if (message.type === 'user') {
    return [
      {
        key: SCENE_TRIGGERS.USER_IDENTIFIED,
        data: { user: message.user, method: message.method },
      },
    ];
  }
  return [];
}

function areaEvents(gladys, area, before, after, user) {
  const previous = before.get(area.number);
  const status = after.get(area.number);
  if (status === undefined || status === previous) {
    return [];
  }
  const device = areaIds(gladys, area.number).device;
  const events = [
    {
      key: SCENE_TRIGGERS.AREA_STATUS_CHANGED,
      data: {
        area: device,
        area_number: area.number,
        area_name: area.name,
        status,
        previous_status: previous ?? null,
        user: user ?? null,
      },
    },
  ];
  if (status === AREA_STATUS.ALARM) {
    events.push({
      key: SCENE_TRIGGERS.ALARM_TRIGGERED,
      data: { area: device, area_number: area.number, area_name: area.name },
    });
  }
  return events;
}

/**
 * Scene event of a change of the panel link.
 */
export function connectionEvent(connected, config) {
  return {
    key: SCENE_TRIGGERS.CONNECTION_CHANGED,
    data: {
      state: connected ? CONNECTION_STATES.CONNECTED : CONNECTION_STATES.DISCONNECTED,
      host: config?.host || null,
    },
  };
}

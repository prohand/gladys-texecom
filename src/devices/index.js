// -----------------------------------------------------------------------------
// Device registry: the zones and areas the user listed in the configuration,
// and the translation of the panel events into Gladys states.
//
// Two device types, one file each:
//   - zone.js: a detector wired to the panel (motion, opening, smoke...);
//   - area.js: a part of the building armed on its own.
// -----------------------------------------------------------------------------

import { buildAreaDevice, nextAreaStatus, areaStates } from './area.js';
import { buildZoneDevice, zoneStates } from './zone.js';

export { AREA_STATUS } from './area.js';

/**
 * Discovery payload for Gladys: every configured area, then every zone.
 */
export function buildDiscoveredDevices(gladys, config) {
  return [
    ...config.areaList.map((area) => buildAreaDevice(gladys, area)),
    ...config.zoneList.map((zone) => buildZoneDevice(gladys, zone)),
  ];
}

/**
 * Translate one decoded panel message into the states to publish.
 *
 * `areaStatuses` (Map area number -> status) is the memory of the area
 * statuses, updated in place: the ASTATUS answer only says armed / not armed,
 * the previous status says whether the area is in its entry delay or in alarm.
 *
 * Events about a zone or an area the user did not list are ignored.
 *
 * @returns {import('@gladysassistant/integration-sdk').DeviceState[]}
 */
export function statesForMessage(gladys, config, message, areaStatuses) {
  if (!message) {
    return [];
  }
  if (message.type === 'zone') {
    const zone = config.zoneList.find((z) => z.number === message.zone);
    return zone ? zoneStates(gladys, zone, message.status) : [];
  }
  if (message.type === 'area') {
    const area = config.areaList.find((a) => a.number === message.area);
    return area ? updateArea(gladys, area, message, areaStatuses) : [];
  }
  if (message.type === 'area-status') {
    // One flag per area, area 1 first. A panel answers for its own areas
    // only: an area beyond the answer is left alone.
    return config.areaList
      .filter((area) => area.number <= message.armed.length)
      .flatMap((area) =>
        updateArea(
          gladys,
          area,
          { type: 'area-status', armed: message.armed[area.number - 1] },
          areaStatuses,
        ),
      );
  }
  return [];
}

function updateArea(gladys, area, input, areaStatuses) {
  const status = nextAreaStatus(areaStatuses.get(area.number), input);
  if (status === undefined) {
    return [];
  }
  areaStatuses.set(area.number, status);
  return areaStates(gladys, area, status);
}

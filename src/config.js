// -----------------------------------------------------------------------------
// Integration configuration.
//
// The user fills it in Gladys, from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// turns the raw form values into what the rest of the code needs: a host, a
// port, and the parsed lists of zones and areas to follow.
//
// The Crestron protocol announces zone and area NUMBERS only: the panel never
// tells their names nor what kind of detector sits behind a zone. Hence the two
// lists the user writes by hand, in a compact `number:name:type` syntax.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // IP address or host name of the ComIP / SmartCom module (no default).
  host: '',
  // TCP port of the module; 10001 is the factory port of the ComIP.
  port: 10001,
  // Areas to follow: "1" follows area 1 only.
  areas: '1',
  // Zones to follow, e.g. "1:Front door:opening, 2:Hall:motion".
  zones: '',
};

// What a zone may be wired to. The key is what the user writes in the zones
// list; src/devices/zone.js maps each one to a Gladys feature category.
export const ZONE_TYPES = ['motion', 'opening', 'smoke', 'leak', 'vibration'];
export const DEFAULT_ZONE_TYPE = 'motion';

// Premier Elite 640: the largest panel of the range, 640 zones and 64 areas.
export const MAX_ZONE = 640;
export const MAX_AREA = 64;

/**
 * Merge the user config with the defaults, and parse the lists.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const port = Number(raw.port ?? DEFAULT_CONFIG.port);
  const host = String(raw.host ?? DEFAULT_CONFIG.host).trim();
  const areas = String(raw.areas ?? DEFAULT_CONFIG.areas);
  const zones = String(raw.zones ?? DEFAULT_CONFIG.zones);
  return {
    host,
    // A port typed as text, or left out of range, falls back to the factory one.
    port: Number.isInteger(port) && port >= 1 && port <= 65535 ? port : DEFAULT_CONFIG.port,
    areas,
    zones,
    areaList: parseAreas(areas),
    zoneList: parseZones(zones),
  };
}

// Entries are separated by commas, semicolons or line breaks.
function splitEntries(text) {
  return String(text ?? '')
    .split(/[,;\n\r]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function parseNumber(text, max) {
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= max ? value : null;
}

/**
 * Parse the zones list: `number[:name][:type]` entries, e.g.
 * `1:Front door:opening, 2:Hall, 3:smoke`. A missing name becomes "Zone <n>",
 * a missing or unknown type the motion detector. Invalid numbers and
 * duplicates are dropped (the first entry of a number wins).
 * @returns {{ number: number, name: string, type: string }[]}
 */
export function parseZones(text) {
  const zones = new Map();
  for (const entry of splitEntries(text)) {
    const [numberPart, ...rest] = entry.split(':');
    const number = parseNumber(numberPart.trim(), MAX_ZONE);
    if (number === null || zones.has(number)) {
      continue;
    }
    let type = DEFAULT_ZONE_TYPE;
    const last = rest.at(-1)?.trim().toLowerCase();
    if (last !== undefined && ZONE_TYPES.includes(last)) {
      type = last;
      rest.pop();
    }
    const name = rest.join(':').trim() || `Zone ${number}`;
    zones.set(number, { number, name, type });
  }
  return [...zones.values()];
}

/**
 * Parse the areas list: `number[:name]` entries, e.g. `1:House, 2:Garage`.
 * A missing name becomes "Area <n>".
 * @returns {{ number: number, name: string }[]}
 */
export function parseAreas(text) {
  const areas = new Map();
  for (const entry of splitEntries(text)) {
    const [numberPart, ...rest] = entry.split(':');
    const number = parseNumber(numberPart.trim(), MAX_AREA);
    if (number === null || areas.has(number)) {
      continue;
    }
    areas.set(number, { number, name: rest.join(':').trim() || `Area ${number}` });
  }
  return [...areas.values()];
}

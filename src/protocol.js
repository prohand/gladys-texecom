// -----------------------------------------------------------------------------
// Texecom Crestron protocol: the ASCII protocol a Premier / Premier Elite panel
// speaks on a communication port set to "Crestron System" (ComIP or SmartCom
// module, TCP port 10001 by default). The Home Assistant Texecom integration
// relies on the same protocol.
//
// Texecom only hands its documentation out under NDA: the formats below come
// from the community implementations (openHAB rules, TexecomManager) and match
// what the panels send. Every message of the panel is one line, starting with
// a double quote:
//
//   "Z0091    zone 009 changed to state 1 (0 secure, 1 active, 2 tamper)
//   "A0012    area 001 armed (by user 2)
//   "D0012    area 001 disarmed (by user 2)
//   "X0010    area 001 arming (exit delay running)
//   "E0010    area 001 in entry delay
//   "L0010    area 001 in alarm (intruder)
//   "U0012    user 001 identified with a code ("T..." with a tag)
//   "YNNN     answer to ASTATUS: one Y (armed) or N (not armed) per area
//   "<text>   anything else: the keypad screen (answer to LSTATUS)
//
// The integration sends one command: ASTATUS, the armed state of the areas.
// -----------------------------------------------------------------------------

export const COMMANDS = {
  // Armed state of every area, answered with "YNNN...
  AREA_STATUS: 'ASTATUS',
};

// Lines end with CR/LF; some modules pad them with NUL bytes.
export const LINE_SEPARATOR = /\r\n|\r|\n|\0/;

export const ZONE_STATUS = {
  SECURE: 0,
  ACTIVE: 1,
  TAMPER: 2,
};

export const AREA_EVENTS = {
  A: 'armed',
  D: 'disarmed',
  X: 'arming',
  E: 'entry',
  L: 'alarm',
};

const ZONE_MESSAGE = /^"Z(\d{3})(\d)$/;
const AREA_MESSAGE = /^"([ADXEL])(\d{3})(\d*)$/;
const USER_MESSAGE = /^"([UT])(\d{3})(\d*)$/;
const AREA_STATUS_MESSAGE = /^"([YN]+)$/;

/**
 * Decode one line sent by the panel. Returns `null` for what the integration
 * does not use (keypad screen text, unknown messages, empty lines).
 *
 * @param {string} line one line, without its terminator
 * @returns {null
 *   | { type: 'zone', zone: number, status: number }
 *   | { type: 'area', area: number, event: string, user: number | null }
 *   | { type: 'user', user: number, method: 'code' | 'tag' }
 *   | { type: 'area-status', armed: boolean[] }}
 */
export function parseMessage(line) {
  const text = String(line ?? '').trim();
  let match = ZONE_MESSAGE.exec(text);
  if (match) {
    const status = Number(match[2]);
    // A status the protocol does not define is dropped rather than guessed.
    if (!Object.values(ZONE_STATUS).includes(status)) {
      return null;
    }
    return { type: 'zone', zone: Number(match[1]), status };
  }
  match = AREA_MESSAGE.exec(text);
  if (match) {
    return {
      type: 'area',
      area: Number(match[2]),
      event: AREA_EVENTS[match[1]],
      user: match[3] ? Number(match[3]) : null,
    };
  }
  match = USER_MESSAGE.exec(text);
  if (match) {
    return { type: 'user', user: Number(match[2]), method: match[1] === 'U' ? 'code' : 'tag' };
  }
  match = AREA_STATUS_MESSAGE.exec(text);
  if (match) {
    return { type: 'area-status', armed: [...match[1]].map((flag) => flag === 'Y') };
  }
  return null;
}

/**
 * Encode a command for the panel: ASCII, terminated by CR/LF.
 */
export function encodeCommand(command) {
  return `${command}\r\n`;
}

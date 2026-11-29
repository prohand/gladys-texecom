// -----------------------------------------------------------------------------
// The panel link: owns the TCP client, turns the panel messages into Gladys
// states, reports the connection status, and answers the "Test the
// connection" action.
//
// index.js creates one panel and feeds it the configuration; the tests drive
// it with the SDK's fake Gladys and a fake TCP client.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { TexecomClient } from './client.js';
import { COMMANDS, parseMessage } from './protocol.js';
import { statesForMessage } from './devices/index.js';

const logger = createLogger({ name: 'texecom-panel' });

export const TEST_CONNECT_TIMEOUT_MS = 10 * 1000;
export const TEST_ANSWER_TIMEOUT_MS = 5 * 1000;

const MESSAGES = {
  noHost: {
    en: 'Enter the IP address of the ComIP or SmartCom module of the panel.',
    fr: "Saisissez l'adresse IP du module ComIP ou SmartCom de la centrale.",
  },
  unreachable: (config) => ({
    en: `Panel unreachable at ${config.host}:${config.port}, retrying.`,
    fr: `Centrale injoignable sur ${config.host}:${config.port}, nouvel essai en cours.`,
  }),
};

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ createClient?: (options: { host: string, port: number }) => TexecomClient }} [options]
 */
export function createPanel(
  gladys,
  { createClient = (options) => new TexecomClient(options) } = {},
) {
  let client = null;
  let config = null;
  // Area number -> last known status (see statesForMessage).
  const areaStatuses = new Map();
  // Last line handling, so a test can wait for the states to be published.
  let pending = Promise.resolve();

  async function reportStatus(connected, message) {
    try {
      await gladys.setConnectionStatus(connected, message);
    } catch (err) {
      logger.error('Could not report the connection status', err);
    }
  }

  async function handleLine(line) {
    const message = parseMessage(line);
    if (!message) {
      logger.debug(`Ignored panel line: ${JSON.stringify(line)}`);
      return;
    }
    const states = statesForMessage(gladys, config, message, areaStatuses);
    if (states.length === 0) {
      return;
    }
    try {
      await gladys.publishChangedStates(states);
    } catch (err) {
      logger.error('Could not publish the panel states', err);
    }
  }

  function stopClient() {
    if (client) {
      client.removeAllListeners();
      client.stop();
      client = null;
    }
  }

  /**
   * Apply a (new) configuration. The TCP connection is only reopened when the
   * host or the port changed: a ComIP takes a few seconds to accept a client
   * again, and the zone states would be lost for nothing.
   */
  async function configure(newConfig) {
    const sameTarget =
      client !== null && config?.host === newConfig.host && config?.port === newConfig.port;
    config = newConfig;
    if (sameTarget) {
      await reportStatus(
        client.connected,
        client.connected ? undefined : MESSAGES.unreachable(config),
      );
      if (client.connected) {
        // The area list may have grown: refresh every area now.
        client.send(COMMANDS.AREA_STATUS);
      }
      return;
    }
    stopClient();
    areaStatuses.clear();
    if (!config.host) {
      await reportStatus(false, MESSAGES.noHost);
      return;
    }
    client = createClient({ host: config.host, port: config.port });
    client.on('connected', () => {
      reportStatus(true);
    });
    client.on('disconnected', () => {
      reportStatus(false, MESSAGES.unreachable(config));
    });
    client.on('line', (line) => {
      pending = pending.then(() => handleLine(line));
    });
    client.start();
  }

  /** Close the connection (shutdown). */
  function stop() {
    stopClient();
  }

  /** Resolves once every line received so far has been handled. */
  function idle() {
    return pending;
  }

  /**
   * Handler of the `test_connection` action: waits for the connection, asks
   * the armed state of the areas and reports what the panel answered.
   */
  async function testConnection() {
    if (!config?.host || !client) {
      return MESSAGES.noHost;
    }
    const target = `${config.host}:${config.port}`;
    const current = client;
    if (!current.connected) {
      const connected = await waitFor(current, 'connected', TEST_CONNECT_TIMEOUT_MS);
      if (!connected) {
        return {
          en: `No connection to ${target}: check the IP address, the port and that the module is powered.`,
          fr: `Pas de connexion à ${target} : vérifiez l'adresse IP, le port et l'alimentation du module.`,
        };
      }
    }
    const answer = waitFor(current, 'line', TEST_ANSWER_TIMEOUT_MS, (line) => {
      return parseMessage(line)?.type === 'area-status';
    });
    current.send(COMMANDS.AREA_STATUS);
    const line = await answer;
    if (!line) {
      return {
        en: `Connected to ${target}, but the panel does not answer: set its communication port to "Crestron System".`,
        fr: `Connecté à ${target}, mais la centrale ne répond pas : réglez son port de communication sur « Crestron System ».`,
      };
    }
    const { armed } = parseMessage(line);
    const armedAreas = armed.flatMap((flag, index) => (flag ? [index + 1] : []));
    return {
      en: `The panel answers at ${target}. Armed areas: ${armedAreas.join(', ') || 'none'}.`,
      fr: `La centrale répond sur ${target}. Secteurs armés : ${armedAreas.join(', ') || 'aucun'}.`,
    };
  }

  return {
    configure,
    stop,
    idle,
    testConnection,
    get connected() {
      return client?.connected ?? false;
    },
  };
}

// Resolve with the first event argument matching `accept`, or `null` after
// `timeoutMs`.
function waitFor(emitter, event, timeoutMs, accept = () => true) {
  return new Promise((resolve) => {
    const onEvent = (value = true) => {
      if (accept(value)) {
        clearTimeout(timer);
        emitter.off(event, onEvent);
        resolve(value);
      }
    };
    const timer = setTimeout(() => {
      emitter.off(event, onEvent);
      resolve(null);
    }, timeoutMs);
    emitter.on(event, onEvent);
  });
}

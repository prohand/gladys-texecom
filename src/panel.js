// -----------------------------------------------------------------------------
// The panel link: owns the TCP client, turns the panel messages into Gladys
// states and scene events, reports the connection status, and serves the
// "Test the connection" action, the `refresh_status` scene action and the
// `alarm_panel` dashboard widget.
//
// index.js creates one panel and feeds it the configuration; the tests drive
// it with the SDK's fake Gladys and a fake TCP client.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { TexecomClient } from './client.js';
import { COMMANDS, parseMessage } from './protocol.js';
import { statesForMessage } from './devices/index.js';
import { AREA_STATUS, areaIds } from './devices/area.js';
import { connectionEvent, sceneEventsForMessage } from './scenes.js';
import { buildWidgetContent, WIDGET_KEY } from './widget.js';

const logger = createLogger({ name: 'texecom-panel' });

export const TEST_CONNECT_TIMEOUT_MS = 10 * 1000;
export const TEST_ANSWER_TIMEOUT_MS = 5 * 1000;

const ARMED_STATUSES = [AREA_STATUS.ARMED, AREA_STATUS.ENTRY, AREA_STATUS.ALARM];

const MESSAGES = {
  noHost: {
    en: 'Enter the IP address of the ComIP or SmartCom module of the panel.',
    fr: "Saisissez l'adresse IP du module ComIP ou SmartCom de la centrale.",
    de: 'Geben Sie die IP-Adresse des ComIP- oder SmartCom-Moduls der Zentrale ein.',
    es: 'Introduzca la dirección IP del módulo ComIP o SmartCom de la central.',
  },
  unreachable: (target) => ({
    en: `Panel unreachable at ${target}, retrying.`,
    fr: `Centrale injoignable sur ${target}, nouvel essai en cours.`,
    de: `Zentrale unter ${target} nicht erreichbar, neuer Versuch läuft.`,
    es: `Central inaccesible en ${target}, reintentando.`,
  }),
  noConnection: (target) => ({
    en: `No connection to ${target}: check the IP address, the port and that the module is powered.`,
    fr: `Pas de connexion à ${target} : vérifiez l'adresse IP, le port et l'alimentation du module.`,
    de: `Keine Verbindung zu ${target}: Prüfen Sie die IP-Adresse, den Port und die Stromversorgung des Moduls.`,
    es: `Sin conexión con ${target}: compruebe la dirección IP, el puerto y la alimentación del módulo.`,
  }),
  noAnswer: (target) => ({
    en: `Connected to ${target}, but the panel does not answer: set its communication port to "Crestron System".`,
    fr: `Connecté à ${target}, mais la centrale ne répond pas : réglez son port de communication sur « Crestron System ».`,
    de: `Mit ${target} verbunden, aber die Zentrale antwortet nicht: Stellen Sie ihren Kommunikationsport auf „Crestron System“.`,
    es: `Conectado a ${target}, pero la central no responde: configure su puerto de comunicación en «Crestron System».`,
  }),
  answers: (target, armedAreas) => {
    const list = armedAreas.join(', ');
    return {
      en: `The panel answers at ${target}. Armed areas: ${list || 'none'}.`,
      fr: `La centrale répond sur ${target}. Secteurs armés : ${list || 'aucun'}.`,
      de: `Die Zentrale antwortet unter ${target}. Scharfe Bereiche: ${list || 'keine'}.`,
      es: `La central responde en ${target}. Áreas armadas: ${list || 'ninguna'}.`,
    };
  },
  refreshed: {
    en: 'Area statuses refreshed.',
    fr: 'États des secteurs actualisés.',
    de: 'Bereichszustände aktualisiert.',
    es: 'Estados de las áreas actualizados.',
  },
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
  // Zone number -> last known ZONE_STATUS (scene events, widget).
  const zoneStatuses = new Map();
  // Last state of the panel link reported to the scenes: null before the
  // first connection attempt, so a start does not fire "connected".
  let linkUp = null;
  // Last line handling, so a test can wait for the states to be published.
  let pending = Promise.resolve();

  const target = () => `${config.host}:${config.port}`;

  async function reportStatus(connected, message) {
    try {
      await gladys.setConnectionStatus(connected, message);
    } catch (err) {
      logger.error('Could not report the connection status', err);
    }
  }

  async function fireSceneEvent({ key, data }) {
    try {
      await gladys.publishSceneEvent(key, data);
    } catch (err) {
      logger.error(`Could not fire the scene event ${key}`, err);
    }
  }

  // "Re-pull me now" for the dashboard: fire-and-forget, rate-limited by the
  // core (1 per 10 s), so a burst of panel events costs nothing.
  function refreshWidget() {
    try {
      gladys.requestWidgetRefresh(WIDGET_KEY);
    } catch (err) {
      logger.debug(`Widget refresh not sent: ${err.message}`);
    }
  }

  async function linkChanged(connected) {
    const previous = linkUp;
    linkUp = connected;
    await reportStatus(connected, connected ? undefined : MESSAGES.unreachable(target()));
    // Every failed reconnection emits "disconnected" again: one event per
    // transition. The first successful connection after a start is no news.
    if (previous === connected || (previous === null && connected)) {
      return;
    }
    await fireSceneEvent(connectionEvent(connected, config));
    refreshWidget();
  }

  async function handleLine(line) {
    const message = parseMessage(line);
    if (!message) {
      logger.debug(`Ignored panel line: ${JSON.stringify(line)}`);
      return;
    }
    const before = new Map(areaStatuses);
    const states = statesForMessage(gladys, config, message, areaStatuses);
    const events = sceneEventsForMessage(gladys, config, message, {
      before,
      after: areaStatuses,
      zones: zoneStatuses,
    });
    if (states.length > 0) {
      try {
        await gladys.publishChangedStates(states);
      } catch (err) {
        logger.error('Could not publish the panel states', err);
      }
    }
    for (const event of events) {
      await fireSceneEvent(event);
    }
    if (events.length > 0) {
      refreshWidget();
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
    refreshWidget();
    if (sameTarget) {
      await reportStatus(
        client.connected,
        client.connected ? undefined : MESSAGES.unreachable(target()),
      );
      if (client.connected) {
        // The area list may have grown: refresh every area now.
        client.send(COMMANDS.AREA_STATUS);
      }
      return;
    }
    stopClient();
    areaStatuses.clear();
    zoneStatuses.clear();
    if (!config.host) {
      await reportStatus(false, MESSAGES.noHost);
      return;
    }
    client = createClient({ host: config.host, port: config.port });
    client.on('connected', () => {
      pending = pending.then(() => linkChanged(true));
    });
    client.on('disconnected', () => {
      pending = pending.then(() => linkChanged(false));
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

  /** Resolves once every event received so far has been handled. */
  function idle() {
    return pending;
  }

  /**
   * Ask the panel for the armed state of its areas. Resolves with the
   * decoded answer once its states are published, or with an error code.
   * @returns {Promise<{ answer: { armed: boolean[] } } | { error: 'no-host' | 'no-connection' | 'no-answer' }>}
   */
  async function requestAreaStatus({ waitForConnection }) {
    if (!config?.host || !client) {
      return { error: 'no-host' };
    }
    const current = client;
    if (!current.connected) {
      const connected =
        waitForConnection && (await waitFor(current, 'connected', TEST_CONNECT_TIMEOUT_MS));
      if (!connected) {
        return { error: 'no-connection' };
      }
    }
    const answer = waitFor(current, 'line', TEST_ANSWER_TIMEOUT_MS, (line) => {
      return parseMessage(line)?.type === 'area-status';
    });
    current.send(COMMANDS.AREA_STATUS);
    const line = await answer;
    if (!line) {
      return { error: 'no-answer' };
    }
    // The panel listener queued the line before this one: wait for its states.
    await pending;
    return { answer: parseMessage(line) };
  }

  /**
   * Handler of the `test_connection` action: waits for the connection, asks
   * the armed state of the areas and reports what the panel answered.
   */
  async function testConnection() {
    const result = await requestAreaStatus({ waitForConnection: true });
    if (result.error === 'no-host') {
      return MESSAGES.noHost;
    }
    if (result.error === 'no-connection') {
      return MESSAGES.noConnection(target());
    }
    if (result.error === 'no-answer') {
      return MESSAGES.noAnswer(target());
    }
    const armedAreas = result.answer.armed.flatMap((flag, index) => (flag ? [index + 1] : []));
    return MESSAGES.answers(target(), armedAreas);
  }

  /** What the panel knows right now: the input of the widget and the scene outputs. */
  function snapshot() {
    return {
      configured: Boolean(config?.host),
      connected: client?.connected ?? false,
      areas: (config?.areaList ?? []).map((area) => ({
        number: area.number,
        name: area.name,
        status: areaStatuses.get(area.number),
      })),
      zones: (config?.zoneList ?? []).map((zone) => ({
        number: zone.number,
        name: zone.name,
        type: zone.type,
        status: zoneStatuses.get(zone.number),
      })),
    };
  }

  /**
   * Handler of the `refresh_status` scene action: asks the panel for its
   * areas (without waiting for a reconnection: a scene must not hang) and
   * returns the outputs. Never throws for a panel that does not answer: the
   * `connected` output lets the scene author gate on it.
   *
   * @param {{ area?: string }} fields `area`: external id of an area device
   */
  async function refreshStatus(fields = {}) {
    if (!config?.host) {
      throw new Error('The integration is not configured: enter the IP address of the module');
    }
    const result = await requestAreaStatus({ waitForConnection: false });
    const state = snapshot();
    const armed = state.areas.filter((area) => ARMED_STATUSES.includes(area.status));
    const alarm = state.areas.filter((area) => area.status === AREA_STATUS.ALARM);
    let areaStatus = '';
    if (fields.area) {
      const area = state.areas.find((a) => areaIds(gladys, a.number).device === fields.area);
      if (!area) {
        throw new Error(`${fields.area} is not an area of this integration`);
      }
      areaStatus = area.status ?? 'unknown';
    }
    return {
      connected: result.answer !== undefined,
      armed_count: armed.length,
      armed_areas: armed.map((area) => area.name).join(', '),
      alarm: alarm.length > 0,
      alarm_areas: alarm.map((area) => area.name).join(', '),
      area_status: areaStatus,
    };
  }

  /**
   * Handler of the widget "Refresh" button: same request, answered by a
   * localized toast — a panel that does not answer is news for the user, not
   * a failure of the button.
   */
  async function refreshFromWidget() {
    const result = await requestAreaStatus({ waitForConnection: false });
    if (result.error === 'no-host') {
      return MESSAGES.noHost;
    }
    if (result.error === 'no-connection') {
      return MESSAGES.unreachable(target());
    }
    if (result.error === 'no-answer') {
      return MESSAGES.noAnswer(target());
    }
    return MESSAGES.refreshed;
  }

  /** Content of the `alarm_panel` widget in `language`. */
  function widgetContent(language) {
    return buildWidgetContent(snapshot(), language);
  }

  return {
    configure,
    stop,
    idle,
    testConnection,
    refreshStatus,
    refreshFromWidget,
    snapshot,
    widgetContent,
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

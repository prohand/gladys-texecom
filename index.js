// -----------------------------------------------------------------------------
// Entry point of the Texecom integration.
//
// Role of this file: wire the SDK to the panel link (src/panel.js) and the
// device registry (src/devices/). It holds no protocol logic. It only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects, publishes the configured zones and areas, opens the panel link.
//
// The scene triggers are fired by src/panel.js (publishSceneEvent), as the
// panel reports its events.
//
// The SDK reads GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN and
// GLADYS_INTEGRATION_SELECTOR, injected by the Gladys supervisor.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { buildDiscoveredDevices } from './src/devices/index.js';
import { createPanel } from './src/panel.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGET_ACTIONS, WIDGET_KEY } from './src/widget.js';

const gladys = new GladysIntegration();
const panel = createPanel(gladys);

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

async function applyConfig(rawConfig) {
  config = normalizeConfig(rawConfig);
  // The zones and areas come from the configuration: publish them again on
  // every change (publishDiscoveredDevices upserts by external_id).
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  await panel.configure(config);
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the configured zones and areas');
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
});

// --- Command: every feature is read-only --------------------------------------
// The Crestron protocol reports the panel, it does not drive it: throwing acks
// the command as failed instead of pretending it worked.
gladys.onSetValue(async (_device, feature) => {
  throw new Error(`${feature.external_id} is read-only: Texecom panels are monitored only`);
});

// --- Manifest action: "Test the connection" ----------------------------------
gladys.onAction('test_connection', () => panel.testConnection());

// --- Scene action: ask the panel for its areas, return them to the scene -----
gladys.onSceneAction(SCENE_ACTIONS.REFRESH_STATUS, (fields) => panel.refreshStatus(fields));

// --- Dashboard widget: the panel at a glance, with a "Refresh" button --------
gladys.onWidgetGet(WIDGET_KEY, ({ language }) => panel.widgetContent(language));
gladys.onWidgetAction(WIDGET_KEY, async (actionKey) => {
  if (actionKey !== WIDGET_ACTIONS.REFRESH) {
    throw new Error(`Unknown widget action: ${actionKey}`);
  }
  return panel.refreshFromWidget();
});

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  await applyConfig(newConfig);
});

// --- Connection lifecycle ----------------------------------------------------
// The panel link stays open while Gladys is unreachable: the SDK reconnects by
// itself, and the panel connection is only reopened when its target changes.
gladys.on('connected', async () => {
  try {
    await applyConfig(await gladys.getConfig());
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Die Initialisierung ist fehlgeschlagen, prüfen Sie die Protokolle der Integration.',
        es: 'La inicialización ha fallado, consulte los registros de la integración.',
      })
      .catch(() => {});
  }
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
  panel.stop();
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the Texecom integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});

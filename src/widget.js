// -----------------------------------------------------------------------------
// Dashboard widget `alarm_panel`: the essentials of the panel on one card —
// the link, the status of every area, the zones currently active or in
// tamper, and a "Refresh" button that asks the panel for its areas again.
//
// The content is a pure function of a snapshot of the panel (see
// panel.snapshot()), localized from the language Gladys sends: the tests
// check it against the SDK's validateWidgetContent.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, WIDGET_TEXT_VARIANTS } from '@gladysassistant/integration-sdk';
import { AREA_STATUS } from './devices/area.js';
import { ZONE_STATUS } from './protocol.js';

export const WIDGET_KEY = 'alarm_panel';
export const WIDGET_ACTIONS = { REFRESH: 'refresh' };

// The status component holds 10 rows: the link, then the first 9 areas.
const MAX_AREA_ROWS = 9;
const BODY_MAX_LENGTH = 300;

export const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  panel: { en: 'Panel', fr: 'Centrale', de: 'Zentrale', es: 'Central' },
  connected: { en: 'Connected', fr: 'Connectée', de: 'Verbunden', es: 'Conectada' },
  disconnected: { en: 'Disconnected', fr: 'Déconnectée', de: 'Getrennt', es: 'Desconectada' },
  notConfigured: {
    en: 'Not configured',
    fr: 'Non configurée',
    de: 'Nicht eingerichtet',
    es: 'Sin configurar',
  },
  armedAreas: {
    en: 'Armed areas',
    fr: 'Secteurs armés',
    de: 'Scharfe Bereiche',
    es: 'Áreas armadas',
  },
  activeZones: { en: 'Active zones', fr: 'Zones actives', de: 'Aktive Zonen', es: 'Zonas activas' },
  tampers: { en: 'Tampers', fr: 'Autoprotections', de: 'Sabotagen', es: 'Sabotajes' },
  refresh: { en: 'Refresh', fr: 'Actualiser', de: 'Aktualisieren', es: 'Actualizar' },
  activeList: {
    en: 'Active: ',
    fr: 'Actives : ',
    de: 'Aktiv: ',
    es: 'Activas: ',
  },
  tamperList: {
    en: 'Tamper: ',
    fr: 'Autoprotection : ',
    de: 'Sabotage: ',
    es: 'Sabotaje: ',
  },
  setupHint: {
    en: 'Enter the IP address of the ComIP or SmartCom module in the integration configuration.',
    fr: "Saisissez l'adresse IP du module ComIP ou SmartCom dans la configuration de l'intégration.",
    de: 'Geben Sie die IP-Adresse des ComIP- oder SmartCom-Moduls in der Konfiguration der Integration ein.',
    es: 'Introduzca la dirección IP del módulo ComIP o SmartCom en la configuración de la integración.',
  },
  offlineHint: {
    en: 'The panel does not answer: the statuses below may be out of date.',
    fr: 'La centrale ne répond pas : les états ci-dessous peuvent être périmés.',
    de: 'Die Zentrale antwortet nicht: Die folgenden Zustände können veraltet sein.',
    es: 'La central no responde: los estados siguientes pueden estar desactualizados.',
  },
};

// Area status -> label and color.
export const AREA_STATUS_TEXTS = {
  [AREA_STATUS.DISARMED]: { en: 'Disarmed', fr: 'Désarmé', de: 'Unscharf', es: 'Desarmada' },
  [AREA_STATUS.ARMING]: {
    en: 'Exit delay',
    fr: 'Temporisation de sortie',
    de: 'Ausgangsverzögerung',
    es: 'Retardo de salida',
  },
  [AREA_STATUS.ARMED]: { en: 'Armed', fr: 'Armé', de: 'Scharf', es: 'Armada' },
  [AREA_STATUS.ENTRY]: {
    en: 'Entry delay',
    fr: "Temporisation d'entrée",
    de: 'Eingangsverzögerung',
    es: 'Retardo de entrada',
  },
  [AREA_STATUS.ALARM]: { en: 'ALARM', fr: 'ALARME', de: 'ALARM', es: 'ALARMA' },
  unknown: { en: 'Unknown', fr: 'Inconnu', de: 'Unbekannt', es: 'Desconocido' },
};

const AREA_STATUS_COLORS = {
  [AREA_STATUS.DISARMED]: WIDGET_COLORS.SUCCESS,
  [AREA_STATUS.ARMING]: WIDGET_COLORS.WARNING,
  [AREA_STATUS.ARMED]: WIDGET_COLORS.PRIMARY,
  [AREA_STATUS.ENTRY]: WIDGET_COLORS.WARNING,
  [AREA_STATUS.ALARM]: WIDGET_COLORS.DANGER,
};

/** The text of `texts` in `language` ('fr', 'fr-FR'...), English otherwise. */
export function pick(texts, language) {
  const lang = String(language ?? '')
    .slice(0, 2)
    .toLowerCase();
  return texts[lang] ?? texts.en;
}

/** Localized label of an area status code. */
export function areaStatusLabel(status, language) {
  return pick(AREA_STATUS_TEXTS[status] ?? AREA_STATUS_TEXTS.unknown, language);
}

function truncate(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Content of the `alarm_panel` widget.
 *
 * @param {{
 *   configured: boolean,
 *   connected: boolean,
 *   areas: { number: number, name: string, status: string | undefined }[],
 *   zones: { number: number, name: string, status: number | undefined }[],
 * }} snapshot
 * @param {string} language
 */
export function buildWidgetContent(snapshot, language) {
  const t = (texts) => pick(texts, language);
  const components = [];

  if (!snapshot.configured) {
    components.push({ type: 'text', variant: WIDGET_TEXT_VARIANTS.BODY, text: t(TEXTS.setupHint) });
  } else if (!snapshot.connected) {
    components.push({
      type: 'text',
      variant: WIDGET_TEXT_VARIANTS.CAPTION,
      text: truncate(t(TEXTS.offlineHint), 80),
    });
  }

  const armed = snapshot.areas.filter((area) =>
    [AREA_STATUS.ARMED, AREA_STATUS.ENTRY, AREA_STATUS.ALARM].includes(area.status),
  ).length;
  const inAlarm = snapshot.areas.some((area) => area.status === AREA_STATUS.ALARM);
  const active = snapshot.zones.filter((zone) => zone.status === ZONE_STATUS.ACTIVE);
  const tampered = snapshot.zones.filter((zone) => zone.status === ZONE_STATUS.TAMPER);

  components.push(
    {
      type: 'value',
      label: t(TEXTS.armedAreas),
      value: `${armed}/${snapshot.areas.length}`,
      icon: inAlarm ? 'alert-triangle' : armed > 0 ? 'lock' : 'unlock',
      color: inAlarm
        ? WIDGET_COLORS.DANGER
        : armed > 0
          ? WIDGET_COLORS.PRIMARY
          : WIDGET_COLORS.SUCCESS,
    },
    {
      type: 'value',
      label: t(TEXTS.activeZones),
      value: active.length,
      icon: 'activity',
      color: active.length > 0 ? WIDGET_COLORS.WARNING : WIDGET_COLORS.NEUTRAL,
    },
    {
      type: 'value',
      label: t(TEXTS.tampers),
      value: tampered.length,
      icon: 'tool',
      color: tampered.length > 0 ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
    },
  );

  const lines = [];
  if (active.length > 0) {
    lines.push(t(TEXTS.activeList) + active.map((zone) => zone.name).join(', '));
  }
  if (tampered.length > 0) {
    lines.push(t(TEXTS.tamperList) + tampered.map((zone) => zone.name).join(', '));
  }
  // One body text at most: the setup hint already takes it.
  if (lines.length > 0 && snapshot.configured) {
    components.push({
      type: 'text',
      variant: WIDGET_TEXT_VARIANTS.BODY,
      text: truncate(lines.join('\n'), BODY_MAX_LENGTH),
    });
  }

  let linkValue = TEXTS.notConfigured;
  if (snapshot.configured) {
    linkValue = snapshot.connected ? TEXTS.connected : TEXTS.disconnected;
  }
  components.push({
    type: 'status',
    items: [
      {
        label: t(TEXTS.panel),
        value: t(linkValue),
        icon: snapshot.connected ? 'wifi' : 'wifi-off',
        color: snapshot.connected ? WIDGET_COLORS.SUCCESS : WIDGET_COLORS.DANGER,
      },
      ...snapshot.areas.slice(0, MAX_AREA_ROWS).map((area) => ({
        label: truncate(area.name, 40),
        value: truncate(areaStatusLabel(area.status, language), 40),
        icon: 'shield',
        color: AREA_STATUS_COLORS[area.status] ?? WIDGET_COLORS.NEUTRAL,
      })),
    ],
  });

  if (snapshot.configured) {
    components.push({
      type: 'button',
      label: t(TEXTS.refresh),
      icon: 'refresh-cw',
      style: 'secondary',
      action: { key: WIDGET_ACTIONS.REFRESH },
    });
  }

  return { ttl_seconds: 60, components };
}

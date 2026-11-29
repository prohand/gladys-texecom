# Texecom

Follow your Texecom Premier / Premier Elite alarm panel in Gladys, on your local network: the zones (detectors) and the arming of the areas, in real time. No cloud, no account.

## What you need

- A Texecom Premier or Premier Elite panel with a **ComIP** or **SmartCom** module connected to your network.
- The communication port of the module set to **Crestron System** (engineer menu of the panel, usually done by your installer). A SmartCom already used by the Texecom Connect app cannot serve Gladys at the same time.
- A fixed IP address for the module (DHCP reservation in your router).

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **Texecom** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **Module IP address**: the address of the ComIP / SmartCom, e.g. `192.168.1.50`.
- **Port**: `10001` by default on a ComIP.
- **Areas**: the areas to follow, separated by commas, as `number:name`, e.g. `1:House, 2:Garage`.
- **Zones**: the zones to follow, as `number:name:type`, e.g. `1:Front door:opening, 2:Hall:motion, 3:Kitchen:smoke`. The type is `motion`, `opening`, `smoke`, `leak` or `vibration` (`motion` when omitted).

The panel only sends numbers: the names and types you write here are what Gladys shows. Save, then click **Test the connection**: the integration says whether the panel answers, and which areas are armed.

## Devices

Open the **Discovery** tab and add the devices:

- **Area**: _Armed_ (1 when armed, including the entry delay and the alarm), _Intruder alarm_ (1 while in alarm) and _Status_, a text among `disarmed`, `arming`, `armed`, `entry` and `alarm`.
- **Zone**: the detection (motion, smoke, leak, vibration: 1 when detected; opening: 1 when closed, 0 when open) and _Tamper_ (1 on a tamper).

Every value is read-only and updated as soon as the panel reports a change: use them in your scenes ("when the House area goes into alarm, turn on all the lights"). A zone shows its first value at its first change after the connection.

## Limits

- Monitoring only: arming and disarming from Gladys is not supported (same as the Home Assistant integration).
- The ComIP serves one client at a time.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-texecom/issues).

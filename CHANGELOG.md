# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.4.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.4.0] - 2026-11-30

- Maintenance release, no functional change.

## [1.3.0] - 2026-11-30

### Added

- Scene triggers: area status changed, alarm triggered, zone changed (active, back to rest, tamper), code or tag used on a keypad, panel connection lost or restored — with filters and scene variables.
- "Refresh the Texecom panel" scene action: asks the panel for its areas and returns the armed areas, the alarm and the status of a chosen area to the scene.
- "Texecom panel" dashboard widget: connection, status of each area, active zones and tampers, and a Refresh button.
- German and Spanish translations of the connection status and action messages.

### Changed

- `SECURITY.md` now names the Texecom integration and links to the Security tab of the repository.

## [1.2.0] - 2026-11-29

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-29

### Added

- First version of the Texecom integration, created from the Gladys JavaScript template.
- Local connection to Texecom Premier / Premier Elite panels through a ComIP or SmartCom module set to "Crestron System" (TCP, port 10001 by default), with automatic reconnection and a connection status shown in Gladys.
- Areas as devices: armed, intruder alarm and detailed status (disarmed, arming, armed, entry, alarm), refreshed every minute.
- Zones as devices: motion, opening, smoke, leak or vibration detection, and tamper, updated in real time.
- "Test the connection" action, reporting whether the panel answers and which areas are armed.
- User documentation in English, French, German and Spanish, and a cover image drawn for the integration.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The example devices, weather provider, scene action, scene trigger and dashboard widget of the template.

[Unreleased]: https://github.com/prohand/gladys-texecom/compare/v1.4.1...HEAD
[1.4.1]: https://github.com/prohand/gladys-texecom/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/prohand/gladys-texecom/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/prohand/gladys-texecom/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/prohand/gladys-texecom/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/prohand/gladys-texecom/releases/tag/v1.1.0

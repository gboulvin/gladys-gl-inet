# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

### Added

- GL.iNet router support over the local network (firmware 4.x JSON-RPC API, no cloud): connected clients, CPU temperature, memory usage, uptime and 2.4 GHz / 5 GHz Wi-Fi switches.
- Scene triggers `client_connected` and `client_disconnected`, scene actions `refresh`, `set_wifi` and `reboot`, and the `router_status` dashboard widget.
- Configuration: router address, user, admin password and refresh interval, with a "Test the connection" button.
- Manifest texts and documentation in English, French, German and Spanish, real catalog descriptions, a dedicated cover image.

### Changed

- The SDK `@gladysassistant/integration-sdk` is already at its latest version (0.16.1).

### Removed

- The demo code of the template (weather station, light, plug, switch, motion sensor, camera, Open-Meteo driver) with its manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-gl-inet/commits/main

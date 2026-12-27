# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.2] - 2026-12-27

### Fixed

- Memory growth: the date formatters are now reused instead of being created again for every date, which could fill the memory of the container over time.

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-11-30

### Added

- First version of the Too Good To Go integration, created from the Gladys JavaScript template.
- Login to the Too Good To Go account by e-mail: link of the e-mail or PIN code, session kept across restarts, token refreshed automatically.
- One device per favorite store (and per extra item id): bags available, price, original value, pickup window.
- Refresh of every favorite in one request, at a configurable interval (300 s by default, 120 s minimum).
- Scene triggers `bags_available`, `bags_sold_out` and `login_required`.
- Scene actions `refresh_favorites` and `get_store_bags`.
- Dashboard widget `favorites`: stores with bags, pickup windows, prices, account status, refresh button.
- Manifest and documentation in English, French, German and Spanish; `countries` limited to the countries Too Good To Go serves.
- Cover image drawn for the integration.

### Changed

- SDK `@gladysassistant/integration-sdk` checked at its latest version (0.16.1, already the template's).

### Removed

- The template examples: demo devices, Open-Meteo weather driver, `identify` action, `motion_detected` trigger, `identify_device` scene action, `demo_status` widget.

[Unreleased]: https://github.com/prohand/gladys-too-good-to-go/compare/v1.1.2...HEAD
[1.1.2]: https://github.com/prohand/gladys-too-good-to-go/compare/v1.1.1...v1.1.2
[1.1.1]: https://github.com/prohand/gladys-too-good-to-go/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-too-good-to-go/releases/tag/v1.1.0

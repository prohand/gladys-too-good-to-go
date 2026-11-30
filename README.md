# Too Good To Go

Surprise bags available at your favorite Too Good To Go stores, in Gladys: one device per favorite (bags available, price, original value, pickup window), scene triggers when bags come back or sell out, scene actions and a dashboard widget.

_Les paniers anti-gaspi disponibles dans vos magasins Too Good To Go favoris, dans Gladys._

Cloud integration: it logs in to your Too Good To Go account by e-mail (link or PIN code) and reads your favorites, like the Home Assistant integration. Too Good To Go has no official API; this project is not affiliated with Too Good To Go.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

## Install

From Gladys: **Integrations** → external integrations store → **Too Good To Go** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-too-good-to-go · Open in a codespace: https://codespaces.new/prohand/gladys-too-good-to-go

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-too-good-to-go:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)

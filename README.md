<div align="center">

<img src="static/images/ncmds-wordmark.svg" alt="NCMDS — No Code Markdown Documentation Sites" width="360"/>

# NCMDS

**Write Markdown. Publish your documentation. No frontend code required.**

[Live demo](https://ncmds.vercel.app/) · [Documentation](https://ncmds.vercel.app/docs) · [MIT License](LICENSE)

[![CI](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml/badge.svg)](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml)

</div>

NCMDS is an open-source documentation engine. Create your own independent site with Markdown and YAML, then deploy it to Vercel or a Node.js host. No fork or API key required.

## Quick start

Requires [Node.js 22.9+](https://nodejs.org/) and [Git](https://git-scm.com/downloads).

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [localhost:5000](http://localhost:5000). NCMDS is installed from GitHub using npm 11 to avoid a known npm 10 bootstrap issue.

## Make it yours

| Path | What to edit |
| --- | --- |
| `docs/` | Write Markdown pages. Numeric prefixes set their order. |
| `config/config.yaml` | Set your site name, author, description and optional theme. |
| `public/` | Add logos, images and custom assets. |

Navigation and tables of contents are generated automatically. Refresh after editing Markdown; restart the server after editing YAML.

## Publish

Run `npm run check` to validate your docs and `npm run build` to prepare the runtime. Commit your generated project (including its lockfile) to your own GitHub repository and [import it into Vercel](https://vercel.com/new) using the **Other** framework preset. Keep the generated configuration.

See the [deployment guide](docs/06-deployment.md) for Vercel, version pinning and other Node.js hosts.

## Features

- Automatic navigation, full-text search, backlinks and documentation insights.
- Responsive layout, light/dark mode, 19 color palettes and reader preferences.
- Markdown callouts, syntax highlighting, code controls and shareable heading links.
- Optional browser text-to-speech and AI chat (AI requires a provider and API key).

## Learn more

[Getting started](docs/02-getting-started.md) · [Configuration](docs/03-configuration.md) · [Markdown](docs/04-markdown-guide.md) · [Themes](docs/05-themes.md) · [Deployment](docs/06-deployment.md) · [Components](docs/07-components.md)

## Contributing

```bash
git clone https://github.com/edujbarrios/ncmds.git
cd ncmds
npm ci
npm test
npm run dev
```

Contributions and [bug reports](https://github.com/edujbarrios/ncmds/issues) are welcome.

Created by [Eduardo J. Barrios](https://github.com/edujbarrios) · [MIT License](LICENSE).

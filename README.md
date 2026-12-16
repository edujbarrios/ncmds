<div align="center">

<img src="static/images/ncmds-wordmark.svg" alt="NCMDS" width="300"/>

**Build a documentation website with Markdown. No coding required.**

[Live demo](https://ncmds.vercel.app/) · [Documentation](https://ncmds.vercel.app/docs) · [MIT License](LICENSE)

[![CI](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml/badge.svg)](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml)

</div>

NCMDS (No Code Markdown Documentation Sites) is an open-source documentation engine. Write Markdown, customize with YAML, and deploy to Vercel or any Node.js host. No fork or API key required.

## Quick start

Requires [Node.js 22.9+](https://nodejs.org/) and [Git](https://git-scm.com/downloads).

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [localhost:5000](http://localhost:5000). The CLI currently installs directly from GitHub.

## Make it yours

- `docs/` — write Markdown pages. Numeric prefixes control navigation order.
- `config/config.yaml` — set your site name, author, description and theme.
- `public/` — add images, logos and other assets (served at `/static/`).

Refresh after editing Markdown; restart the server after changing YAML.

## Publish

```bash
npm run check
npm run build
```

Push your generated project to GitHub (including `package-lock.json`), then import it in [Vercel](https://vercel.com/new). Select **Other** as the framework preset and keep the generated configuration.

NCMDS requires a Node.js runtime. See the [deployment guide](docs/06-deployment.md) for other hosts.

## Features

- Automatic navigation, table of contents, full-text search and link validation.
- Responsive themes, reader-controlled appearance (19 palettes, layouts and typography), and syntax highlighting.
- Backlinks, reading insights, optional AI chat and browser text-to-speech.

## Documentation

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

Created by [Eduardo J. Barrios](https://github.com/edujbarrios) · [MIT License](LICENSE)

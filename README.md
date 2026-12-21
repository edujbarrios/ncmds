<div align="center">

<img src="static/images/ncmds-wordmark.svg" alt="NCMDS" width="300"/>

**The intelligent, visual, no-code documentation platform.**

[Live demo](https://ncmds.vercel.app/) · [Documentation](https://ncmds.vercel.app/docs) · [MIT License](LICENSE)

[![CI](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml/badge.svg)](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml)

</div>

NCMDS (No Code Markdown Documentation Sites) is an open-source documentation platform. Create and maintain documentation visually with Studio or directly in Markdown, publish static or dynamic sites, explore your knowledge with search and Insights, and optionally ask AI grounded in your own documentation. No fork or API key required. Git and Markdown remain the source of truth.

## Quick start

Requires [Node.js 22.9+ (22.x) or 24.x](https://nodejs.org/) and [Git](https://git-scm.com/downloads).

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [localhost:5000](http://localhost:5000). The CLI currently installs directly from GitHub.

## Make it yours

### 1. Organize your Markdown files

Here is an example of a site with a few extra pages:

```text
my-docs/
├── docs/
│   ├── 01-index.md
│   ├── 02-getting-started.md
│   ├── 03-installation.md
│   └── guides/
│       ├── 01-usage.md
│       └── 02-examples.md
├── config/
│   └── config.yaml
├── public/             # Images, logos and assets
├── api/index.js
├── package.json
└── vercel.json
```

Add Markdown files and folders inside `docs/`. Explicit frontmatter `order` sets page order, with numeric filenames as a fallback; navigation and tables of contents are generated automatically.

For example, `docs/03-installation.md`:

```markdown
# Installation

Welcome to my project.

## Requirements

- Node.js
- Git
```

### 2. Configure your website

Edit `config/config.yaml`. Only three fields are needed:

```yaml
site_name: "My Project"
author: "Your Name"
description: "Documentation for my project"
```

Want a different theme? Add these optional settings:

```yaml
theme:
  preset: "navy"
  default: "dark"
  toggle_enabled: true
```

Everything else has sensible defaults. Readers can also personalize the appearance using **Customize** in the header. See the [configuration guide](docs/03-configuration.md) for more options.

Use `draft: true` in document frontmatter to keep unfinished Markdown out of published pages, search and AI retrieval. Hidden files and directories are also excluded. Assets in public directories remain public.

Add assets to `public/` (served at `/static/`). Refresh after editing Markdown; restart the server after changing YAML.

## Publish

```bash
npm run check
npm run build
```

Push your generated project to GitHub (including `package-lock.json`), then import it in [Vercel](https://vercel.com/new). Select **Other** as the framework preset and keep the generated configuration.

The default deployment runs Node.js. For static hosting, run `npm run build -- --static` in your generated project and publish `dist/site/`. Use `--base-path /my-docs` for subpath hosting, or `--hybrid` with a separate same-origin AI backend. See the [deployment guide](docs/06-deployment.md).

## Features

- Automatic navigation, table of contents, full-text search and link validation.
- Responsive themes, reader-controlled appearance (19 palettes, layouts and typography), and syntax highlighting.
- Backlinks, reading insights, optional whole-site AI assistant with citations, conversation history and streaming and browser text-to-speech.

## Documentation health and knowledge graph

Open Insights to explore real internal document connections, page-level health recommendations, and a transparent 0–100 quality score. Everything runs locally or in a static export; no external analytics or AI provider is required. `ncmds check --json` returns the complete health report for automation.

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

## Visual editor (Studio)

Inside a generated project, run `npx ncmds studio` and open the local session URL printed in your terminal. Edit Markdown with live previews, create and move pages, manage metadata, configure branding, theme colors, homepage and reader tools visually, upload images, check links and export static or hybrid documentation without manually editing configuration files. Studio runs only on localhost and never adds write endpoints to published documentation.

### Intelligent discovery

Optional OpenAI-compatible embeddings enable meaning-based search and hybrid AI citations. Configure `ai_chat.embeddings`, set `NCMDS_EMBEDDINGS_API_KEY`, then run `npx ncmds index` in a generated project and commit the derived index. Keyword search remains available without AI. Enable `ai_chat.gap_analytics` for anonymous, process-local retrieval-miss counts in Insights. See [configuration](docs/03-configuration.md) for privacy, limits and deployment details.

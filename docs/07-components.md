---
title: "Engine and components"
tags: [architecture, development, contributors]
difficulty: intermediate
---

# Engine and components

This guide is for contributors and advanced users. Creating a documentation website does not require editing NCMDS source code. Start with the [getting started guide](02-getting-started.md) if you are building your own site.

## Architecture

NCMDS is a server-rendered TypeScript application using Express, Markdown-it, Nunjucks and Highlight.js. The CLI generates project files and prepares runtime assets; the server renders pages from the project's Markdown and YAML.

```text
Your project
  docs/ + config/config.yaml + public/
                |
                v
       NCMDS Node.js engine
                |
       +--------+--------+
       |        |        |
      HTML    Search    QMD / ZIP
       |
   Local server or Vercel function
```

## Source repository

```text
bin/ncmds.cjs             CLI and project initializer
src/app.ts                Document discovery, rendering, graph and HTTP routes
src/server.ts             Local server entry point
src/qmd.ts                QMD link and heading rewriting
api/index.ts              Vercel entry point for the engine demo
config/config.yaml        Demo configuration and starter seed
docs/                     This documentation website
templates/                Nunjucks templates
static/                   Browser TypeScript, CSS and assets
scripts/copy-highlight.cjs  Copy local highlighting styles
tests/                    Regression and browser smoke tests
```

In generated user projects, the serverless entry point is api/index.js and the engine is installed as a dependency. Build/start copies the package's templates and browser assets into ncmds-runtime.

## Template components

| Component | Purpose |
| --- | --- |
| home.html | Configurable homepage and hero. |
| layout.html | Documentation page layout. |
| components/html/head.html | Metadata, theme variables and styles. |
| components/html/header.html | Branding, search and UI controls. |
| components/html/sidebar.html | Document navigation and export actions. |
| components/html/toc.html | Heading navigation. |
| components/html/backlinks.html | Incoming document references. |
| components/html/doc_navigation.html | Previous and next pages. |
| components/html/footer.html | Footer links and attribution. |
| components/html/ai_chat.html | Optional current-page chat widget. |
| components/html/export_buttons.html | QMD/ZIP download behavior. |
| components/html/text_to_speech_button.html | Browser read-aloud feature. |
| components/scripts/scripts.html | Theme, navigation and code-copy interactions. |
| insights_content.html | Site-wide documentation insights. |
| 404.html | Missing-document page. |

Templates receive configuration and rendered document information from the engine. Use YAML for ordinary customization. Generated runtime files are overwritten; to maintain custom templates, keep a separate trusted directory and set the template path explicitly. NCMDS does not currently have a plugin or component registration API.

## HTTP endpoints

These are the current application routes, not a separately versioned public SDK.

| Method and route | Purpose |
| --- | --- |
| GET / | Homepage. |
| GET /docs | Redirect to the first documentation page, or home if empty. |
| GET /docs/:path | Render a Markdown document. |
| GET /docs-assets/:path | Serve supported document-local images. |
| GET /static/:path | Serve public and engine assets. |
| GET /insights | Documentation insights dashboard. |
| GET /api/insights | Page count, broken links, orphan documents and incoming-link counts. |
| GET /api/search | Text and metadata search. |
| GET /api/ai-chat/status | AI availability and default model. |
| GET /api/ai-chat/models | Allowed model list when AI is enabled. |
| POST /api/ai-chat | Ask about current page content. |
| GET /export/config | Export UI configuration. |
| GET /export/qmd/all | Combined QMD document. |
| GET /export/qmd/bundle | ZIP containing the QMD and supported local images. |

Search accepts q, tag, difficulty, owner, writer and limit query parameters. The AI request expects question, page_content and an optional model in JSON. AI is optional, uses the configured external provider, and has input and rate limits.

The documentation graph is rebuilt when the file fingerprint changes. It detects internal Markdown links and heading references, not external network availability. Search uses a cached in-memory index of Markdown text and metadata; queries do not render pages. The document fingerprint is still checked on each request. The CLI command ncmds check uses the same graph to report broken links and malformed frontmatter.

## Develop the engine

Clone the engine only when contributing:

```bash
git clone https://github.com/edujbarrios/ncmds.git
cd ncmds
npm ci
npm test
npm run dev
```

Build with npm run build. In the source checkout this compiles backend and browser TypeScript and copies Highlight.js styles. The generated user project's build command instead prepares already-built runtime assets.

GitHub Actions runs regression tests on Node.js 22 and 24, packages NCMDS, creates and installs a separate site, and runs a Chromium smoke test. See [CI runs](https://github.com/edujbarrios/ncmds/actions).

Keep documentation, examples and tests aligned with the actual implemented behavior. Report issues through the [GitHub issue tracker](https://github.com/edujbarrios/ncmds/issues).

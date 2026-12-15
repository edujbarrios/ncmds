---
title: "Welcome to NCMDS"
tags: [documentation, overview]
difficulty: beginner
---

# Welcome to NCMDS

**Build and publish your own documentation website with Markdown.**

NCMDS (No Code Markdown Documentation Sites) is an open-source, server-rendered documentation engine for Node.js. Your Markdown files, YAML configuration and images live in your own project; the NCMDS engine is installed as a dependency.

Create a new site without forking or cloning the NCMDS repository. No HTML, CSS, database or AI account is required for the basic workflow.

## Quick start

Install [Node.js 22 or newer](https://nodejs.org/) and [Git](https://git-scm.com/downloads), then run:

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [http://localhost:5000](http://localhost:5000). Edit the Markdown files in `docs/` and customize `config/config.yaml`. Refresh the browser to see document changes.

The engine is currently installed directly from GitHub using npm; an npm registry release is not required. Keep the generated lockfile for reproducible installations.

## What you can do

| Feature | What NCMDS does today |
| --- | --- |
| Markdown pages | Discover Markdown files, generate page navigation and render headings, lists, tables, links and code. |
| Search | Search titles, content and metadata using text and filters. |
| Themes | Customize light and dark colors, logos, homepage and UI labels. |
| Documentation insights | Show backlinks, broken internal links, orphan pages, word counts and estimated reading time. |
| Export | Download Quarto Markdown (QMD), optionally bundled with local images in a ZIP. Render PDF, HTML or DOCX separately with Quarto. |
| Read aloud | Use the browser's speech synthesis when supported. |
| AI chat | Optionally ask questions about the current page using a configured external provider. Disabled in new sites. |
| Deployment | Run locally or deploy your own repository to Vercel or another Node.js host. |

The default Markdown mode escapes raw HTML. Syntax highlighting runs on the server with locally bundled CSS.

## Learn NCMDS

- [Getting started](02-getting-started.md): create a project, write pages and export documents.
- [Configuration](03-configuration.md): customize the generated YAML and optional features.
- [Markdown guide](04-markdown-guide.md): supported syntax, metadata, links and images.
- [Themes](05-themes.md): customize appearance without writing a theme from scratch.
- [Deployment](06-deployment.md): publish your own site using GitHub and Vercel.
- [Engine and components](07-components.md): technical architecture and contributor workflow.

Visit the [Insights dashboard](/insights) to see how this documentation site is connected.

## License and source

NCMDS is developed in TypeScript with Express, Markdown-it, Nunjucks and Highlight.js. It is under active development and released under the MIT license.

[GitHub repository](https://github.com/edujbarrios/ncmds) · [Report an issue](https://github.com/edujbarrios/ncmds/issues)

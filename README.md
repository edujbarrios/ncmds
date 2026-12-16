<div align="center">

<img src="static/images/ncmds-wordmark.svg" alt="NCMDS — No Code Markdown Documentation Sites" width="360"/>

# NCMDS

**Build and publish your own documentation website with Markdown.**

No Code Markdown Documentation Sites

[Live demo](https://ncmds.vercel.app/) · [Documentation](https://ncmds.vercel.app/docs) · [MIT License](LICENSE)

[![CI](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml/badge.svg)](https://github.com/edujbarrios/ncmds/actions/workflows/ci.yml)

</div>

NCMDS is an open-source documentation engine. Write Markdown, customize your site with YAML, and publish it on Vercel or any Node.js host. You do not need to fork or clone this repository to create your own website.

## Quick start

### 1. Create your site

Install [Node.js 22.9+](https://nodejs.org/) and [Git](https://git-scm.com/downloads), then run:

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [localhost:5000](http://localhost:5000). Your own documentation website is ready to customize. To use a different local port, run `npm run dev -- --port 8080`. Use `--host 0.0.0.0` only when you intentionally want network access.

NCMDS is currently installed directly from GitHub; the bootstrap command uses npm 11 to avoid a known npm 10 Git-package execution error. No registry release is required. The generated project is independent of the engine repository. Commit its lockfile for reproducible installs. For a deliberately pinned engine version, replace `#main` with a tested commit SHA in the install command and pass the same Git URL using `ncmds init my-docs --package-source <git-url>`.

### 2. Add your documentation

Your new project includes:

```text
my-docs/
├── docs/                 # Markdown pages
├── config/config.yaml    # Site name, appearance and settings
├── public/               # Your images and other static assets
├── api/index.js          # Vercel entry point
├── package.json          # NCMDS dependency and commands
└── vercel.json           # Deployment configuration
```

Edit `docs/01-index.md` and add new Markdown files. Navigation and tables of contents are generated automatically. Numeric prefixes control page order.

For example, create `docs/03-installation.md`:

```markdown
# Installation

Welcome to my project.

## Getting started

Write your documentation here.
```

Refresh the browser to see the new page. Put images in `public/` and reference them with paths such as `/static/logo.png`.

### 3. Customize your website

Edit the existing `config/config.yaml`:

```yaml
site_name: "My Project"
author: "Your Name"
description: "Documentation for my project"

# Optional: add hero settings only when you want to override the defaults.
```

That's the entire required configuration for a new site. NCMDS derives the homepage, navigation, text logo, footer and safe defaults automatically. Restart the development server after editing YAML. Add optional settings only when you need them; older full configurations still work.

### 4. Optional site defaults and features

**Readers control their own appearance.** The reading-preferences button lets every visitor choose a color palette from a visual grid with light/dark previews and real color swatches (including high contrast), standard/wide/compact layout, larger text, reading font and spacing. Light/dark mode and the distraction-free reading mode are also available. Preferences are stored in the visitor's browser, never in the site's YAML or an account.

In your existing `config/config.yaml`, change just these settings:

```yaml
theme:
  preset: "navy"       # navy, teal, violet, slate, contrast, ocean, emerald, amber, rose, graphite, sepia, nord, mint, copper, plum, olive, indigo, sand, ice
  default: "dark"      # dark or light
  toggle_enabled: true

text_to_speech:
  enabled: true        # Listen button (browser speech synthesis)

ai_chat:
  enabled: true        # Ask AI button; off by default in new projects
  api_key: "${LLM7_API_KEY}"
```

**Listen** needs no API key. **Ask AI** requires a configured provider and its key (the generated config uses LLM7.io). Set `LLM7_API_KEY` in your environment or under Vercel → Project Settings → Environment Variables. For local development, set it in your terminal before running `npm run dev` (PowerShell: `$env:LLM7_API_KEY = "your-key"`; macOS/Linux: `export LLM7_API_KEY="your-key"`). Never commit a key. Restart after changing YAML.

Change the preset to recolor the homepage, navigation, search and buttons together. Optionally override individual colors in `theme.dark` or `theme.light`; explicit overrides take precedence. For custom CSS, add `public/custom.css` and set `theme.custom_css: "/static/custom.css"`.

[Theme guide](docs/05-themes.md) · [AI and Listen configuration](docs/03-configuration.md)

### Your own logo and favicon

Put your own images in `public/` and edit the existing YAML sections:

```yaml
logo:
  type: "image"
  image_path: "/static/logo.png"
  image_alt: "My project"
  favicon_path: "/static/favicon.png"

hero:
  logo_path: "/static/wordmark.png"
  logo_alt: "My project documentation"
```

Leave the hero logo path empty to display the project name and tagline as text. New projects do not inherit NCMDS branding.

<img src="static/images/ncmds-mark.svg" width="48" alt="NCMDS geometric N mark"/>

The official NCMDS site uses the same monochrome black-on-white N mark as its header icon and SVG favicon.


### Configure the sections of your site

The minimal three-key YAML is still sufficient. To customize your site's built-in sections, add only the options you need:

```yaml
sections:
  breadcrumbs: true
  metadata: false
  taxonomy: false
  backlinks: true
  previous_next: true
  insights: false

ui_text:
  sidebar_title: "User guide"
  toc_title: "On this page"
  search_placeholder: "Find a page…"
  reading_mode: "Focus mode"
  exit_reading_mode: "Exit focus mode"
  error_404_heading: "Page not found"

hero:
  project_name: "My Project"
  tagline: "Learn at your own pace"

footer:
  links:
    - title: "Resources"
      items:
        - text: "Documentation"
          url: "/docs"
```

All 18 section switches default to enabled. Authors choose what sections are available and their content; readers select their preferred palette, layout and text size in the browser. The page structure remains consistent. See the [complete configuration guide](docs/03-configuration.md#optional-site-sections) for the available switches and labels.

## Check your documentation

From your project directory, run:

```bash
npx ncmds check
npx ncmds check --json
```

This checks internal links, heading anchors and YAML frontmatter. It exits with status 1 when errors are found, so it can also be used in CI. Orphan pages are reported separately and do not fail the check. Newly generated projects also have `npm run check`.

## Deploy your own site to Vercel

### 1. Push your project to GitHub

Stop the development server with Ctrl+C and run `npm run build` to prepare your site.

Create a new, empty repository in [your GitHub account](https://github.com/new). From the `my-docs` directory:

```bash
git init
git add .
git commit -m "Create my documentation site"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/my-docs.git
git push -u origin main
```

Replace `YOUR_USERNAME` and the repository name with your own. Commit the generated `package-lock.json` to keep installations reproducible. Generated runtime files and dependencies are excluded by the supplied .gitignore.

### 2. Import your repository into Vercel

1. Open [Vercel](https://vercel.com/new) and sign in.
2. Import your **my-docs** repository, not the NCMDS engine repository.
3. Select **Other** as the Framework Preset. Keep the root directory at your project root and the generated `vercel.json`.
4. Leave the install command at its default and use `npm run build` as the build command (already configured).
5. Click **Deploy**.

Vercel will provide a public URL for your website. Future pushes to your connected production branch trigger new deployments.

No API key or external AI service is needed to run a new NCMDS site.

## Features

- Markdown pages, automatic folder-based navigation, page filtering, breadcrumbs and a responsive table of contents.
- Shareable heading links, code wrapping controls, keyboard navigation and a print-friendly layout.
- Reader-controlled accessibility: 19 color palettes plus the site default, high-contrast colors, three layouts, larger text and persistent local preferences.
- Responsive light and dark themes with local syntax highlighting.
- Full-text search with metadata filters, backlinks and documentation insights.
- Optional AI chat and browser text-to-speech.
- Raw Markdown HTML disabled by default.

AI chat sends page text and questions to the configured provider. Enable it only if appropriate for your content.

## Documentation

[Getting started](docs/02-getting-started.md) · [Configuration](docs/03-configuration.md) · [Markdown](docs/04-markdown-guide.md) · [Themes](docs/05-themes.md) · [Deployment](docs/06-deployment.md)

## Contributing

To develop NCMDS itself rather than create a documentation site:

```bash
git clone https://github.com/edujbarrios/ncmds.git
cd ncmds
npm ci
npm test
npm run dev
```

NCMDS is under active development. Contributions and [bug reports](https://github.com/edujbarrios/ncmds/issues) are welcome.

Created by [Eduardo J. Barrios](https://github.com/edujbarrios). Released under the [MIT License](LICENSE).

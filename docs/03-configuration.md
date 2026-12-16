---
title: "Configuration"
tags: [configuration, yaml, security]
difficulty: beginner
---

# Configuration

Edit the generated `config/config.yaml` in your own NCMDS project. The initializer generates only site_name, author and description. All other keys below are optional; add only the settings you want to override. Existing full YAML configurations continue to work.

Configuration is read at process startup. Restart the local server after editing it, or redeploy on your host.

## Site identity and homepage

```yaml
site_name: "My Project"
author: "Your Team"
description: "Documentation for My Project"

html:
  language: "en"

logo:
  type: "image"
  image_path: "/static/logo.png"
  image_alt: "My Project logo"
  favicon_path: "/static/favicon.png"
  width: 32
  height: 32

hero:
  enabled: true
  project_name: "My Project"
  logo_path: ""  # Optional full wordmark, e.g. /static/wordmark.png
  logo_alt: "My Project documentation"
  tagline: "Build something great"
  description: "Learn how to use My Project."
  buttons:
    - text: "Read the docs"
      url: "/docs/01-index"
      icon: "book"
      style: "primary"
```

Place the logo file in `public/logo.png` and your favicon in `public/favicon.png`. For a text logo, set `logo.type: "text"` and `logo.text` instead. The optional hero logo replaces the visible homepage name and tagline; use descriptive alternative text. With an empty hero logo path, the regular text title and tagline are displayed.

You can optionally add homepage badges, feature labels, cards, visual effects and grouped footer links. Update their URLs to match your pages. Navigation inside the docs is generated from Markdown files, not from homepage or footer links.

## Themes and highlighting

```yaml
theme:
  preset: "navy"   # navy, teal, violet, slate, contrast
  default: "light"
  toggle_enabled: true

highlighting:
  theme_dark: "atom-one-dark"
  theme_light: "atom-one-light"

features:
  syntax_highlighting: true
```

A preset supplies the initial complete light and dark palettes. Readers can select their own palette, including high contrast, and change their layout and text size in the header without editing YAML. You may optionally override individual six-digit hex colors under theme.light or theme.dark; explicit overrides take precedence. Older projects with complete palettes can remove those blocks to use a preset without overrides. Set theme.custom_css to /static/custom.css if you maintain public/custom.css. Highlight.js CSS is included locally; no CDN version is needed. See [themes](05-themes.md).

## UI controls and labels

```yaml
ui_controls:
  sidebar_toggle: true
  toc_toggle: true

ui_text:
  sidebar_title: "Documentation"
  toc_title: "On this page"
  nav_previous: "Previous"
  nav_next: "Next"
  copy_button: "Copy"
  copy_button_copied: "Copied!"
```

These settings control the sidebar/TOC toggle buttons and individual interface labels. They do not disable the navigation or TOC itself. Search and table of contents are built in.

Some legacy keys in the supplied YAML are not enforced by the current runtime: `features.search`, `features.table_of_contents`, `features.auto_reload` and `server.debug`. Do not rely on them to disable features or enable hot reload/error handling. The syntax-highlighting flag is implemented.

## Server and directories

```yaml
server:
  host: "127.0.0.1"
  port: 5000
```

The local listener uses these values unless the HOST or PORT environment variable overrides them. Set the host to `0.0.0.0` only when intentionally exposing the server to a network or when a Node.js host requires it. Vercel invokes the Express app directly.

The runtime supplies these paths by default relative to your generated project root:

```yaml
directories:
  docs: "docs"
  templates: "ncmds-runtime/templates"
  static: "ncmds-runtime/static"
```

Leave the generated runtime paths unchanged for normal use. Site-specific public assets belong in `public/`, served at the static URL prefix. Engine source checkouts instead use their source templates and static directories.

## Markdown security

```yaml
markdown:
  allow_html: false
```

Raw HTML is disabled by default, so HTML in Markdown is displayed as escaped text. Frontmatter is parsed as plain YAML, not executed as code. Enable raw HTML only for fully trusted authors.

This is not a general-purpose sandbox. Site configuration, templates, public assets and external rendering tools must be trusted. Remote images may still cause browser network requests.

## Read aloud

```yaml
text_to_speech:
  enabled: true
  ui:
    button_text: "Listen"
    button_text_stop: "Stop"
    button_aria_label: "Read page content aloud"
  speech:
    rate: 1.0
    pitch: 1.0
    language: "en-US"
```

This feature uses the browser Web Speech API. Voice availability and quality depend on the browser and operating system. The application clamps rate to 0.1–10 and pitch to 0–2.

## Optional AI chat

New projects have AI disabled. If you want to enable it, update the existing configuration:

```yaml
ai_chat:
  enabled: true
  api_url: "https://api.llm7.io/v1/chat/completions"
  api_key: "${LLM7_API_KEY}"
  model: "gpt-4o-mini"
  allowed_models: ["gpt-4o-mini"]
  provider: "LLM7.io"
  behavior:
    max_tokens: 1000
    temperature: 0.7
    context_max_length: 8000
    system_prompt: "Answer questions about the provided documentation."
```

Choose model IDs actually supported by your provider. The default model is always allowed; add other model IDs to the allowlist if you want the selector to offer them. NCMDS uses a compatible chat-completions API and a model-list endpoint derived from its URL.

Set the key in your shell environment or Vercel project settings. Do not commit credentials. For example, on macOS/Linux:

```bash
export LLM7_API_KEY="your-key"
npm run dev
```

On PowerShell:

```powershell
$env:LLM7_API_KEY = "your-key"
npm run dev
```

The runtime resolves environment placeholders in configuration; LLM7_API_KEY overrides the configured key when set. The example environment file is a reference, not automatically loaded by the current CLI.

AI receives the question and text of the current page from the browser. It is not a whole-site retrieval engine, does not send chat history, and returns a completed response rather than streaming tokens. Do not enable it for confidential content without reviewing the provider and data policy.

The current server limits AI requests to 20 per minute per rate-limit key, questions to 4,000 characters and upstream requests to 8 seconds. Rate limiting is in memory, not a distributed quota; production users may need additional abuse and cost controls.

## Further reading

[Markdown](04-markdown-guide.md) · [Themes](05-themes.md) · [Deployment](06-deployment.md)

## Optional site sections

The three-key starter YAML remains valid. Add any of these switches (all default to true):

```yaml
sections:
  search: true
  sidebar: true
  sidebar_filter: true
  toc: true
  breadcrumbs: true
  metadata: true
  taxonomy: true
  backlinks: true
  previous_next: true
  reading_preferences: true
  reading_mode: true
  share_page: true
  image_viewer: true
  heading_links: true
  code_tools: true
  progress: true
  footer: true
  insights: true
ui_text:
  search_placeholder: "Find a page…"
  docs_label: "Documentation"
  filter_pages: "Filter pages…"
  reading_mode: "Focus mode"
  exit_reading_mode: "Exit focus mode"
  insights_title: "Documentation health"
  error_404_heading: "Page not found"
```

Existing `hero`, `logo`, `footer.links`, `theme`, `ui_text`, `text_to_speech` and `ai_chat` settings remain valid. Set `hero.enabled: false` for a simple landing page. Search and insights flags also disable their public endpoints. These flags control presentation, not access to Markdown documents. Reader settings are local and do not write YAML. Built-in section structure and order remain fixed.

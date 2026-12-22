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

New projects have AI disabled. Configure any supported provider on the server using its protocol, endpoint, model and credentials. No frontend or code changes are required.

### OpenAI-compatible APIs

```yaml
ai_chat:
  enabled: true
  protocol: "openai-compatible"
  provider: "OpenAI"
  api_url: "https://api.openai.com/v1/chat/completions"
  api_key: "${NCMDS_AI_API_KEY}"
  model: "gpt-4o-mini"
  allowed_models: ["gpt-4o-mini"]
  behavior:
    max_tokens: 1000
    temperature: 0.7
    context_max_length: 8000
    system_prompt: "Answer questions about the provided documentation."
```

The same protocol supports compatible endpoints from LLM7, OpenRouter, Groq, DeepSeek, Mistral, Azure OpenAI and local servers such as Ollama, LM Studio or vLLM. Set the exact endpoint and model ID from your provider. For Azure endpoints that use an API-key header, set `auth: "api-key"`. Use `headers` for administrator-defined additional headers (environment placeholders are supported). The default model is always allowed; add other model IDs to `allowed_models` to offer them in the selector. Optional model discovery uses the same-origin `models_url`, or derives /models from /chat/completions; set `models_url: false` to skip discovery. Native protocols use the configured allowlist directly.

### Anthropic native Messages API

```yaml
ai_chat:
  enabled: true
  protocol: "anthropic"
  provider: "Anthropic"
  api_url: "https://api.anthropic.com/v1/messages"
  api_key: "${NCMDS_AI_API_KEY}"
  model: "YOUR_CLAUDE_MODEL_ID"
```

### Google Gemini native GenerateContent API

```yaml
ai_chat:
  enabled: true
  protocol: "gemini"
  provider: "Google Gemini"
  api_url: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
  api_key: "${NCMDS_AI_API_KEY}"
  model: "YOUR_GEMINI_MODEL_ID"
```

The server substitutes the selected model into the URL. The default authentication is x-goog-api-key.

### OpenAI Responses API

```yaml
ai_chat:
  enabled: true
  protocol: "openai-responses"
  provider: "OpenAI"
  api_url: "https://api.openai.com/v1/responses"
  api_key: "${NCMDS_AI_API_KEY}"
  model: "YOUR_OPENAI_MODEL_ID"
  behavior:
    temperature: null
```

Set `temperature: null` to omit that parameter for models that do not support it. For Chat Completions models requiring max_completion_tokens rather than max_tokens, set `behavior.token_parameter: "max_completion_tokens"`.

### Local Ollama (no API key)

```yaml
ai_chat:
  enabled: true
  protocol: "openai-compatible"
  provider: "Ollama"
  api_url: "http://127.0.0.1:11434/v1/chat/completions"
  auth: "none"
  model: "llama3.2"
```

The Ollama server must be running and reachable by NCMDS. A cloud deployment cannot reach your laptop's localhost. Use HTTPS for remote providers; only use unencrypted HTTP on trusted local networks.

### Credentials and security

Set NCMDS_AI_API_KEY in your shell or hosting environment (do not commit keys):

```bash
export NCMDS_AI_API_KEY="your-key"
npm run dev
```

On PowerShell:

```powershell
$env:NCMDS_AI_API_KEY = "your-key"
npm run dev
```

The runtime supports arbitrary environment placeholders, for example `${ANTHROPIC_API_KEY}`. NCMDS_AI_API_KEY overrides the configured key when set. LLM7_API_KEY is supported for backwards compatibility, but only overrides the key for api.llm7.io. The example environment file is a reference, not automatically loaded by the current CLI. Authentication defaults to bearer for OpenAI-compatible and Responses, x-api-key for Anthropic, and x-goog-api-key for Gemini. Set auth to bearer, api-key, x-api-key, x-goog-api-key or none explicitly to override it.

Only trusted administrators can configure the endpoint, headers and model allowlist. API credentials stay server-side; redirects are not followed. One provider is configured per site; other API protocols require an adapter or an OpenAI-compatible gateway.

The assistant retrieves relevant passages from the entire documentation on the server using a cached, dependency-free keyword index (BM25). It returns source links with page and heading anchors, and does not trust client-supplied page content. The widget sends up to six recent conversation messages for follow-up questions and streams answer tokens when the provider supports streaming. Readers can select a difficulty level or summarize the current page. Do not enable it for confidential content without reviewing the provider and data policy.

The server limits AI requests to 20 per minute per rate-limit key and questions to 4,000 characters. Upstream requests default to 8 seconds; set `behavior.request_timeout_ms` to a value compatible with your hosting platform (up to 120 seconds, capped at 25 seconds on Vercel to leave headroom for its generated 30-second function). Set `behavior.streaming: false` for providers without streaming support. Rate limiting is in memory, not a distributed quota; production users may need additional abuse and cost controls.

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

## Versioned and multilingual documentation

Collections are optional. Keep the existing Markdown workflow, grouping documents in separate folders by version and language. For example, put matching files in `docs/v1/en/`, `docs/v2/en/` and `docs/v2/es/`:

```yaml
documentation:
  default_collection: v2-es
  collections:
    - id: v1-en
      version: "1.0"
      language: en
      path: v1/en
      label: v1 · English
    - id: v2-en
      version: "2.0"
      language: en
      path: v2/en
      label: v2 · English
    - id: v2-es
      version: "2.0"
      language: es
      path: v2/es
      label: v2 · Español
      ui_text:
        sidebar_title: Documentación
        search_placeholder: Buscar documentación
        docs_label: Documentación
```

The version/language selector links to the matching relative page in each collection, or its first published page if no counterpart exists. The sidebar, previous/next navigation, search and AI retrieval are scoped to the current collection. The global Insights view still covers every published page. Collection roots and the configured default documentation entry point work in static builds. Page language and alternate-language links reflect the selected collection. Supply translated Markdown and optional localized UI strings yourself; NCMDS does not automatically translate content or create frozen version copies.

### Optional semantic search and coverage signals

Enable embeddings independently from the chat provider:

```yaml
ai_chat:
  embeddings:
    enabled: true
    api_url: https://api.openai.com/v1/embeddings
    model: text-embedding-3-small
    min_similarity: 0.65
  gap_analytics: true
```

Set `NCMDS_EMBEDDINGS_API_KEY` in your shell and deployment environment (or use `auth: none` for a trusted keyless local provider). Run `npx ncmds index` in your documentation project to generate `config/semantic-index.json` and commit that file for deployment. In a source checkout, build first and run `node bin/ncmds.cjs index`. Rebuild the index when public documentation or the embedding model changes. Existing pages with unchanged passages still work if the index is partially stale; changed or removed passages are ignored. The index contains derived vectors and content fingerprints, not API keys. Only public passages are sent to the configured OpenAI-compatible embedding endpoint. Indexing is an explicit, potentially billable operation (up to 2,000 passages and 32 MB).

The live search dropdown offers **Search by meaning (AI)**, an explicit action that sends the query to your embedding provider. Normal typing uses local keyword search. AI chat also uses hybrid lexical + semantic retrieval when a usable index exists. Provider errors, missing indexes, and model changes fall back to keyword retrieval. Version/language scoping and metadata filters remain active. Static exports use keyword search only; no provider credentials are exposed to the browser. Tune the similarity threshold for your chosen model.

When `gap_analytics: true`, live Insights and `/api/insights` show anonymous counts of chat requests for which retrieval found no sources, grouped by the current public page where available. No question text, IP addresses, or user identities are retained. The counts are public, opt-in and process-local; they reset on restart and are not aggregated across Vercel instances. They are review signals rather than proof of missing content. Static exports do not include these counts.

Studio also provides a visual **Languages & versions** settings category. Add a collection with an identifier, version, language tag and existing documentation folder, then select the default collection. Optional translated interface labels override the global **Interface text** settings. Studio validates unique identifiers, version/language pairs, non-overlapping folders and the default selection before writing YAML. Removing a collection configuration does not remove any Markdown files.

Use **Compare / copy collections** above the Studio document list to compare two saved collections by relative Markdown paths. Studio distinguishes missing counterparts, published pages, drafts, and invalid metadata. Review the comparison before choosing **Copy as drafts**: only missing Markdown is created, with its folder structure and unpublished draft status preserved. Existing translations and versions are not overwritten. If the configuration or compared documents change, Studio requires a fresh comparison. This creates local drafts, not automatic translations; review content, relative links and assets (images and other non-Markdown files are not copied) before clearing the Draft setting and publishing.

### Configure AI visually in Studio

Under **Site settings → AI assistant**, choose the provider protocol, API endpoint, model, allowlist, authentication, and response behavior. The credential source can retain the existing configuration, replace the YAML credential with the `NCMDS_AI_API_KEY` environment reference, or remove the configured value. Actual secret values are never sent through the Studio settings API. For advanced URLs containing unexpected query parameters or credentials, the existing endpoint is hidden and preserved until explicitly replaced. Configure environment variables in your shell and deployment platform; Studio cannot set secrets in your hosting account.

Under **Intelligent search**, configure the independent embeddings provider and the `NCMDS_EMBEDDINGS_API_KEY` environment reference, opt into retrieval-gap metrics, and save. **Generate semantic index** explicitly invokes the local index command after confirmation, sends public documentation passages to the chosen provider, and may incur charges. Select the generated config/semantic-index.json in Studio’s Publish with Git dialog or commit it manually to publish it. The button never invokes a provider automatically when changing or saving settings. Provider headers and advanced model-discovery configuration remain supported in YAML.

### Visual homepage and navigation

In Studio, **Homepage** includes ordered action buttons, feature highlights, and cards; **Navigation & footer** includes header links and nested footer groups. New links accept site-root paths, anchors, or HTTP(S) URLs without embedded credentials. Site-root links are rewritten during static export under a base path. The optional header menu uses `header.links` entries with `text`, `url`, and optional `external` (opens a new tab). It is hidden when empty. Reordering retains comments and unknown properties on retained YAML entries; removing an entry intentionally removes its settings. No documents are modified.


### Reuse images in Studio

Open **Media library** from the document sidebar, or use **Image** in the editor toolbar to upload or reuse an image with alternative text. Shared images under `public/images/` and existing raster images within your configured documentation directory are searchable and can be previewed without sending files to external services. **Choose image** in site settings reuses shared images for the site logo, favicon and hero; upload new images from the same picker. New uploads support PNG, JPEG, GIF, WebP, AVIF and BMP (up to 5 MB), check the file signature, and never replace an existing file. Studio can preview images up to 5 MB and lists up to 1,000 images. Images are saved immediately, but the document or setting must still be saved separately. Renaming and deleting assets are not available in the library yet, to avoid breaking existing references.

### Check and repair documentation in Studio

Choose **Check docs** to run the same checker as `ncmds check --json` on your saved, published documentation. Studio displays the health score, broken local document links and images, metadata errors, orphan counts, and quality suggestions. Open the source page or choose **Repair** to select a published document and optional heading, or an existing image. A correction is staged in the editor: review the preview and save the document, then run the check again. Studio refuses repeated or ambiguous destinations when it cannot guarantee a single safe Markdown change; use the **Open page** action to review those manually. Drafts are excluded by the publication checker and external URLs are not contacted.

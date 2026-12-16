---
title: "Markdown guide"
tags: [markdown, syntax, metadata, search]
difficulty: beginner
---

# Markdown guide

NCMDS uses Markdown-it with heading anchors, automatic URL linking and server-side Highlight.js. Write ordinary Markdown; no custom markup language is required.

## Basic syntax

```markdown
# Page title

## Section

**Bold**, *italic*, ~~strikethrough~~ and `inline code`.

- First item
- Second item

1. First step
2. Second step

> A quotation or note.
```

Headings from H1 to H3 appear in the generated table of contents. All rendered headings receive IDs; repeated headings get unique suffixes. Use a single H1 for the main topic when possible.

## Code blocks

Use fenced blocks with a language identifier:

````markdown
```javascript
console.log("Hello, NCMDS!");
```
````

Result:

```javascript
console.log("Hello, NCMDS!");
```

Recognized languages are highlighted by Highlight.js on the server. Unknown languages remain plain code. Code is displayed, never executed by NCMDS.

## Tables

```markdown
| Command | Purpose |
| --- | --- |
| npm run dev | Start locally |
| npm run build | Prepare runtime assets |
```

| Command | Purpose |
| --- | --- |
| npm run dev | Start locally |
| npm run build | Prepare runtime assets |

## Links and heading references

Use relative Markdown paths when linking documentation files. For example:

```markdown
[Configuration](03-configuration.md)
[Security](03-configuration.md#markdown-security)
[Current section](#links-and-heading-references)
```

Existing internal document links are rewritten to the site's documentation routes. Relative links work in nested folders. Absolute documentation routes, external URLs and same-page anchors are also supported.

Headings use lowercase IDs with spaces converted to hyphens; Unicode letters are retained. The renderer generates the actual IDs, including suffixes for duplicates. Copy the desired heading link when in doubt.

The Insights dashboard checks internal document links and heading references. External links are not fetched or checked for HTTP status.

## Images and other assets

For site-wide assets, place a file in `public/images/logo.png` and reference it as:

```markdown
![Project logo](/static/images/logo.png)
```

For document-relative images, put an image inside the docs folder, for example `docs/images/diagram.png`, and write:

```markdown
![Architecture diagram](images/diagram.png)
```

The image resolver supports PNG, JPEG, GIF, WebP, AVIF and BMP. SVG resolution through the document-asset/export pipeline is enabled only in trusted raw-HTML mode. Use a raster format for predictable portable exports. Files outside the allowed asset roots are not included in the QMD bundle.

Remote HTTPS images use ordinary Markdown syntax and are loaded by the browser if reachable. They are not downloaded into export bundles.

## YAML frontmatter and page ordering

Place plain YAML between delimiter lines at the very beginning of the file:

```markdown
---
title: "API Authentication"
tags: [api, auth]
difficulty: intermediate
owner: backend-team
writer: alice
order: 20
---

# API Authentication
```

| Field | Effect |
| --- | --- |
| title | Navigation label and browser page title. |
| tags | List of tags or comma-separated tags. |
| difficulty | Displayed metadata and search filter. |
| owner | Document owner and search filter. |
| writer | Writer metadata; author and writter are accepted fallback keys. |
| order | Numeric navigation order, unless overridden by a numeric filename prefix. |

Without an explicit title, navigation uses the first heading or filename. If a filename begins with a numeric prefix, such as 02-guide.md, that number overrides frontmatter order. Other pages default to order 999; ties use title order.

Tags default to documentation, difficulty to general, and owner/writer to the configured site author when not set.

## Search and insights

Search looks for case-insensitive text matches in titles, Markdown content and metadata. Title matches rank higher than content matches. Filter values are exact case-insensitive matches.

Try these examples in the search bar:

```text
authentication
tag:api authentication
difficulty:beginner
owner:backend-team writer:alice
```

Filters use single-token values and may be combined. This is text search, not semantic or fuzzy search.

Open the [Insights dashboard](/insights) to see broken internal references, orphan documents, recent file modification times and estimated reading statistics. Backlinks are displayed on individual pages. File modification times reflect the filesystem or deployment, not necessarily Git commit dates. Orphans are pages with no incoming document link (the first navigation page is excluded).

## Supported and unsupported features

| Syntax | Current behavior |
| --- | --- |
| CommonMark headings, lists, blockquotes, links, images and code | Supported. |
| Pipe tables and strikethrough | Supported. |
| Reference-style Markdown links | Supported in the web renderer. Export support has limitations. |
| Task lists | Ordinary list text; no task-checkbox plugin installed. |
| Admonition directives, footnotes, Mermaid, LaTeX math | No dedicated rendering extensions installed. |
| Raw HTML | Escaped by default; optional for trusted authors. |
| Executable code blocks | Not executed by the documentation engine. |

Use blockquotes for notes and warnings instead of unsupported admonition directives. Markdown written for other tools may require adaptation.

[Getting started](02-getting-started.md) · [Configuration](03-configuration.md)

## Callouts

Use the same alert syntax as GitHub to highlight important information without enabling raw HTML:

```markdown
> [!NOTE]
> Useful context for the reader.

> [!TIP]
> A shortcut or recommended approach.

> [!WARNING]
> Check your configuration before proceeding.
```

All five kinds are supported: NOTE, TIP, IMPORTANT, WARNING and CAUTION. Callouts preserve inline Markdown formatting, links, lists and code blocks.

> [!TIP]
> You can use **Markdown formatting** inside a callout, including links to other documents.

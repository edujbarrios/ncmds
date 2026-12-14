<div align="center">

# No Code Markdown Documentation Sites

<img src="images/logo.png" alt="NCMDS Logo" width="400"/>

**Create beautiful documentation sites with just Markdown**

🌐 **[Live Demo](https://ncmds.vercel.app/)** | 📖 [Documentation](https://ncmds.vercel.app/)

![On Active Development](https://img.shields.io/badge/Status-On%20Active%20Development-0D8B8B?style=for-the-badge&logo=github&logoColor=white)
![Unstable Versions](https://img.shields.io/badge/Versions-Unstable-0D8B8B?style=for-the-badge&logo=exclamation&logoColor=white)
![AI Integration](https://img.shields.io/badge/AI%20Integration-LLM7.io-0D8B8B?style=for-the-badge&logo=openai&logoColor=white)

</div>

<img src="images/mainpage_v4.png" alt="Main View"/>

## Overview

NCMDS is a zero-configuration documentation site builder that converts Markdown files into beautiful, dark-themed documentation websites with automatic navigation, AI-powered assistance, and an optimized reading experience.

**Author:** Eduardo J. Barrios ([edujbarrios](https://github.com/edujbarrios))

## ✨ Key Features

- 🏠 **Local-First** - Runs on localhost by default, no cloud required
- 🤖 **AI-Powered Chat** - Ask questions about documentation with built-in AI assistant and switchable models
- 📤 **Export Functionality** - Export to QMD (Quarto Markdown), then render PDF, HTML or DOCX with Quarto
- 🧭 **Backlinks + Insights** - See which pages reference a doc, and a site-wide dashboard with link health
- 🎨 **Dark Theme** - Optimized for comfortable reading and coding
- 📱 **Responsive Design** - Works seamlessly on desktop and mobile
- 🔍 **Auto Navigation** - Automatic table of contents and page navigation

## 🚀 Create your own documentation site

Requires Node.js 22+ and npm. No fork, GitHub template or cloning the engine is needed.

```bash
npx --yes --package=git+https://github.com/edujbarrios/ncmds.git#main ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open `http://localhost:5000`. Edit `docs/` and `config/config.yaml`; add assets to `public/`. The project has its own package.json, content and Vercel configuration. NCMDS is installed as a dependency from GitHub until npm publication. Commit the generated lockfile for reproducible installs.

## 🚀 Contribute to the engine (Local Development)

> [!CAUTION]
> **Default Mode:** NCMDS runs locally on your machine. Cloud deployment is completely optional.

```bash
# Clone repository
git clone https://github.com/edujbarrios/ncmds.git
cd ncmds

# Install dependencies
npm ci

# Run locally (default)
npm run dev
```

Open `http://localhost:5000` in your browser.

**That's it!** The tool is designed to run on localhost by default. No additional configuration needed.

## 🧪 Development Mode

```bash
# Start development server with hot reload
npm run dev

# Build production output
npm run build

# Run production build
npm start
```

Use `PORT=8000 npm run dev` to change the local port. The server binds to `127.0.0.1` by default; set `HOST=0.0.0.0` only when LAN access is intended. Raw HTML in Markdown is disabled by default; enable `markdown.allow_html` only for fully trusted authors. Site configuration and templates must always be trusted. The AI chat sends page text and questions to the configured external provider.

Run `npm test` for regression tests and `npm run build` for the production build.

## 📝 Usage

1. Add `.md` files to the `docs/` folder
2. Use numeric prefixes for ordering: `01-index.md`, `02-guide.md`
3. Write in Markdown
4. Reload browser to see changes

## ⚙️ Configuration

Edit `config/config.yaml`:

```yaml
site_name: "My Documentation"
author: "Your Name"
description: "Your site description"

hero:
  enabled: true
  project_name: "My Project"
  company: "Your Company"
  tagline: "Your tagline here"
  description: "Your project description"

# AI Chat Assistant
ai_chat:
  enabled: true
  api_url: "https://api.llm7.io/v1/chat/completions"
  api_key: "${LLM7_API_KEY}"  # Set in the process environment
  model: "gpt-4o-mini"  # Default model (switchable in chat UI)
  provider: "LLM7.io"
```
<img src="images/image.png" alt="NCMDS AI chat" width="400"/>

**AI Features:**
- Model selector dropdown to switch between available models in real-time
- Context-aware responses based on current documentation page
- Fullscreen mode for better reading experience

## 📤 Export Documentation

NCMDS includes a powerful export module that allows you to export your documentation to different formats:

- **QMD Export** - Export documentation to Quarto Markdown; use `quarto render file.qmd --to pdf` (or `html` / `docx`) to produce other formats. Quarto is optional and installed separately.
- **Customizable Settings** - Configure project name, paper size, and more
- **Easy to Use** - Download a portable ZIP or a raw QMD from the documentation sidebar.

### Export Options

- Configurable project title and target format
- Portable ZIP containing one QMD document, namespaced heading IDs and referenced local Markdown images. Extract before running Quarto. Raw QMD remains available separately.
- Standard inline links and reference definitions are rewritten; advanced Markdown/HTML syntax, external images and custom Quarto extensions may need manual review.
- Rendering is performed by Quarto, not the NCMDS server.

## 🆕 Cloud Deployment Support

**NEW:** NCMDS now supports publishing your site via **Vercel** with auto-detection!

### Deploy your own site to Vercel

1. Create a new site with `ncmds init` above and run `npm install`.
2. Push that generated project (including its lockfile) to your own GitHub repository.
3. Import your repository in Vercel, using Framework Preset **Other** and the supplied `vercel.json`.
4. Deploy. The build prepares the runtime assets; the Vercel function serves your own docs. No AI key is required unless you explicitly enable AI chat.

See the [Deployment Guide](docs/06-deployment.md) for complete instructions on deploying to production.

## 🔎 Internal Search

**NEW:** Internal Search is now available to quickly find content across your documentation.

<img src="images/search.png" alt="NCMDS Internal Search" width="400"/>

## 🏷️ Extended Frontmatter Metadata

**NEW:** NCMDS now supports extended YAML frontmatter fields: **tags**, **difficulty**, **owner**, and **writer** (plus alias **writter**).

```yaml
---
title: "API Authentication"
tags:
  - api
  - auth
difficulty: "intermediate"
owner: "backend-team"
writer: "alice"
---
```

What this adds:

- Automatic metadata chips on each documentation page
- Search filtering by metadata directly in the search bar
- Better content organization and ownership tracking

Search filter examples:

- `tag:api authentication`
- `difficulty:beginner`
- `owner:docs-team`
- `writer:alice`

## 📚 Documentation

Full documentation available at `/docs` when running the server, or view:

- [Getting Started](docs/02-getting-started.md)
- [Configuration Guide](docs/03-configuration.md)
- [Markdown Features](docs/04-markdown-guide.md)
- [Theme Creation](docs/05-themes.md)
- [Deployment Guide](docs/06-deployment.md)
- [Template Components](docs/07-components.md)

## 🛠️ Tech Stack

- **Node.js + Express** - Web server and API routes
- **TypeScript** - Typed backend implementation
- **Markdown-it** - Markdown rendering with heading anchors
- **Nunjucks** - Template rendering
- **Highlight.js** - Server-side syntax highlighting with locally bundled CSS (no CDN)
- **LLM7.io** - AI chat integration with model switching
- **Quarto** - QMD rendering support in PDF format (optional)

## 🎯 Use Cases

- Project documentation
- Technical documentation
- API documentation
- Personal wikis
- Educational materials
- User guides


## 🙏 Acknowledgments

Inspired by Docusaurus, MkDocs, Read the Docs, and Quarto.

## 📞 Contact

- **Author:** [edujbarrios](https://github.com/edujbarrios) - eduardojbarriosgarcia@gmail.com

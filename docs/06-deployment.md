---
title: "Deploy your own site"
tags: [deployment, hosting, vercel]
difficulty: beginner
---

# Deploy your own site

NCMDS is a Node.js documentation engine, not just this example website. Each user can create a separate project and deploy it using their own GitHub repository.

## 1. Create your project

Install Node.js 22.9+ and Git, then run:

```bash
npx --yes npm@11.6.2 exec --yes --package=git+https://github.com/edujbarrios/ncmds.git#main -- ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open [http://localhost:5000](http://localhost:5000), edit your Markdown and customize the generated YAML. When ready, stop the server with Ctrl+C and run:

```bash
npm run build
```

This prepares the runtime assets for deployment, rather than producing static HTML.

## 2. Publish your project to GitHub

Create a new empty repository at [github.com/new](https://github.com/new). In your generated project directory, run:

```bash
git init
git add .
git commit -m "Create my documentation site"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/my-docs.git
git push -u origin main
```

Replace the username and repository name with your own. Commit package-lock.json to preserve the installed dependency version. The supplied .gitignore excludes node_modules, generated runtime files, Vercel metadata and local environment files. For a pinned engine dependency, initialize with `--package-source` followed by the Git URL containing a tested commit SHA rather than `#main`.

## 3. Import into Vercel

1. Sign in at [vercel.com/new](https://vercel.com/new).
2. Import your own my-docs repository, not the NCMDS engine repository.
3. Select **Other** as the Framework Preset. Use your project root as the root directory.
4. Keep the generated vercel.json. Leave the install command at its default and use npm run build as the build command (configured in the generated file).
5. Click Deploy.

Vercel builds the project and assigns it a public URL. Push new changes to the connected production branch to deploy updates.

The generated api/index.js exports the Express app from the installed package. The build prepares ncmds-runtime and the serverless function includes your docs, configuration and assets. The local port and host do not affect the Vercel function.

No AI provider or API key is required. If you explicitly enable AI chat, configure its protocol, URL and model in YAML and set NCMDS_AI_API_KEY (or your chosen environment placeholder) in the Vercel project environment settings. Local keyless providers do not require a key, but must be reachable from the deployed server.

## Deploy on another Node.js host

Install dependencies and build:

```bash
npm ci
npm run build
npm start
```

Set HOST to 0.0.0.0 if the host requires an externally accessible listener, and use its required PORT. Locally the default is 127.0.0.1:5000.

NCMDS currently requires a Node.js runtime. Static-only hosting (including GitHub Pages) is not supported without a separate server or a future static export feature.

## Verify the deployed site

Open your own Vercel URL and check:

- Homepage shows your site name and branding.
- Documentation pages, search, heading links and images work.
- The Insights dashboard shows your documentation.
- Optional AI chat is disabled unless you configured it.

If deployment fails, inspect the Vercel build logs and confirm that the generated api/index.js and vercel.json, configuration, docs and lockfile are committed.

[Getting started](02-getting-started.md) · [Configuration](03-configuration.md)

---
tags:
  - deployment
  - hosting
---

# Deploy your own NCMDS site

NCMDS is a reusable Node.js documentation engine. You do not need to fork the engine repository.

## Create a site

```bash
npx --yes --package=git+https://github.com/edujbarrios/ncmds.git#main ncmds init my-docs
cd my-docs
npm install
npm run dev
```

Open http://localhost:5000. Edit the Markdown files in docs/ and config/config.yaml. Put site-owned static files in public/ (served under /static/). The engine is installed as a dependency; commit package-lock.json to pin it.

## Vercel

1. Create a GitHub repository for your generated project and push it, including package-lock.json.
2. Import your repository in Vercel. Select the Other framework preset.
3. Keep the provided vercel.json and default install command. The build command is npm run build.
4. Deploy. The API function loads your own documents and config, and the build copies engine assets into ncmds-runtime/ (a generated directory, not committed).

Local development listens on 127.0.0.1. Vercel invokes the Express app directly and does not use this listener.

AI chat is off in new sites. If enabled, set LLM7_API_KEY in the Vercel project environment, not in Git.

## Other Node.js hosts

```bash
npm ci
npm run build
npm start
```

Set HOST=0.0.0.0 and PORT as required by the host. This is a server-rendered site, not a static HTML export. Raw HTML in Markdown is disabled by default; config and templates are trusted inputs.

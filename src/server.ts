import app, { config } from './app';

const port = Number(process.env.PORT ?? config.server?.port ?? 5000);
const host = process.env.HOST ?? config.server?.host ?? '127.0.0.1';

app.listen(port, host, () => {
  console.log(`🚀 NCMDS running on http://${host}:${port}`);
});

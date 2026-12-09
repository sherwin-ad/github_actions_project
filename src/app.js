import express from 'express';

export function createApp() {
  const app = express();

  app.get('/', (_request, response) => {
    response.json({ name: 'node-actions-docker-lab', status: 'ok' });
  });

  app.get('/healthz', (_request, response) => {
    response.status(200).json({ status: 'ok' });
  });

  app.use((_request, response) => {
    response.status(404).json({ error: 'not_found' });
  });

  return app;
}

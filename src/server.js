import { createApp } from './app.js';

const port = Number.parseInt(process.env.PORT || '3000', 10);
const app = createApp();

app.listen(port, '0.0.0.0', () => {
  process.stdout.write(`Server listening on port ${port}\n`);
});

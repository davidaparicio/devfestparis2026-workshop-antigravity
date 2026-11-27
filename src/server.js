import { createApp } from './app.js';

const port = Number(process.env.PORT) || 8888;
const app = createApp();

app.listen(port, () => {
  console.log(`Serveur démarré sur http://localhost:${port}`);
});

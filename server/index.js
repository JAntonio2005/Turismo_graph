import express from 'express';
import { fileURLToPath } from 'node:url';
import { createRedisClient } from './redis.js';
import { guideConnection, readCatalog, recommendations } from './graph.js';

const redis = createRedisClient();
const app = express();
const port = Number(process.env.PORT || 3000);
app.disable('x-powered-by');

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (!redis.isReady) return res.status(503).json({ error: 'Redis no está disponible. Vuelve a intentar.' });
  next();
});

app.get('/api/catalogo', async (_req, res) => {
  const catalog = await readCatalog(redis);
  if (!catalog.profile) return res.status(503).json({ error: 'Aún no se cargaron los datos de ejemplo.' });
  res.json(catalog);
});
app.get('/api/lugares/:id/recomendaciones', async (req, res) => {
  const result = await recommendations(redis, req.params.id);
  if (!result) return res.status(404).json({ error: 'Este lugar no existe.' });
  res.json(result);
});
app.get('/api/guias/:id/conexion', async (req, res) => {
  const result = await guideConnection(redis, req.params.id);
  if (!result) return res.status(404).json({ error: 'Esta guía no existe.' });
  res.json(result);
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'La consulta no existe.' }));

app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));
app.use((error, _req, res, _next) => {
  console.error(error.message);
  res.status(redis.isReady ? 500 : 503).json({ error: 'No se pudo completar la consulta. Vuelve a intentar.' });
});

redis.connect().catch(error => console.error('No se pudo iniciar la conexión a Redis:', error.message));
const server = app.listen(port, '127.0.0.1', () => console.log(`Red de viaje: http://127.0.0.1:${port}`));
function stop() {
  server.close();
  if (redis.isOpen) redis.destroy();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

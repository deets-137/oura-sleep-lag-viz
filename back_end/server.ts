// oura/back_end/server.ts
// Fastify API server for the Oura sleep-stress visualization app.
// Loads the SQLite DB once at startup, then passes it to all route handlers.

import Fastify from 'fastify';
import cors from '@fastify/cors';
import { getDb } from './src/db/db.js';
import { buildDataRoutes } from './src/routes/data.js';

const fastify = Fastify({ logger: true });

await fastify.register(cors, {
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
});

// Load DB once — sql.js reads the file into WASM memory on init
const db = await getDb();

await fastify.register(buildDataRoutes(db), { prefix: '/api' });

fastify.get('/health', async () => ({ ok: true }));

const port = Number(process.env.PORT) || 8000;
await fastify.listen({ port, host: '0.0.0.0' });

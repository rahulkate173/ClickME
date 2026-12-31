import http from 'node:http';
import { env } from './config/env.js';
import { handleActionsRequest } from './routes/actions.js';
import { handleVoiceRequest } from './routes/voice.js';

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'clickme-node-server' }));
    return;
  }

  if (req.url === '/api/agent' && req.method === 'POST') {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const result = await handleActionsRequest(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  if (req.url === '/api/stt/token' && req.method === 'POST') {
    try {
      const token = await handleVoiceRequest('token');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(token));
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found — use worker/ for the full Cloudflare Worker proxy' }));
});

if (process.env.NODE_ENV !== 'test') {
  server.listen(env.PORT, () => {
    console.log(`ClickME fallback server listening on http://localhost:${env.PORT}`);
  });
}

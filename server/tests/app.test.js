import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const CLIENT_URL = 'http://localhost:5173';

function createTestApp(isDatabaseConnected = () => false) {
  return createApp({ clientUrl: CLIENT_URL, isDatabaseConnected });
}

describe('GET /api/health', () => {
  it('returns healthy status when the database is connected', async () => {
    const app = createTestApp(() => true);
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      application: 'DeployGuard',
      database: 'connected',
    });
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
    expect(typeof response.body.uptime).toBe('number');
  });

  it('returns unavailable status when the database is disconnected', async () => {
    const app = createTestApp();
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      application: 'DeployGuard',
      database: 'disconnected',
    });
  });
});

describe('CORS', () => {
  const app = createTestApp();

  it('allows the configured client origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', CLIENT_URL);

    expect(response.headers['access-control-allow-origin']).toBe(CLIENT_URL);
  });

  it('does not grant permission to an unconfigured origin', async () => {
    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('API errors', () => {
  const app = createTestApp();

  it('returns a JSON 404 for unknown routes', async () => {
    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ error: 'Not Found' });
  });

  it('returns a JSON 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/unknown')
      .set('Content-Type', 'application/json')
      .send('{"invalid":');

    expect(response.status).toBe(400);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({ error: 'Malformed JSON request' });
  });

  it('returns a JSON 413 when the body exceeds the configured limit', async () => {
    const response = await request(app)
      .post('/api/unknown')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ value: 'x'.repeat(10 * 1024) }));

    expect(response.status).toBe(413);
    expect(response.type).toBe('application/json');
    expect(response.body.error).toEqual(expect.any(String));
  });
});

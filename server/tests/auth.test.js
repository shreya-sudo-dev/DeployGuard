import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { signSession } from '../src/middleware/session.js';

const signingKey = randomBytes(32);
const api = request(
  createApp({ clientUrl: 'http://localhost:5173', isDatabaseConnected: () => true, signingKey }),
);
const user = new User({ name: 'Alice', email: 'alice@example.test', passwordHash: 'private' });
const token = signSession(user, signingKey);
afterEach(() => vi.restoreAllMocks());

describe('Account validation', () => {
  it.each([
    { name: '' },
    { email: 'invalid' },
    { password: 'short' },
    { password: ' '.repeat(12) },
    { password: '界'.repeat(25) },
    { role: 'admin' },
  ])('rejects invalid registration %j', async (fields) => {
    await api
      .post('/api/auth/register')
      .send({ name: user.name, email: user.email, password: 'a-sample-password', ...fields })
      .expect(400);
  });
  it('rejects an object in the email field', async () => {
    await api
      .post('/api/auth/login')
      .send({ email: { value: user.email }, password: 'a-sample-password' })
      .expect(400);
  });
});

describe('Session checks', () => {
  it.each(['/api/projects', '/api/assessments', '/api/dashboard/summary', '/api/auth/me'])(
    'requires sign-in for %s',
    async (path) => {
      await api.get(path).expect(401);
    },
  );
  it.each([
    'invalid',
    signSession(user, randomBytes(32)),
    jwt.sign({ version: 0 }, signingKey, {
      subject: user.id,
      issuer: 'deployguard-api',
      audience: 'deployguard-client',
      expiresIn: -1,
    }),
  ])('rejects malformed, incorrectly signed or expired credentials', async (value) => {
    const lookup = vi.spyOn(User, 'findById').mockResolvedValue(user);
    await api.get('/api/auth/me').auth(value, { type: 'bearer' }).expect(401);
    expect(lookup).not.toHaveBeenCalled();
  });
  it.each([null, { sessionVersion: 1 }])('rejects deleted or revoked accounts', async (account) => {
    vi.spyOn(User, 'findById').mockResolvedValue(account);
    await api.get('/api/auth/me').auth(token, { type: 'bearer' }).expect(401);
  });
  it('returns only the public profile', async () => {
    vi.spyOn(User, 'findById').mockResolvedValue(user);
    await api
      .get('/api/auth/me')
      .auth(token, { type: 'bearer' })
      .expect('Cache-Control', 'no-store')
      .expect(200, { user: { id: user.id, name: user.name, email: user.email } });
  });
});

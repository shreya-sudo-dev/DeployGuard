import { beforeEach, vi } from 'vitest';
import { Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { signSession } from '../src/middleware/session.js';

export const ownerId = new Types.ObjectId();

export function signedClient() {
  const signingKey = randomBytes(32);
  const user = { _id: ownerId, sessionVersion: 0 };
  beforeEach(() => {
    vi.spyOn(User, 'findById').mockResolvedValue(user);
  });
  const app = createApp({
    clientUrl: 'http://localhost:5173',
    isDatabaseConnected: () => true,
    signingKey,
  });
  return request.agent(app).set('Authorization', 'Bearer ' + signSession(user, signingKey));
}

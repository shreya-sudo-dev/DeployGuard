import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { objectIdSchema } from '../validators/projectSchema.js';

const claims = { issuer: 'deployguard-api', audience: 'deployguard-client' };

export function signSession(user, key) {
  return jwt.sign({ version: user.sessionVersion }, key, {
    ...claims,
    algorithm: 'HS256',
    subject: String(user._id),
    expiresIn: '1h',
  });
}

export function requireSession(key) {
  return async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    const deny = () =>
      res.set('WWW-Authenticate', 'Bearer').status(401).json({ error: 'Sign in required' });
    if (!token) return deny();

    let payload;
    try {
      payload = jwt.verify(token, key, { ...claims, algorithms: ['HS256'] });
    } catch {
      return deny();
    }
    if (!Number.isInteger(payload.exp) || !objectIdSchema.safeParse(payload.sub).success)
      return deny();

    // Looking up the current version also rejects deleted accounts and revoked tokens.
    const user = await User.findById(payload.sub);
    if (!user || user.sessionVersion !== payload.version) return deny();
    req.user = user;
    next();
  };
}

import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { signSession } from '../middleware/session.js';

const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(12)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72 && value.trim().length > 0),
});
const registerSchema = loginSchema.extend({ name: z.string().trim().min(1).max(80) });
const profile = (user) => ({ id: String(user._id), name: user.name, email: user.email });

// Still perform a password comparison when a login email is unknown.
let dummyHash;
export function createAuthRouter(key, authenticate) {
  const router = Router();
  const session = (user) => ({ user: profile(user), token: signSession(user, key) });
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error:
          'Provide a name, valid email and password of at least 12 characters and at most 72 UTF-8 bytes.',
      });
    const { name, email, password } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 12);
    try {
      await User.init();
      const user = await User.create({ name, email, passwordHash });
      return res.status(201).json(session(user));
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'Email already registered' });
      throw error;
    }
  });

  router.post('/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid login format' });
    const { email, password } = parsed.data;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) dummyHash ??= await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    const matches = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user || !matches) return res.status(401).json({ error: 'Incorrect email or password' });
    return res.json(session(user));
  });

  router.get('/me', authenticate, (req, res) => res.json({ user: profile(req.user) }));
  router.post('/logout', authenticate, async (req, res) => {
    await User.updateOne({ _id: req.user._id }, { $inc: { sessionVersion: 1 } });
    res.status(204).end();
  });
  return router;
}

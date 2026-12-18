import dotenv from 'dotenv';
import { z } from 'zod';

const mongoUriSchema = z.string().refine((value) => {
  try {
    const uri = new URL(value);
    return ['mongodb:', 'mongodb+srv:'].includes(uri.protocol) && Boolean(uri.hostname);
  } catch {
    return false;
  }
}, 'must be a valid MongoDB URI');

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535),
  MONGO_URI: mongoUriSchema,
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CLIENT_URL: z.string().url(),
});

export function loadConfig() {
  dotenv.config();

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const invalidVariables = [
      ...new Set(result.error.issues.map((issue) => issue.path[0]).filter(Boolean)),
    ];
    throw new Error(`Invalid environment configuration: ${invalidVariables.join(', ')}`);
  }

  return {
    port: result.data.PORT,
    mongoUri: result.data.MONGO_URI,
    nodeEnv: result.data.NODE_ENV,
    clientUrl: result.data.CLIENT_URL,
  };
}

import { z } from 'zod';

export const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid record ID');

// An empty string clears the optional link on an edit.
export const repositoryUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (value === '') return true;
    if (!/^https?:\/\//i.test(value) || /\s/.test(value)) return false;
    try {
      const url = new URL(value);
      return Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Enter an HTTP or HTTPS repository URL without credentials');

export const projectSchema = z.strictObject({
  name: z.string().trim().min(3).max(100),
  description: z.string().trim().max(500).optional(),
  repositoryUrl: repositoryUrlSchema.optional(),
});

export const projectUpdateSchema = projectSchema
  .partial()
  .refine(
    (fields) => Object.values(fields).some((value) => value !== undefined),
    'Provide at least one field to update',
  );

import { defineConfig } from 'drizzle-kit';

// `generate` needs no database; only `studio` (and ad-hoc `push` in a scratch
// database) read DATABASE_URL, so its absence is not an error here.
const url = process.env.DATABASE_URL;

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema/index.ts',
  out: './migrations',
  casing: 'snake_case',
  strict: true,
  verbose: true,
  ...(url === undefined || url === '' ? {} : { dbCredentials: { url } }),
});

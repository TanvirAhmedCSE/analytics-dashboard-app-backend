import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma CLI (migrate, db push, studio) uses the direct (non-pooled) URL.
// process.env is used instead of env() so `prisma generate` works without a database URL.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? '',
  },
});

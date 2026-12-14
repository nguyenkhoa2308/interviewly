import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
    schema: 'prisma/schema.prisma',
    migrations: {
        path: 'prisma/migrations',
        seed: 'tsx prisma/seed.ts',
    },
    // Deployment tooling may use a DDL-capable credential without exposing it
    // to the API runtime. Local development remains backward compatible.
    datasource: {
        url: process.env.MIGRATION_DATABASE_URL ?? env('DATABASE_URL'),
    },
});

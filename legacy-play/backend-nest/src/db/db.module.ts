import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';

// Injection token for the shared pg connection pool.
export const PG_POOL = 'PG_POOL';

// One pool for the whole service, provided globally. It connects to the SAME
// Aiven Postgres instance as Play (conf/local.conf). Two backends, one DB.
//
// Important coexistence rules (see docs/backend-architecture.md §4):
//  - Play Evolutions owns the schema. This service never runs DDL/migrations.
//  - `max` is kept small so Play's Hikari pool (max 5) + this pool stay under
//    Aiven's connection limit — the ceiling that caused the Part 1 timeout.
@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): Pool => {
        const raw = process.env.DATABASE_URL;
        if (!raw) {
          throw new Error('DATABASE_URL is required (see backend-nest/.env.example)');
        }
        // Strip the libpq `sslmode` param. Newer pg treats sslmode=require as
        // verify-full, which would override the ssl object below and reject
        // Aiven's self-signed CA chain. We configure TLS explicitly instead.
        const connectionString = raw.replace(/([?&])sslmode=[^&]*/i, '$1').replace(/[?&]$/, '');
        return new Pool({
          connectionString,
          // Aiven requires TLS. For local/dev we don't pin the CA; in
          // production, load Aiven's CA cert and set rejectUnauthorized: true.
          ssl: { rejectUnauthorized: false },
          max: 5,
        });
      },
    },
  ],
  exports: [PG_POOL],
})
export class DbModule {}

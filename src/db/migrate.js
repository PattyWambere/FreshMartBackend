import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { config } from '../config.js';

const { Pool } = pg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getTargetDatabaseName() {
  if (config.databaseUrl) {
    const parsed = new URL(config.databaseUrl);
    return parsed.pathname.replace(/^\//, '') || 'postgres';
  }
  return config.pg.database;
}

function buildAdminPoolConfig() {
  if (config.databaseUrl) {
    const parsed = new URL(config.databaseUrl);
    parsed.pathname = '/postgres';
    return { connectionString: parsed.toString() };
  }
  return { ...config.pg, database: 'postgres' };
}

async function ensureDatabaseExists() {
  const targetDb = getTargetDatabaseName();
  const adminPool = new Pool(buildAdminPoolConfig());
  try {
    const { rows } = await adminPool.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [targetDb]
    );
    if (rows.length === 0) {
      const safeIdent = `"${targetDb.replace(/"/g, '""')}"`;
      await adminPool.query(`CREATE DATABASE ${safeIdent}`);
      console.log(`Created PostgreSQL database ${safeIdent}`);
    }
  } finally {
    await adminPool.end();
  }
}

async function runMigration() {
  await ensureDatabaseExists();

  const pool = config.databaseUrl
    ? new Pool({ connectionString: config.databaseUrl })
    : new Pool(config.pg);

  const localDbDir = path.resolve(__dirname, '../../database');
  const rootDbDir = path.resolve(__dirname, '../../../database');
  const dbDir = await fs.access(path.join(localDbDir, '01_schema.sql')).then(() => localDbDir).catch(() => rootDbDir);

  const schemaPath = path.join(dbDir, '01_schema.sql');
  const seedPath = path.join(dbDir, '02_seed.sql');

  try {
    const schemaSql = await fs.readFile(schemaPath, 'utf8');
    const seedSql = await fs.readFile(seedPath, 'utf8');

    console.log('Applying database/01_schema.sql...');
    await pool.query(schemaSql);

    console.log('Applying database/02_seed.sql...');
    await pool.query(seedSql);

    const summary = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM branches) AS branches,
        (SELECT COUNT(*)::int FROM products) AS products,
        (SELECT COUNT(*)::int FROM inventory) AS inventory_rows,
        (SELECT COUNT(*)::int FROM customers) AS customers,
        (SELECT COUNT(*)::int FROM suppliers) AS suppliers,
        (SELECT COUNT(*)::int FROM supplier_orders) AS supplier_orders,
        (SELECT COUNT(*)::int FROM sales) AS sales
    `);

    console.log('Database seeded successfully:', summary.rows[0]);
  } finally {
    await pool.end();
  }
}

runMigration().catch((err) => {
  console.error('Database initialization failed:', err.message);
  process.exit(1);
});

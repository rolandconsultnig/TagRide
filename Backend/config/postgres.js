const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

let pool;
let poolConnectionString;

function getPostgresPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    const error = new Error("DATABASE_URL must be configured for PostgreSQL");
    error.code = "DATABASE_URL_REQUIRED";
    throw error;
  }

  if (pool && poolConnectionString !== connectionString) {
    throw new Error("PostgreSQL pool is already connected with a different DATABASE_URL");
  }

  if (!pool) {
    pool = new Pool({
      connectionString,
      application_name: "tagride-api",
      max: Number(process.env.PG_POOL_MAX) || 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
    pool.on("error", (error) => {
      console.error("Unexpected PostgreSQL pool error:", error.message);
    });
    poolConnectionString = connectionString;
  }

  return pool;
}

async function connectPostgres(connectionString) {
  const currentPool = getPostgresPool(connectionString);
  const client = await currentPool.connect();
  try {
    await client.query("SELECT 1");
    const schema = fs.readFileSync(
      path.join(__dirname, "..", "database", "schema.sql"),
      "utf8"
    );
    await client.query(schema);
  } finally {
    client.release();
  }

  console.log("Connected to PostgreSQL");
  return currentPool;
}

async function checkPostgres() {
  if (!pool) return false;
  await pool.query("SELECT 1");
  return true;
}

async function closePostgres() {
  if (!pool) return;
  const currentPool = pool;
  pool = null;
  poolConnectionString = null;
  await currentPool.end();
}

module.exports = {
  getPostgresPool,
  connectPostgres,
  checkPostgres,
  closePostgres,
};

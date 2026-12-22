const { getPostgresPool } = require("../config/postgres");

async function isTokenBlacklisted(token) {
  const result = await getPostgresPool().query(
    "SELECT 1 FROM blacklist_tokens WHERE token = $1 AND expires_at > now()",
    [token]
  );
  return result.rowCount > 0;
}

async function blacklistToken(token) {
  await getPostgresPool().query(
    `INSERT INTO blacklist_tokens (token, created_at, expires_at)
     VALUES ($1, now(), now() + interval '24 hours')
     ON CONFLICT (token) DO UPDATE SET
       created_at = EXCLUDED.created_at,
       expires_at = EXCLUDED.expires_at`,
    [token]
  );
}

module.exports = { isTokenBlacklisted, blacklistToken };

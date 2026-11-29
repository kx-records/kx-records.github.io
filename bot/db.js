const { Pool } = require("pg");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required. The KX bot shares the existing Neon database.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 3,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  ssl: process.env.DATABASE_URL.includes("sslmode=require") ? { rejectUnauthorized: false } : undefined
});
pool.on("error", error => console.error("[KX bot] Neon pool error:", error.message));

async function initBotDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kx_releases (
      id bigserial PRIMARY KEY,
      title text NOT NULL,
      artist text NOT NULL,
      producer text NOT NULL DEFAULT '',
      collaborators text NOT NULL DEFAULT '',
      release_date date,
      artwork_url text NOT NULL DEFAULT '',
      platform_url text NOT NULL DEFAULT '',
      status text NOT NULL DEFAULT 'planned',
      notes text NOT NULL DEFAULT '',
      created_by text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS kx_releases_date_idx ON kx_releases (release_date);
    CREATE TABLE IF NOT EXISTS kx_tickets (
      id bigserial PRIMARY KEY,
      guild_id text NOT NULL,
      channel_id text NOT NULL UNIQUE,
      user_id text NOT NULL,
      category text NOT NULL DEFAULT 'support',
      status text NOT NULL DEFAULT 'open',
      claimed_by text,
      created_at timestamptz NOT NULL DEFAULT now(),
      closed_at timestamptz
    );
    CREATE INDEX IF NOT EXISTS kx_tickets_open_idx ON kx_tickets (guild_id, user_id, status);
    CREATE TABLE IF NOT EXISTS kx_warnings (
      id bigserial PRIMARY KEY,
      guild_id text NOT NULL,
      user_id text NOT NULL,
      moderator_id text NOT NULL,
      reason text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS kx_xp (
      guild_id text NOT NULL,
      user_id text NOT NULL,
      points integer NOT NULL DEFAULT 0,
      level integer NOT NULL DEFAULT 0,
      last_message_at bigint NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS kx_jar (
      guild_id text NOT NULL,
      user_id text NOT NULL,
      count integer NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS kx_settings (
      guild_id text NOT NULL,
      key text NOT NULL,
      value text NOT NULL,
      PRIMARY KEY (guild_id, key)
    );
  `);
}

async function getSetting(guildId, key, fallback = null) {
  const { rows } = await pool.query("SELECT value FROM kx_settings WHERE guild_id=$1 AND key=$2", [guildId, key]);
  return rows[0]?.value ?? fallback;
}
async function setSetting(guildId, key, value) {
  await pool.query(
    `INSERT INTO kx_settings (guild_id,key,value) VALUES ($1,$2,$3)
     ON CONFLICT (guild_id,key) DO UPDATE SET value=EXCLUDED.value`,
    [guildId, key, String(value)]
  );
}

module.exports = { pool, initBotDb, getSetting, setSetting };

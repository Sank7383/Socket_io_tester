"use strict";

const fs = require("fs");
const path = require("path");

// Loads connection settings from environment variables (see .env.example).
// Keeping host/credentials out of source keeps this tool safe to share.
// No dotenv dependency: parse KEY=VALUE lines ourselves so a missing
// node_modules install can't silently skip the whole .env file.
function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex < 0) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key && !(key in process.env)) process.env[key] = value;
  }
}

loadDotEnv(path.join(__dirname, ".env"));

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`Missing required config: ${name}`);
  return value;
}

const config = {
  host: required("SOCKETIO_HOST", ""),
  port: parseInt(process.env.SOCKETIO_PORT || "80", 10),
  path: process.env.SOCKETIO_PATH || "/socket.io",
  asccode: process.env.SOCKETIO_ASCCODE || "0",
  bedId: process.env.SOCKETIO_BED_ID || "1",
  useSsl: (process.env.SOCKETIO_USE_SSL || "false").toLowerCase() === "true",
};

if (!Number.isInteger(config.port) || config.port <= 0 || config.port > 65535) {
  throw new Error(`Invalid SOCKETIO_PORT: ${process.env.SOCKETIO_PORT}`);
}

module.exports = config;

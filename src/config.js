const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const SUPPORTED_CLIENTS = new Set(["mssql", "pg", "mysql2"]);
const DEFAULT_PORTS = {
  mssql: 1433,
  pg: 5432,
  mysql2: 3306
};

function resolveConfigPath() {
  const configuredPath = process.env.DB_VIEWER_DATABASES_PATH;

  if (configuredPath) {
    return path.resolve(process.cwd(), configuredPath);
  }

  return path.resolve(process.cwd(), "config", "databases.local.json");
}

function sanitizeDatabaseConfig(rawConfig) {
  const {
    id,
    label,
    client,
    host,
    port,
    database,
    user,
    password,
    schema,
    options,
    ssl,
    source,
    createdAt
  } = rawConfig;

  if (!id || !label || !client || !host || !database || !user || !password) {
    throw new Error(
      "Each database entry must include id, label, client, host, database, user, and password."
    );
  }

  if (!SUPPORTED_CLIENTS.has(client)) {
    throw new Error(
      `Unsupported client "${client}". Use one of: ${Array.from(
        SUPPORTED_CLIENTS
      ).join(", ")}.`
    );
  }

  return {
    id,
    label,
    client,
    host,
    port: port ? Number(port) : DEFAULT_PORTS[client],
    database,
    user,
    password,
    schema,
    options,
    ssl,
    source: source || "configured",
    createdAt: createdAt || new Date().toISOString()
  };
}

function inferClientFromProtocol(protocol) {
  switch (protocol) {
    case "postgres:":
    case "postgresql:":
      return "pg";
    case "mysql:":
    case "mysql2:":
      return "mysql2";
    case "sqlserver:":
    case "mssql:":
      return "mssql";
    default:
      return null;
  }
}

function parseConnectionString(connectionString) {
  let parsed;

  try {
    parsed = new URL(connectionString);
  } catch (_error) {
    throw new Error("Connection string is not a valid URL.");
  }

  const client = inferClientFromProtocol(parsed.protocol);

  if (!client) {
    throw new Error(
      "Connection string protocol is not supported. Use postgresql://, mysql://, or mssql://."
    );
  }

  const database = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));

  if (!database) {
    throw new Error("Connection string must include a database name.");
  }

  const sslMode = parsed.searchParams.get("sslmode");

  return {
    client,
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : DEFAULT_PORTS[client],
    database,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    ssl: sslMode ? sslMode !== "disable" : undefined
  };
}

function buildRuntimeConfig(input) {
  const trimmedConnectionString = input.connectionString?.trim();
  const base = trimmedConnectionString
    ? parseConnectionString(trimmedConnectionString)
    : {
        client: input.client || "pg",
        host: input.host?.trim(),
        port: input.port ? Number(input.port) : undefined,
        database: input.database?.trim(),
        user: input.user?.trim(),
        password: input.password ?? "",
        schema: input.schema?.trim(),
        ssl: input.ssl === true || input.ssl === "true"
      };

  const client = base.client || "pg";
  const host = base.host || input.host?.trim();
  const database = base.database || input.database?.trim();
  const user = base.user || input.user?.trim();
  const password =
    base.password !== undefined && base.password !== null
      ? base.password
      : input.password ?? "";

  return sanitizeDatabaseConfig({
    id: `runtime-${crypto.randomUUID()}`,
    label:
      input.label?.trim() ||
      `${database || "database"} @ ${host || "unknown-host"}`,
    client,
    host,
    port: base.port || DEFAULT_PORTS[client],
    database,
    user,
    password,
    schema:
      base.schema ||
      input.schema?.trim() ||
      (client === "pg" ? "public" : undefined),
    ssl: base.ssl,
    source: "runtime"
  });
}

function loadDatabaseConfigs() {
  const configPath = resolveConfigPath();

  if (!fs.existsSync(configPath)) {
    return [];
  }

  const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));

  if (!Array.isArray(parsed)) {
    throw new Error("Database config must be a JSON array.");
  }

  return parsed.map(sanitizeDatabaseConfig);
}

function getPublicDatabaseList(databaseConfigs) {
  return databaseConfigs.map(
    ({ id, label, client, host, port, database, source, schema, createdAt }) => ({
      id,
      label,
      client,
      host,
      port,
      database,
      source,
      schema: schema || null,
      createdAt
    })
  );
}

module.exports = {
  getPublicDatabaseList,
  loadDatabaseConfigs,
  buildRuntimeConfig
};

require("dotenv").config();

const express = require("express");
const path = require("path");
const {
  buildRuntimeConfig,
  getPublicDatabaseList,
  loadDatabaseConfigs
} = require("./src/config");
const {
  destroyConnection,
  destroyConnections,
  getRowPreview,
  listTables
} = require("./src/databaseService");
const {
  getRuntimeConnection,
  listRuntimeConnections,
  removeRuntimeConnection,
  saveRuntimeConnection
} = require("./src/runtimeConnections");

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

function listAllDatabaseConfigs() {
  return [...listRuntimeConnections(), ...loadDatabaseConfigs()];
}

function getDatabaseConfig(databaseId) {
  const runtimeConfig = getRuntimeConnection(databaseId);

  if (runtimeConfig) {
    return runtimeConfig;
  }

  const databaseConfigs = loadDatabaseConfigs();
  const config = databaseConfigs.find((entry) => entry.id === databaseId);

  if (!config) {
    const error = new Error(`Database "${databaseId}" is not configured.`);
    error.statusCode = 404;
    throw error;
  }

  return config;
}

app.get("/api/health", (_req, res) => {
  const configuredDatabases = loadDatabaseConfigs();
  const runtimeDatabases = listRuntimeConnections();

  res.json({
    ok: true,
    configuredDatabases: configuredDatabases.length,
    runtimeDatabases: runtimeDatabases.length
  });
});

app.get("/api/databases", (_req, res) => {
  res.json(getPublicDatabaseList(listAllDatabaseConfigs()));
});

app.post("/api/connections", async (req, res, next) => {
  let runtimeConfig;

  try {
    runtimeConfig = buildRuntimeConfig(req.body || {});

    await listTables(runtimeConfig);
    saveRuntimeConnection(runtimeConfig);

    res.status(201).json(getPublicDatabaseList([runtimeConfig])[0]);
  } catch (error) {
    if (runtimeConfig?.id) {
      await destroyConnection(runtimeConfig.id).catch(() => {});
    }

    next(error);
  }
});

app.delete("/api/databases/:databaseId", async (req, res, next) => {
  try {
    const removed = removeRuntimeConnection(req.params.databaseId);

    if (!removed) {
      return res.status(404).json({
        error: "Only live quick-connect databases can be removed."
      });
    }

    await destroyConnection(req.params.databaseId);

    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
});

app.get("/api/databases/:databaseId/tables", async (req, res, next) => {
  try {
    const config = getDatabaseConfig(req.params.databaseId);
    const tables = await listTables(config);
    res.json(tables);
  } catch (error) {
    next(error);
  }
});

app.get("/api/databases/:databaseId/rows", async (req, res, next) => {
  try {
    const config = getDatabaseConfig(req.params.databaseId);
    const page = Number.parseInt(req.query.page, 10);
    const limit = Number.parseInt(req.query.limit, 10);
    const table = req.query.table;
    const schema = req.query.schema;

    if (!table) {
      return res.status(400).json({
        error: 'Query parameter "table" is required.'
      });
    }

    const payload = await getRowPreview(config, table, schema, page, limit);
    return res.json(payload);
  } catch (error) {
    return next(error);
  }
});

app.use((error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;

  res.status(statusCode).json({
    error: error.message || "Unexpected server error."
  });
});

const server = app.listen(port, () => {
  console.log(`DB Viewer listening on http://localhost:${port}`);
});

async function shutdown() {
  server.close(async () => {
    await destroyConnections();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const knex = require("knex");

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;
const connectionCache = new Map();

function buildKnexConfig(databaseConfig) {
  const baseConnection = {
    host: databaseConfig.host,
    port: databaseConfig.port,
    user: databaseConfig.user,
    password: databaseConfig.password,
    database: databaseConfig.database
  };

  if (databaseConfig.client === "mssql") {
    return {
      client: "mssql",
      connection: {
        ...baseConnection,
        options: {
          encrypt: false,
          trustServerCertificate: true,
          ...(databaseConfig.options || {})
        }
      },
      pool: {
        min: 0,
        max: 5
      }
    };
  }

  if (databaseConfig.client === "pg") {
    return {
      client: "pg",
      connection: {
        ...baseConnection,
        ssl: databaseConfig.ssl || false
      },
      pool: {
        min: 0,
        max: 5
      }
    };
  }

  return {
    client: "mysql2",
    connection: baseConnection,
    pool: {
      min: 0,
      max: 5
    }
  };
}

function getConnection(databaseConfig) {
  if (!connectionCache.has(databaseConfig.id)) {
    connectionCache.set(databaseConfig.id, knex(buildKnexConfig(databaseConfig)));
  }

  return connectionCache.get(databaseConfig.id);
}

async function listTables(databaseConfig) {
  const db = getConnection(databaseConfig);

  const baseQuery = db("information_schema.tables")
    .select({
      schema: "table_schema",
      name: "table_name"
    })
    .where("table_type", "BASE TABLE")
    .orderBy([
      { column: "table_schema", order: "asc" },
      { column: "table_name", order: "asc" }
    ]);

  if (databaseConfig.client === "pg") {
    return baseQuery.whereNotIn("table_schema", [
      "pg_catalog",
      "information_schema"
    ]);
  }

  if (databaseConfig.client === "mysql2") {
    const rows = await baseQuery.where("table_schema", databaseConfig.database);

    return rows.map((row) => ({
      schema: null,
      name: row.name
    }));
  }

  return baseQuery;
}

async function ensureTableExists(databaseConfig, tableName, schemaName) {
  const tables = await listTables(databaseConfig);

  return tables.find((table) => {
    const schemaMatches = (table.schema || "") === (schemaName || "");
    return schemaMatches && table.name === tableName;
  });
}

function normalizePagination(page, limit) {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit =
    Number.isInteger(limit) && limit > 0
      ? Math.min(limit, MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit
  };
}

async function getRowPreview(databaseConfig, tableName, schemaName, page, limit) {
  const db = getConnection(databaseConfig);
  const resolvedTable = await ensureTableExists(
    databaseConfig,
    tableName,
    schemaName || databaseConfig.schema || null
  );

  if (!resolvedTable) {
    const schemaLabel = schemaName ? `${schemaName}.` : "";
    throw new Error(`Table "${schemaLabel}${tableName}" was not found.`);
  }

  const pagination = normalizePagination(page, limit);
  let tableQuery = db(tableName);

  if (resolvedTable.schema) {
    tableQuery = tableQuery.withSchema(resolvedTable.schema);
  }

  const columnInfo = await tableQuery.clone().columnInfo();
  const columnNames = Object.keys(columnInfo);

  if (columnNames.length > 0) {
    tableQuery = tableQuery.orderBy(columnNames[0], "asc");
  }

  const countRow = await tableQuery
    .clone()
    .clearSelect()
    .clearOrder()
    .count({ total: "*" })
    .first();

  const rows = await tableQuery
    .clone()
    .select("*")
    .limit(pagination.limit)
    .offset(pagination.offset);

  return {
    columns: columnNames,
    rows,
    page: pagination.page,
    limit: pagination.limit,
    totalRows: Number(countRow?.total || 0),
    schema: resolvedTable.schema || null,
    table: resolvedTable.name
  };
}

async function destroyConnections() {
  await Promise.all(
    Array.from(connectionCache.values()).map((db) => db.destroy())
  );
  connectionCache.clear();
}

async function destroyConnection(databaseId) {
  const db = connectionCache.get(databaseId);

  if (!db) {
    return;
  }

  await db.destroy();
  connectionCache.delete(databaseId);
}

module.exports = {
  destroyConnection,
  destroyConnections,
  getRowPreview,
  listTables
};

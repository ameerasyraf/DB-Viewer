const runtimeConnections = new Map();

function listRuntimeConnections() {
  return Array.from(runtimeConnections.values());
}

function getRuntimeConnection(databaseId) {
  return runtimeConnections.get(databaseId) || null;
}

function saveRuntimeConnection(config) {
  runtimeConnections.set(config.id, config);
  return config;
}

function removeRuntimeConnection(databaseId) {
  const existing = runtimeConnections.get(databaseId) || null;
  runtimeConnections.delete(databaseId);
  return existing;
}

module.exports = {
  getRuntimeConnection,
  listRuntimeConnections,
  removeRuntimeConnection,
  saveRuntimeConnection
};

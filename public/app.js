const state = {
  databases: [],
  tables: [],
  selectedDatabaseId: "",
  selectedTable: null,
  tableFilter: "",
  tableDropdownOpen: false,
  page: 1,
  pageSize: 50,
  totalRows: 0
};

const elements = {
  quickConnectForm: document.getElementById("quickConnectForm"),
  labelInput: document.getElementById("labelInput"),
  connectionStringInput: document.getElementById("connectionStringInput"),
  clientSelect: document.getElementById("clientSelect"),
  schemaInput: document.getElementById("schemaInput"),
  hostInput: document.getElementById("hostInput"),
  portInput: document.getElementById("portInput"),
  databaseInput: document.getElementById("databaseInput"),
  userInput: document.getElementById("userInput"),
  passwordInput: document.getElementById("passwordInput"),
  connectButton: document.getElementById("connectButton"),
  refreshSourcesButton: document.getElementById("refreshSourcesButton"),
  refreshRowsButton: document.getElementById("refreshRowsButton"),
  databaseList: document.getElementById("databaseList"),
  tableCombobox: document.getElementById("tableCombobox"),
  tableSelect: document.getElementById("tableSelect"),
  tableToggleButton: document.getElementById("tableToggleButton"),
  tableDropdown: document.getElementById("tableDropdown"),
  tableDropdownHint: document.getElementById("tableDropdownHint"),
  tableDropdownList: document.getElementById("tableDropdownList"),
  tableHeading: document.getElementById("tableHeading"),
  viewerSubheading: document.getElementById("viewerSubheading"),
  statusMessage: document.getElementById("statusMessage"),
  tableMeta: document.getElementById("tableMeta"),
  viewerEmptyState: document.getElementById("viewerEmptyState"),
  tableWrap: document.getElementById("tableWrap"),
  resultsHead: document.querySelector("#resultsTable thead"),
  resultsBody: document.querySelector("#resultsTable tbody"),
  rowCountStat: document.getElementById("rowCountStat"),
  databaseCountStat: document.getElementById("databaseCountStat"),
  pageSizeSelect: document.getElementById("pageSizeSelect"),
  pagination: document.getElementById("pagination"),
  paginationLabel: document.getElementById("paginationLabel"),
  prevPageButton: document.getElementById("prevPageButton"),
  nextPageButton: document.getElementById("nextPageButton")
};

async function fetchJson(url) {
  const response = await fetch(url);
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload;
}

async function sendJson(url, method, body) {
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Request failed.");
  }

  return payload;
}

function setStatus(message, isError = false) {
  elements.statusMessage.textContent = message;
  elements.statusMessage.classList.toggle("error", isError);
}

function getSelectedDatabase() {
  return state.databases.find((database) => database.id === state.selectedDatabaseId) || null;
}

function updateHeroStats() {
  elements.databaseCountStat.textContent = state.databases.length.toLocaleString();
}

function getTableDisplayName(table) {
  if (!table) {
    return "";
  }

  return table.schema && table.schema !== "public"
    ? `${table.schema}.${table.name}`
    : table.name;
}

function findTableByDisplayName(displayName) {
  const normalized = displayName.trim().toLowerCase();

  return (
    state.tables.find((table) => getTableDisplayName(table).toLowerCase() === normalized) || null
  );
}

function getFilteredTables() {
  const normalizedFilter = state.tableFilter.trim().toLowerCase();

  if (!normalizedFilter) {
    return state.tables;
  }

  return state.tables.filter((table) =>
    getTableDisplayName(table).toLowerCase().includes(normalizedFilter)
  );
}

function setTableDropdownOpen(isOpen) {
  state.tableDropdownOpen = isOpen && state.tables.length > 0;
  elements.tableDropdown.classList.toggle("hidden", !state.tableDropdownOpen);
  elements.tableCombobox.classList.toggle("open", state.tableDropdownOpen);
  elements.tableSelect.setAttribute("aria-expanded", String(state.tableDropdownOpen));
}

function resetViewerState(message) {
  elements.tableHeading.textContent = "Connect a database to begin";
  elements.viewerSubheading.textContent = message;
  elements.rowCountStat.textContent = "0";
  elements.tableMeta.classList.add("hidden");
  elements.viewerEmptyState.classList.remove("hidden");
  elements.tableWrap.classList.add("hidden");
  elements.pagination.classList.add("hidden");
  elements.resultsHead.innerHTML = "";
  elements.resultsBody.innerHTML = "";
  renderTableSelect();
}

function renderDatabaseList() {
  elements.databaseList.innerHTML = "";
  updateHeroStats();

  if (state.databases.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent = "No sources yet. Use Quick Connect to bring one online.";
    elements.databaseList.appendChild(emptyState);
    return;
  }

  state.databases.forEach((database) => {
    const card = document.createElement("div");
    card.className = "database-card";
    card.tabIndex = 0;
    card.setAttribute("role", "button");

    if (database.id === state.selectedDatabaseId) {
      card.classList.add("active");
    }

    card.innerHTML = `
      <div class="database-card-top">
        <span class="database-name">${database.label}</span>
        <span class="source-badge ${database.source === "runtime" ? "runtime" : "configured"}">
          ${database.source === "runtime" ? "Live" : "Preset"}
        </span>
      </div>
      <div class="database-card-body">
        <span>${database.client.toUpperCase()}</span>
        <span>${database.host}:${database.port}</span>
        <span>${database.database}</span>
      </div>
    `;

    const selectDatabase = async () => {
      state.selectedDatabaseId = database.id;
      state.page = 1;
      await loadTables();
    };

    card.addEventListener("click", selectDatabase);
    card.addEventListener("keydown", async (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        await selectDatabase();
      }
    });

    if (database.source === "runtime") {
      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.className = "remove-connection-button";
      removeButton.textContent = "Remove";
      removeButton.addEventListener("click", async (event) => {
        event.stopPropagation();
        await removeRuntimeConnection(database.id);
      });
      card.appendChild(removeButton);
    }

    elements.databaseList.appendChild(card);
  });
}

function renderTableSelect() {
  elements.tableDropdownList.innerHTML = "";

  if (state.tables.length === 0) {
    elements.tableSelect.disabled = true;
    elements.tableSelect.value = "";
    elements.tableSelect.placeholder = "No tables loaded";
    elements.tableDropdownHint.textContent = "Connect a source to load its tables.";
    setTableDropdownOpen(false);
    return;
  }

  elements.tableSelect.disabled = false;
  elements.tableSelect.placeholder = "Search a table";
  elements.tableSelect.value = state.tableDropdownOpen
    ? state.tableFilter
    : state.selectedTable
      ? getTableDisplayName(state.selectedTable)
      : "";

  const filteredTables = getFilteredTables();
  elements.tableDropdownHint.textContent = filteredTables.length
    ? `${filteredTables.length.toLocaleString()} table${filteredTables.length === 1 ? "" : "s"}`
    : "No matching tables.";

  if (filteredTables.length === 0) {
    const emptyOption = document.createElement("div");
    emptyOption.className = "table-option empty";
    emptyOption.textContent = "No matching tables found.";
    elements.tableDropdownList.appendChild(emptyOption);
    return;
  }

  filteredTables.forEach((table) => {
    const optionButton = document.createElement("button");
    optionButton.type = "button";
    optionButton.className = "table-option";
    optionButton.textContent = getTableDisplayName(table);

    if (
      state.selectedTable &&
      state.selectedTable.name === table.name &&
      (state.selectedTable.schema || "") === (table.schema || "")
    ) {
      optionButton.classList.add("active");
    }

    optionButton.addEventListener("click", async () => {
      await selectTable(table);
      setTableDropdownOpen(false);
      renderTableSelect();
    });

    elements.tableDropdownList.appendChild(optionButton);
  });
}

async function selectTable(table) {
  state.selectedTable = {
    name: table.name,
    schema: table.schema || null
  };
  state.page = 1;
  state.tableFilter = getTableDisplayName(table);
  renderTableSelect();
  await loadRows();
}

function renderRows(payload) {
  const { columns, rows, page, limit, totalRows, schema, table } = payload;
  const fullName = schema ? `${schema}.${table}` : table;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const selectedDatabase = getSelectedDatabase();

  elements.tableHeading.textContent = fullName;
  elements.viewerSubheading.textContent = selectedDatabase
    ? `${selectedDatabase.label} | ${selectedDatabase.host}:${selectedDatabase.port} | ${selectedDatabase.database}`
    : "Connected";
  elements.tableMeta.classList.remove("hidden");
  elements.viewerEmptyState.classList.add("hidden");
  elements.tableMeta.innerHTML = `
    <div>${totalRows.toLocaleString()} total rows</div>
    <div>${columns.length.toLocaleString()} total columns</div>
  `;
  elements.rowCountStat.textContent = rows.length.toLocaleString();

  elements.resultsHead.innerHTML = "";
  elements.resultsBody.innerHTML = "";
  elements.tableWrap.classList.remove("hidden");
  elements.pagination.classList.remove("hidden");

  const headerRow = document.createElement("tr");
  columns.forEach((column) => {
    const th = document.createElement("th");
    th.textContent = column;
    headerRow.appendChild(th);
  });
  elements.resultsHead.appendChild(headerRow);

  rows.forEach((row) => {
    const tr = document.createElement("tr");

    columns.forEach((column) => {
      const td = document.createElement("td");
      const value = row[column];
      td.textContent =
        value === null || value === undefined
          ? "NULL"
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
      tr.appendChild(td);
    });

    elements.resultsBody.appendChild(tr);
  });

  if (rows.length === 0) {
    const emptyRow = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = Math.max(columns.length, 1);
    td.className = "empty-table";
    td.textContent = "No rows on this page.";
    emptyRow.appendChild(td);
    elements.resultsBody.appendChild(emptyRow);
  }

  elements.paginationLabel.textContent = `Page ${page} of ${totalPages}`;
  elements.prevPageButton.disabled = page <= 1;
  elements.nextPageButton.disabled = page >= totalPages;
  setStatus(`Showing ${rows.length.toLocaleString()} rows from ${fullName}.`);
  state.page = page;
  state.pageSize = limit;
  state.totalRows = totalRows;
}

async function loadDatabases(preferredDatabaseId) {
  try {
    const databases = await fetchJson("/api/databases");
    state.databases = databases;
    const currentStillExists = state.databases.some(
      (database) => database.id === state.selectedDatabaseId
    );

    if (preferredDatabaseId) {
      state.selectedDatabaseId = preferredDatabaseId;
    } else if (!currentStillExists) {
      state.selectedDatabaseId = state.databases[0]?.id || "";
    }

    renderDatabaseList();

    if (state.selectedDatabaseId) {
      await loadTables();
    } else {
      resetViewerState("Nothing connected yet.");
      setStatus("Use Quick Connect to add a database source.");
    }
  } catch (error) {
    resetViewerState("Connection list unavailable.");
    setStatus(error.message, true);
  }
}

async function loadTables() {
  if (!state.selectedDatabaseId) {
    return;
  }

  try {
    setStatus("Loading tables...");
    elements.tableWrap.classList.add("hidden");
    elements.pagination.classList.add("hidden");
    elements.tableMeta.classList.add("hidden");

    const tables = await fetchJson(
      `/api/databases/${encodeURIComponent(state.selectedDatabaseId)}/tables`
    );

    state.tables = tables;
    state.selectedTable = tables[0] || null;
    renderDatabaseList();
    renderTableSelect();

    if (state.selectedTable) {
      await loadRows();
    } else {
      elements.tableHeading.textContent = "No tables available";
      elements.viewerSubheading.textContent = "This source connected, but it has no base tables.";
      elements.viewerEmptyState.classList.remove("hidden");
      setStatus("This database does not expose any base tables.");
      elements.rowCountStat.textContent = "0";
    }
  } catch (error) {
    state.tables = [];
    state.selectedTable = null;
    resetViewerState("Unable to load this source.");
    renderDatabaseList();
    setStatus(error.message, true);
  }
}

async function loadRows() {
  if (!state.selectedDatabaseId || !state.selectedTable) {
    return;
  }

  const params = new URLSearchParams({
    table: state.selectedTable.name,
    page: String(state.page),
    limit: String(state.pageSize)
  });

  if (state.selectedTable.schema) {
    params.set("schema", state.selectedTable.schema);
  }

  try {
    setStatus("Loading rows...");
    const payload = await fetchJson(
      `/api/databases/${encodeURIComponent(state.selectedDatabaseId)}/rows?${params.toString()}`
    );
    renderRows(payload);
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function removeRuntimeConnection(databaseId) {
  try {
    await sendJson(`/api/databases/${encodeURIComponent(databaseId)}`, "DELETE");

    if (state.selectedDatabaseId === databaseId) {
      state.selectedDatabaseId = "";
      state.selectedTable = null;
      state.tables = [];
      state.page = 1;
    }

    await loadDatabases();
    setStatus("Runtime connection removed.");
  } catch (error) {
    setStatus(error.message, true);
  }
}

function handleTableInputFocus() {
  if (state.tableDropdownOpen) {
    return;
  }

  state.tableFilter = "";
  elements.tableSelect.value = "";
  setTableDropdownOpen(true);
  renderTableSelect();
}

elements.quickConnectForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const payload = {
    label: elements.labelInput.value,
    connectionString: elements.connectionStringInput.value,
    client: elements.clientSelect.value,
    schema: elements.schemaInput.value,
    host: elements.hostInput.value,
    port: elements.portInput.value,
    database: elements.databaseInput.value,
    user: elements.userInput.value,
    password: elements.passwordInput.value
  };

  try {
    elements.connectButton.disabled = true;
    setStatus("Validating connection and loading tables...");
    const created = await sendJson("/api/connections", "POST", payload);
    elements.passwordInput.value = "";
    await loadDatabases(created.id);
    setStatus(`Connected to ${created.label}.`);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    elements.connectButton.disabled = false;
  }
});

elements.refreshSourcesButton.addEventListener("click", async () => {
  await loadDatabases(state.selectedDatabaseId);
});

elements.refreshRowsButton.addEventListener("click", async () => {
  await loadRows();
});

elements.tableToggleButton.addEventListener("click", () => {
  if (elements.tableSelect.disabled) {
    return;
  }

  if (state.tableDropdownOpen) {
    setTableDropdownOpen(false);
    renderTableSelect();
    return;
  }

  elements.tableSelect.focus();
  handleTableInputFocus();
});

elements.tableSelect.addEventListener("input", async (event) => {
  state.tableFilter = event.target.value;
  setTableDropdownOpen(true);
  renderTableSelect();
});

elements.tableSelect.addEventListener("focus", () => {
  handleTableInputFocus();
});

elements.tableSelect.addEventListener("keydown", async (event) => {
  if (event.key === "Escape") {
    setTableDropdownOpen(false);
    state.tableFilter = state.selectedTable ? getTableDisplayName(state.selectedTable) : "";
    renderTableSelect();
    return;
  }

  if (event.key === "Enter") {
    event.preventDefault();

    const filteredTables = getFilteredTables();
    if (filteredTables.length > 0) {
      await selectTable(filteredTables[0]);
      setTableDropdownOpen(false);
      renderTableSelect();
    }
  }
});

elements.pageSizeSelect.addEventListener("change", async (event) => {
  state.pageSize = Number.parseInt(event.target.value, 10);
  state.page = 1;
  await loadRows();
});

elements.prevPageButton.addEventListener("click", async () => {
  if (state.page > 1) {
    state.page -= 1;
    await loadRows();
  }
});

elements.nextPageButton.addEventListener("click", async () => {
  const totalPages = Math.max(1, Math.ceil(state.totalRows / state.pageSize));

  if (state.page < totalPages) {
    state.page += 1;
    await loadRows();
  }
});

elements.clientSelect.addEventListener("change", () => {
  const defaultPorts = {
    pg: "5432",
    mssql: "1433",
    mysql2: "3306"
  };
  const defaultSchemas = {
    pg: "public",
    mssql: "dbo",
    mysql2: ""
  };

  if (!elements.portInput.value) {
    elements.portInput.value = defaultPorts[elements.clientSelect.value] || "";
  }

  if (!elements.schemaInput.value) {
    elements.schemaInput.value = defaultSchemas[elements.clientSelect.value] || "";
  }
});

elements.portInput.value = "5432";
elements.schemaInput.value = "public";
loadDatabases();

document.addEventListener("click", (event) => {
  if (!elements.tableCombobox.contains(event.target)) {
    setTableDropdownOpen(false);
    state.tableFilter = state.selectedTable ? getTableDisplayName(state.selectedTable) : "";
    renderTableSelect();
  }
});

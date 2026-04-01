# Vault View

Small internal web UI for browsing multiple company databases from one place.

## What it does

- Lets you pick from a configured list of databases
- Lets users quick-connect from the UI with a connection string or manual credentials
- Lists the base tables exposed by that database
- Shows a paginated preview of table rows in the browser
- Supports `mssql`, `pg`, and `mysql2`

## Quick start

### Run with Docker

1. Start the app:

   ```bash
   sh docker/scripts/start.sh
   ```

2. Open `http://localhost:3000`

3. In the Quick Connect form, either:

- paste a connection string like `postgresql://user:password@host:5433/database`
- or enter `host`, `port`, `database`, `username`, and `password`

Optional: if you still want preset connections, create `config/databases.local.json` first:

```bash
copy config\\databases.local.example.json config\\databases.local.json
```

Stop it with:

```bash
sh docker/scripts/stop.sh
```

Rebuild and start the latest production container again with:

```bash
sh docker/scripts/start.sh
```

### Run with Docker Dev Mode

This mode mounts your local code into the container and runs `npm run dev`, so backend changes reload automatically and frontend/static file edits show up without rebuilding.

Start dev mode:

```bash
sh docker/scripts/start-dev.sh
```

Detached dev mode:

```bash
sh docker/scripts/start-dev.sh -d
```

Stop dev mode:

```bash
sh docker/scripts/stop.sh
```

### Run locally without Docker

1. Install dependencies:

   ```bash
   npm install
   ```

2. Start the app:

   ```bash
   npm start
   ```

3. Open `http://localhost:3000`

## Config format

Each preset entry in `config/databases.local.json` needs:

- `id`: unique slug used by the API
- `label`: friendly name shown in the UI
- `client`: `mssql`, `pg`, or `mysql2`
- `host`, `port`, `database`, `user`, `password`
- `schema`: optional default schema like `dbo` or `public`

## Notes

- Quick-connect databases are stored in memory only, so they disappear when the app restarts.
- Preset databases come from `config/databases.local.json` if that file exists.
- Use read-only accounts for safety.

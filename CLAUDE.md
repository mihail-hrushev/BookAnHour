# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- Run the server: `npm start` (runs `node app.js`, listens on port 3000)
- No test suite is configured yet (`npm test` is a placeholder that exits with an error)
- No lint/build step is configured

## Architecture

This is an early-stage Node.js/Express backend (ESM, `"type": "module"`) that connects to a SQL Server database using Windows Integrated Auth via `msnodesqlv8`.

- `app.js` — entry point; instantiates `AwpConnect` and starts listening.
- `src/awpConnect.js` — `AwpConnect` class wraps the Express app; `Initialize()` calls `connectToDatabase()` and defines routes. Note: the server is currently started twice (once in `app.js`, once inside `Initialize()`), and the port is hardcoded to 3000 in both places rather than using `this.port`.
- `src/DAL/config.js` — SQL Server connection config (server, database, driver, trusted connection). Points at a specific environment (`QA002...`), so this is likely meant to be parameterized per environment rather than hardcoded long-term.
- `src/DAL/sqlBase.js` — `connectToDatabase()` opens the mssql pool and calls `ensureSchema`, which iterates all models and calls `ensureTable(pool)` on each — i.e., tables are created automatically on startup if missing.
- `src/DAL/models/BaseModel.js` — base class for DAL models. Subclasses declare `static tableName` and `static columns` (array of `{ name, definition }` SQL fragments); `BaseModel` provides `tableExists`/`ensureTable` using `INFORMATION_SCHEMA` checks and dynamic `CREATE TABLE` generation.
- `src/DAL/models/UserModel.js` — example model (`Users` table). Passwords are salted/hashed with `crypto.scryptSync`; `create()` and `verifyPassword()` are the only data-access methods so far.
- `src/DAL/models/index.js` — registers all models in an array; this is what `ensureSchema` iterates over, so new models must be added here to get auto-provisioned.
- `src/Routers/` — empty directory, presumably intended for Express route modules (none exist yet; the only route is the inline `/` handler in `awpConnect.js`).
- `client/index.html` — placeholder static HTML, not yet wired to the Express app (no static-file middleware is configured).

## Adding a new DAL model

Follow the `UserModel` pattern: extend `BaseModel`, define `tableName` and `columns`, then add the class to the array exported from `src/DAL/models/index.js` so it gets picked up by `ensureSchema` on startup.

# otto_express

## Session storage integrations

SQLite is an **opt-in integration**. Installing `@emsquared/otto_express` no longer
automatically installs `connect-sqlite3`, `sqlite3`, or their native-build dependency
tree. The SQLite adapter is declared as an optional peer dependency and is resolved
only when SQLite session storage is selected.

An application that uses SQLite must install the adapter explicitly:

```sh
npm install connect-sqlite3@^0.9.15
```

The existing configuration (including the original spelling of
`useSQliteFileStore`) remains supported:

```ts
import { oexpress } from '@emsquared/otto_express';

const app = oexpress({
  cwd: process.cwd(),
  useSQliteFileStore: true,
  session: {
    name: 'app.sid',
    secret: process.env.SESSION_SECRET // set a strong secret in your environment
  }
});
```

The adapter still uses `sessions.db` in the configured working directory.
If you enable SQLite without installing the adapter, app initialization throws
an actionable error; it does not fall back to another session backend.
If installation is present but broken (for example a missing native binding),
the original initialization error is preserved.

Apps without SQLite sessions do not need to change their configuration.
Existing custom stores supplied through `useThisSessionStore` take precedence;
if both built-in file-store flags are set, the session-file-store option retains
precedence without loading SQLite. Apps using externally managed middleware
(e.g. Mongo-backed sessions) do not need the SQLite adapter.

**Migration:** after updating Otto Express, refresh the application's lockfile
and run `npm ls connect-sqlite3 sqlite3` to confirm that unused packages are gone.
Other dependencies may still install SQLite independently. If the app uses
SQLite, explicitly add the adapter first and verify session persistence across
restart before deploying.

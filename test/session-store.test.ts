import assert = require('node:assert/strict');
import { once } from 'node:events';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { oexpress } from '../express';

async function exerciseSession(app: ReturnType<typeof oexpress>) {
    app.get('/counter', (req, res) => {
        const session = (req as any).session;
        session.count = (session.count || 0) + 1;
        res.json({ count: session.count });
    });
    const server = createServer(app);
    server.listen(0, '127.0.0.1');
    try {
        await once(server, 'listening');
        const address = server.address();
        assert.ok(address && typeof address !== 'string');
        const url = 'http://127.0.0.1:' + address.port + '/counter';
        const first = await fetch(url);
        assert.equal(first.status, 200);
        assert.deepEqual(await first.json(), { count: 1 });
        const cookie = first.headers.get('set-cookie')?.split(';')[0];
        assert.ok(cookie);
        const second = await fetch(url, { headers: { cookie } });
        assert.equal(second.status, 200);
        assert.deepEqual(await second.json(), { count: 2 });
    } finally {
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) =>
            server.close(error => error ? reject(error) : resolve()));
    }
}

async function run() {
    const manifest = require('../package.json');
    assert.equal(manifest.optionalDependencies?.['connect-sqlite3'], undefined);
    assert.equal(manifest.peerDependencies['connect-sqlite3'], '^0.9.15');
    assert.equal(manifest.peerDependenciesMeta['connect-sqlite3'].optional, true);

    // Basic apps and custom stores work whether the adapter is installed or not.
    const app = oexpress({ publicFolders: [] });
    assert.equal(typeof app.use, 'function');
    await exerciseSession(oexpress({
        publicFolders: [],
        useSQliteFileStore: true,
        useThisSessionStore: session => session.MemoryStore,
        session: { name: 'test.sid', secret: 'test-only-session-secret' }
    }));
    console.log('default app and custom session store passed');

    let installed = true;
    try {
        require.resolve('connect-sqlite3');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'MODULE_NOT_FOUND') throw error;
        installed = false;
    }
    const cwd = mkdtempSync(join(tmpdir(), 'otto-sqlite-test-'));
    const config = {
        cwd, publicFolders: [], useSQliteFileStore: true,
        session: { name: 'sqlite.sid', secret: 'test-only-sqlite-secret' }
    };
    try {
        if (!installed) {
            assert.throws(() => oexpress(config), /npm install connect-sqlite3@\^0\.9\.15/);
            assert.equal(existsSync(join(cwd, 'sessions.db')), false);
            console.log('missing SQLite adapter reports actionable error');
        } else {
            await exerciseSession(oexpress(config));
            assert.equal(existsSync(join(cwd, 'sessions.db')), true);
            console.log('explicit SQLite adapter persisted a session across requests');
        }
    } finally {
        rmSync(cwd, { recursive: true, force: true });
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});

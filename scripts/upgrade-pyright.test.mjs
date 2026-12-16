import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prepareUpgrade, selectRelease } from './upgrade-pyright.mjs';

const now = Date.parse('2026-12-16T12:00:00Z');
const release = (tag_name, published_at = '2026-12-01T00:00:00Z', extra = {}) => ({
    tag_name, published_at, draft: false, prerelease: false, ...extra,
});

test('selects the highest stable version at least 72 hours old, not the newest publication', () => {
    assert.equal(selectRelease([
        release('1.1.420', '2026-12-16T00:00:00Z'),
        release('1.1.418', '2026-12-13T12:00:00Z'),
        release('1.1.419', '2026-12-13T12:00:01Z'),
        release('1.1.99'),
        release('1.1.417', '2026-12-12T00:00:00Z'),
        release('1.1.421', undefined, { draft: true }),
        release('1.1.422', undefined, { prerelease: true }),
        release('1.1.423-beta.1'),
    ], '1.1.414', now), '1.1.418');
});

test('does not downgrade or bump a worker when there is no eligible upgrade', () => {
    assert.equal(selectRelease([
        release('1.1.414'),
        release('1.1.413'),
        release('1.1.415', '2026-12-16T00:00:00Z'),
    ], '1.1.414', now), undefined);
});

test('rejects invalid current versions and stable release publication dates', () => {
    assert.throws(() => selectRelease([], 'main', now), /stable semver/);
    assert.throws(() => selectRelease([release('1.1.415', 'invalid')], '1.1.414', now),
        /Invalid publication date/);
});

test('bumps only the worker patch, keeps the consumer in sync, and preserves changelog history', async (t) => {
    const root = await mkdtemp(join(tmpdir(), 'upgrade-pyright-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(join(root, 'packages/pyright-worker'), { recursive: true });
    await mkdir(join(root, 'apps/playground'), { recursive: true });
    const workerPath = join(root, 'packages/pyright-worker/package.json');
    const appPath = join(root, 'apps/playground/package.json');
    const changelogPath = join(root, 'packages/pyright-worker/changelog.md');
    await writeFile(workerPath, JSON.stringify({
        name: '@mp-typing/pyright-worker',
        version: '0.4.9',
        devDependencies: { pyright: 'git+https://github.com/microsoft/pyright.git#1.1.414' },
    }));
    await writeFile(appPath, JSON.stringify({
        version: '0.2.1',
        dependencies: { '@mp-typing/pyright-worker': '0.4.9', '@mp-typing/lsp-client': '0.3.0' },
    }));
    const history = '# Changelog\n\n## Unreleased\n\n- Existing change.\n';
    await writeFile(changelogPath, history);
    const releases = [release('1.1.418')];
    assert.deepEqual(await prepareUpgrade(root, releases, now), {
        pyrightVersion: '1.1.418', workerVersion: '0.4.10',
    });
    const worker = JSON.parse(await readFile(workerPath, 'utf8'));
    const app = JSON.parse(await readFile(appPath, 'utf8'));
    assert.equal(worker.version, '0.4.10');
    assert.equal(worker.devDependencies.pyright, 'git+https://github.com/microsoft/pyright.git#1.1.418');
    assert.equal(app.version, '0.2.1');
    assert.equal(app.dependencies[worker.name], '0.4.10');
    assert.equal(app.dependencies['@mp-typing/lsp-client'], '0.3.0');
    const changelog = await readFile(changelogPath, 'utf8');
    assert.match(changelog, /## 0\.4\.10 - 2026-12-16/);
    assert.match(changelog, /from 1\.1\.414 to 1\.1\.418/);
    assert.ok(changelog.endsWith(history.slice('# Changelog\n'.length)));
    const before = await Promise.all([workerPath, appPath, changelogPath].map(path => readFile(path, 'utf8')));
    assert.equal(await prepareUpgrade(root, releases, now), undefined);
    assert.deepEqual(await Promise.all([workerPath, appPath, changelogPath].map(path => readFile(path, 'utf8'))), before);
});

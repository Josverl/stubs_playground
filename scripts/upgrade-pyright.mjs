import assert from 'node:assert/strict';
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const dependencyPrefix = 'git+https://github.com/microsoft/pyright.git#';
const cooldownMs = 3 * 24 * 60 * 60 * 1000;

function compareVersions(left, right) {
    const a = left.split('.').map(Number);
    const b = right.split('.').map(Number);
    return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function selectRelease(releases, currentVersion, now = Date.now()) {
    assert.match(currentVersion, stableVersion, 'Current Pyright version must be stable semver');
    const eligible = releases.filter((release) => {
        if (release.draft || release.prerelease || !stableVersion.test(release.tag_name)) return false;
        const published = Date.parse(release.published_at);
        assert.ok(Number.isFinite(published), `Invalid publication date for Pyright ${release.tag_name}`);
        return published <= now - cooldownMs && compareVersions(release.tag_name, currentVersion) > 0;
    });
    eligible.sort((left, right) => compareVersions(right.tag_name, left.tag_name));
    return eligible[0]?.tag_name;
}

export async function prepareUpgrade(root, releases, now = Date.now()) {
    const workerPath = resolve(root, 'packages/pyright-worker/package.json');
    const appPath = resolve(root, 'apps/playground/package.json');
    const changelogPath = resolve(root, 'packages/pyright-worker/changelog.md');
    const worker = JSON.parse(await readFile(workerPath, 'utf8'));
    const app = JSON.parse(await readFile(appPath, 'utf8'));
    const dependency = worker.devDependencies.pyright;
    assert.ok(dependency.startsWith(dependencyPrefix), 'Expected a pinned Pyright Git dependency');
    const previous = dependency.slice(dependencyPrefix.length);
    const pyrightVersion = selectRelease(releases, previous, now);
    if (!pyrightVersion) return undefined;

    assert.match(worker.version, stableVersion, 'Worker must have a stable version before a patch release');
    assert.equal(app.dependencies[worker.name], worker.version, 'Playground worker dependency is out of sync');
    const [major, minor, patch] = worker.version.split('.').map(Number);
    const workerVersion = `${major}.${minor}.${patch + 1}`;
    const changelog = await readFile(changelogPath, 'utf8');
    assert.ok(changelog.startsWith('# Changelog\n'), 'Unexpected worker changelog format');
    const entry = [
        `## ${workerVersion} - ${new Date(now).toISOString().slice(0, 10)}`,
        '',
        '### Changed',
        '',
        `- Upgraded the bundled Pyright engine from ${previous} to ${pyrightVersion}`,
        '  and refreshed its matching typeshed archive and runtime manifest.',
        '',
    ].join('\n');
    worker.version = workerVersion;
    worker.devDependencies.pyright = `${dependencyPrefix}${pyrightVersion}`;
    app.dependencies[worker.name] = workerVersion;
    await writeFile(workerPath, `${JSON.stringify(worker, null, 2)}\n`);
    await writeFile(appPath, `${JSON.stringify(app, null, 2)}\n`);
    await writeFile(changelogPath, changelog.replace('# Changelog\n', `# Changelog\n\n${entry}`));
    return { pyrightVersion, workerVersion };
}

async function main() {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const pages = JSON.parse(await readFile(process.argv[2], 'utf8'));
    const upgrade = await prepareUpgrade(root, pages.flat());
    if (process.env.GITHUB_OUTPUT) {
        await appendFile(process.env.GITHUB_OUTPUT, [
            `upgraded=${Boolean(upgrade)}`,
            ...(upgrade ? [
                `pyright_version=${upgrade.pyrightVersion}`,
                `worker_version=${upgrade.workerVersion}`,
            ] : []),
            '',
        ].join('\n'));
    }
    console.log(upgrade
        ? `Prepared worker ${upgrade.workerVersion} with Pyright ${upgrade.pyrightVersion}`
        : 'No newer stable Pyright release has completed the 72-hour cooldown.');
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}

import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeExtraPaths } from '../src/extra-paths.ts';

test('preserves custom workspace and stub import roots in order', () => {
    assert.deepEqual(normalizeExtraPaths([
        '/workspace',
        '/workspace/lib',
        '/workspace/rom',
        '/workspace/rom/lib/',
        '/extra/custom-stubs/',
        '/workspace/rom/lib',
        '/typeshed-micropython',
        '/workspace-other/lib',
        '/extra',
    ]), ['.', 'lib', 'rom', 'rom/lib', '../extra/custom-stubs']);
});

test('rejects traversal and malformed supported import roots', () => {
    for (const path of [
        '/workspace/../outside',
        '/workspace/rom/./lib',
        '/workspace/rom//lib',
        '/workspace/rom\\lib',
        '/extra/package/../other',
        '/extra/package\0',
    ]) {
        assert.throws(() => normalizeExtraPaths([path]), TypeError, path);
    }
});

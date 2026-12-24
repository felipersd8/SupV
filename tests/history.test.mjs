import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {register} from 'node:module';

import {createGiMocks} from './gi-mock-loader.mjs';

const mocks = createGiMocks();
globalThis.__supvGiMocks = mocks;
register('./gi-mock-loader.mjs', import.meta.url);

const {History, ItemType} = await import('../src/history.js');

function makeTempDir() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'supv-test-'));
}

function loadCinnamonHistoryClass() {
    const code = fs.readFileSync(new URL('../cinnamon/history.js', import.meta.url), 'utf8');
    const mod = {exports: {}};
    const sandbox = {
        module: mod,
        exports: mod.exports,
        TextEncoder,
        TextDecoder,
        Date,
        Map,
        Set,
        JSON,
        Math,
        Number,
        Array,
        Object,
        global: {logWarning() {}},
        imports: {
            gi: {GLib: mocks.GLib, Gio: mocks.Gio},
            signals: mocks.Signals,
        },
    };
    vm.runInNewContext(code, sandbox);
    return mod.exports.History;
}

test('History dedupes text, preserves pins, and trims unpinned items only', () => {
    const dir = makeTempDir();
    try {
        const h = new History({cacheDir: dir, maxItems: 2, persist: false});
        const a = h.addText('alpha');
        a.timestamp = 1000;
        const b = h.addText('beta');
        b.timestamp = 2000;
        h.togglePin(a.id);

        const c = h.addText('gamma');
        c.timestamp = 3000;
        const d = h.addText('delta');
        d.timestamp = 4000;

        // Pinned 'alpha' stays at top; only 2 unpinned ('delta', 'gamma') remain
        assert.deepEqual(h.items.map(i => i.text), ['alpha', 'delta', 'gamma']);

        // Dedupe moves existing item up
        h.addText('gamma');
        assert.deepEqual(h.items.map(i => i.text), ['alpha', 'gamma', 'delta']);

        // clearUnpinned preserves pinned
        h.clearUnpinned();
        assert.deepEqual(h.items.map(i => i.text), ['alpha']);

        h.destroy();
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

test('History.touch promotes item to top without re-adding', () => {
    const dir = makeTempDir();
    try {
        const h = new History({cacheDir: dir, maxItems: 10, persist: false});
        const a = h.addText('primeiro');
        a.timestamp = 1798077000000;
        const b = h.addText('segundo');
        b.timestamp = 1798077001000;
        h._sort();

        assert.equal(h.items[0].text, 'segundo');
        h.touch(a.id);
        assert.equal(h.items[0].text, 'primeiro');
        assert.equal(h.items.length, 2);

        h.destroy();
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

test('Regression: History.load preserves 64-bit timestamps and chronological order across reload', () => {
    const dir = makeTempDir();
    try {
        // Timestamps chosen right across the signed 32-bit boundary so `ts | 0` inverts their order
        const olderTs = 0x1a000000000 + 0x7fffffff; // (olderTs | 0) === +2147483647
        const newerTs = olderTs + 1000;             // (newerTs | 0) === -2147482649
        assert.ok((olderTs | 0) > (newerTs | 0), 'precondition: 32-bit truncation would invert order');

        const h1 = new History({cacheDir: dir, maxItems: 10, persist: true});
        const first = h1.addText('mais antigo');
        first.timestamp = olderTs;
        const second = h1.addText('mais recente');
        second.timestamp = newerTs;
        h1._sort();
        h1.flush();

        // Check private file permissions on flush()
        const stat = fs.statSync(path.join(dir, 'history.json'));
        assert.equal(stat.mode & 0o777, 0o600);
        h1.destroy();

        const h2 = new History({cacheDir: dir, maxItems: 10, persist: true});
        h2.load();
        assert.deepEqual(h2.items.map(i => i.text), ['mais recente', 'mais antigo']);
        assert.equal(h2.items[0].timestamp, newerTs);
        assert.equal(h2.items[1].timestamp, olderTs);
        h2.destroy();
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

test('Regression: History.destroy with persist=false deletes all session images from disk', () => {
    const dir = makeTempDir();
    try {
        const h = new History({cacheDir: dir, maxItems: 10, persist: false});
        const fakePng = new mocks.GLib.Bytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]));
        const item = h.addImage(fakePng, {width: 100, height: 50});
        assert.equal(item.type, ItemType.IMAGE);
        assert.ok(fs.existsSync(item.file), 'image file was written to img/');

        h.destroy();

        const remainingImages = fs.readdirSync(path.join(dir, 'img'));
        assert.deepEqual(remainingImages, [], 'no session image should leak after destroy when persist=false');
        assert.equal(fs.existsSync(path.join(dir, 'history.json')), false);
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

test('Cinnamon History passes 64-bit timestamp reload and private destroy regression tests', () => {
    const CinnamonHistory = loadCinnamonHistoryClass();
    const dir = makeTempDir();
    try {
        const olderTs = 0x1a000000000 + 0x7fffffff;
        const newerTs = olderTs + 1000;

        const h1 = new CinnamonHistory({cacheDir: dir, maxItems: 10, persist: true});
        const first = h1.addText('antigo');
        first.timestamp = olderTs;
        const second = h1.addText('recente');
        second.timestamp = newerTs;
        h1._sort();
        h1.flush();
        h1.destroy();

        const h2 = new CinnamonHistory({cacheDir: dir, maxItems: 10, persist: true});
        h2.load();
        assert.deepEqual(Array.from(h2.items, i => i.text), ['recente', 'antigo']);
        assert.equal(h2.items[0].timestamp, newerTs);
        h2.destroy();

        const privDir = makeTempDir();
        try {
            const hPriv = new CinnamonHistory({cacheDir: privDir, maxItems: 10, persist: false});
            const fakePng = new mocks.GLib.Bytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 9, 8, 7]));
            const img = hPriv.addImage(fakePng);
            assert.ok(fs.existsSync(img.file));
            hPriv.destroy();
            assert.deepEqual(fs.readdirSync(path.join(privDir, 'img')), []);
        } finally {
            fs.rmSync(privDir, {recursive: true, force: true});
        }
    } finally {
        fs.rmSync(dir, {recursive: true, force: true});
    }
});

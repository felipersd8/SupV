import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);

test('metadata.json is valid and matches schema/uuid conventions', () => {
    const gnomeMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/metadata.json'), 'utf8'));
    const cinnamonMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'cinnamon/metadata.json'), 'utf8'));
    assert.equal(gnomeMeta.uuid, 'supv@felipersd8.github.io');
    assert.equal(cinnamonMeta.uuid, gnomeMeta.uuid);
    assert.equal(gnomeMeta['settings-schema'], 'org.gnome.shell.extensions.supv');
    assert.ok(Array.isArray(gnomeMeta['shell-version']) && gnomeMeta['shell-version'].includes('51'));
});

test('all src/*.js modules are included in both build-deb.sh and build-zip.sh', () => {
    const srcJsFiles = fs.readdirSync(path.join(ROOT, 'src')).filter(f => f.endsWith('.js'));
    const debScript = fs.readFileSync(path.join(ROOT, 'packaging/build-deb.sh'), 'utf8');
    const zipScript = fs.readFileSync(path.join(ROOT, 'packaging/build-zip.sh'), 'utf8');

    for (const file of srcJsFiles) {
        assert.ok(debScript.includes(file), `packaging/build-deb.sh deve empacotar ${file}`);
        assert.ok(zipScript.includes(file), `packaging/build-zip.sh deve empacotar ${file}`);
    }
});

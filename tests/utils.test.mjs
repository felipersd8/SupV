import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ItemType,
    filterHistoryItems,
    formatSize,
    makePreview,
    normalizeAccel,
    toSafeNonNegativeInt,
} from '../src/utils.js';

test('normalizeAccel normalizes case and whitespace', () => {
    assert.equal(normalizeAccel('<Super>v'), '<super>v');
    assert.equal(normalizeAccel('  <SUPER> V '), '<super>v');
    assert.equal(normalizeAccel('<Control><Shift>V'), '<control><shift>v');
});

test('formatSize formats bytes, kilobytes, and megabytes', () => {
    assert.equal(formatSize(0), '0 B');
    assert.equal(formatSize(512), '512 B');
    assert.equal(formatSize(1024), '1.0 KB');
    assert.equal(formatSize(1536), '1.5 KB');
    assert.equal(formatSize(1024 * 1024), '1.0 MB');
    assert.equal(formatSize(2.5 * 1024 * 1024), '2.5 MB');
});

test('makePreview strips surrounding blank lines and expands tabs', () => {
    const res = makePreview('\n\n\tlinha 1\r\nlinha 2\n   \n');
    assert.equal(res.text, '    linha 1\nlinha 2');
    assert.equal(res.truncated, false);
});

test('makePreview truncates beyond 4 lines or 240 chars', () => {
    const fiveLines = makePreview('a\nb\nc\nd\ne');
    assert.equal(fiveLines.truncated, true);
    assert.equal(fiveLines.text, 'a\nb\nc\nd…');

    const longText = makePreview('x'.repeat(300));
    assert.equal(longText.truncated, true);
    assert.ok(longText.text.endsWith('…'));
    assert.ok(longText.text.length <= 161);
});

test('toSafeNonNegativeInt preserves 64-bit timestamps without 32-bit overflow', () => {
    const ts2026 = 1798077400000;
    assert.equal(toSafeNonNegativeInt(ts2026), ts2026);
    assert.notEqual(ts2026 | 0, ts2026); // confirma que `| 0` teria corrompido
    assert.equal(toSafeNonNegativeInt(-50), 0);
    assert.equal(toSafeNonNegativeInt(NaN), 0);
    assert.equal(toSafeNonNegativeInt(undefined), 0);
    assert.equal(toSafeNonNegativeInt(42.9), 42);
});

test('filterHistoryItems matches both text items and image metadata', () => {
    const items = [
        {type: ItemType.TEXT, text: 'Olá Ubuntu 26.04'},
        {type: ItemType.TEXT, text: 'git commit -m fix'},
        {type: ItemType.IMAGE, width: 1920, height: 1080},
    ];

    assert.equal(filterHistoryItems(items, '').length, 3);
    assert.equal(filterHistoryItems(items, 'ubuntu').length, 1);
    assert.equal(filterHistoryItems(items, 'imagem').length, 1);
    assert.equal(filterHistoryItems(items, 'png').length, 1);
    assert.equal(filterHistoryItems(items, '1920x1080').length, 1);
    assert.equal(filterHistoryItems(items, '1920×1080').length, 1);
    assert.equal(filterHistoryItems(items, 'nao-existe').length, 0);
});

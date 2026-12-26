// utils.js — funções puras compartilhadas (prévia, formatação, filtro, sanitização).
export const ItemType = Object.freeze({
    TEXT: 'text',
    IMAGE: 'image',
});

export const PREVIEW_MAX_LINES = 4;
export const PREVIEW_MAX_CHARS = 240;
export const PREVIEW_MAX_LINE_CHARS = 160;

/**
 * Comparação tolerante de aceleradores do GNOME: '<Super>v' ≡ '<super>V'.
 * @param {string} accel
 * @returns {string}
 */
export function normalizeAccel(accel) {
    return accel.trim().toLowerCase().replace(/\s+/g, '');
}

/**
 * Formata tamanho em bytes de forma legível.
 * @param {number} bytes
 * @returns {string}
 */
export function formatSize(bytes) {
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Gera a prévia truncada de um item de texto para exibição no card.
 * @param {string} text
 * @returns {{text: string, truncated: boolean}}
 */
export function makePreview(text) {
    const normalized = text.replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
    let lines = normalized.split('\n');
    // Remove linhas vazias no início/fim para o card não ficar "oco".
    while (lines.length > 0 && lines[0].trim() === '')
        lines.shift();
    while (lines.length > 0 && lines[lines.length - 1].trim() === '')
        lines.pop();
    let truncated = false;
    if (lines.length > PREVIEW_MAX_LINES) {
        lines = lines.slice(0, PREVIEW_MAX_LINES);
        truncated = true;
    }
    lines = lines.map(l => {
        if (l.length > PREVIEW_MAX_LINE_CHARS) {
            truncated = true;
            return l.slice(0, PREVIEW_MAX_LINE_CHARS);
        }
        return l;
    });
    let out = lines.join('\n');
    if (out.length > PREVIEW_MAX_CHARS) {
        out = out.slice(0, PREVIEW_MAX_CHARS);
        truncated = true;
    }
    if (truncated)
        out = `${out.trimEnd()}…`;
    return {text: out, truncated};
}

/**
 * Valida e normaliza um número inteiro não-negativo preservando precisão de 53 bits
 * (evita truncamento de 32 bits com `| 0`, crítico para timestamps de Date.now()).
 * @param {unknown} value
 * @returns {number}
 */
export function toSafeNonNegativeInt(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0)
        return 0;
    return Math.floor(n);
}

/**
 * Filtra itens do histórico pelo texto digitado (case-insensitive).
 * Busca tanto no conteúdo de itens de texto quanto nos metadados de imagens.
 * @param {Array<object>} items
 * @param {string} filter
 * @returns {Array<object>}
 */
export function filterHistoryItems(items, filter) {
    if (!filter)
        return items;
    const needle = filter.toLowerCase();
    return items.filter(item => {
        if (item.type === ItemType.TEXT)
            return typeof item.text === 'string' && item.text.toLowerCase().includes(needle);
        if (item.type === ItemType.IMAGE) {
            const dims = item.width && item.height ? `${item.width}x${item.height} ${item.width}×${item.height}` : '';
            const meta = `imagem png ${dims}`.toLowerCase();
            return meta.includes(needle);
        }
        return false;
    });
}

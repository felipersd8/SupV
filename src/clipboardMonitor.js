// clipboardMonitor.js — observa a área de transferência via Meta.Selection (sem polling).
import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Signals from 'resource:///org/gnome/shell/misc/signals.js';

const TEXT_MIMETYPES = ['text/plain;charset=utf-8', 'text/plain', 'UTF8_STRING', 'STRING', 'TEXT'];
const IMAGE_MIMETYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/bmp', 'image/tiff'];
const PASSWORD_HINT_MIMETYPES = ['x-kde-passwordmanagerhint', 'application/x-password-manager'];
const SKIP_NEXT_TIMEOUT_MS = 300;

export class ClipboardMonitor extends Signals.EventEmitter {
    constructor() {
        super();
        this._selection = global.display.get_selection();
        this._clipboard = St.Clipboard.get_default();
        this._ownerChangedId = 0;
        this._paused = false;
        this._skipNext = false;
        this._skipTimeoutId = 0;
    }

    get paused() {
        return this._paused;
    }

    set paused(value) {
        this._paused = !!value;
    }

    /**
     * Ignora o próximo evento owner-changed (usado quando o próprio Sup V
     * escreve no clipboard ao colar, evitando reler/re-hashear imagens grandes).
     */
    skipNextOwnerChange() {
        this._skipNext = true;
        this._clearSkipTimeout();
        this._skipTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SKIP_NEXT_TIMEOUT_MS, () => {
            this._skipTimeoutId = 0;
            this._skipNext = false;
            return GLib.SOURCE_REMOVE;
        });
    }

    enable() {
        if (this._ownerChangedId)
            return;
        this._ownerChangedId = this._selection.connect('owner-changed', (_sel, type, _source) => {
            if (type === Meta.SelectionType.SELECTION_CLIPBOARD)
                this._onClipboardChanged();
        });
    }

    disable() {
        this._clearSkipTimeout();
        this._skipNext = false;
        if (this._ownerChangedId) {
            this._selection.disconnect(this._ownerChangedId);
            this._ownerChangedId = 0;
        }
    }

    /** Lê o clipboard atual (útil no enable, para capturar o que já está lá). */
    readNow() {
        this._onClipboardChanged();
    }

    _clearSkipTimeout() {
        if (this._skipTimeoutId) {
            GLib.source_remove(this._skipTimeoutId);
            this._skipTimeoutId = 0;
        }
    }

    _convertToPng(bytes) {
        const loader = new GdkPixbuf.PixbufLoader();
        loader.write_bytes(bytes);
        loader.close();
        const pixbuf = loader.get_pixbuf();
        if (!pixbuf)
            return null;
        const [ok, pngBuffer] = pixbuf.save_to_bufferv('png', [], []);
        if (!ok || !pngBuffer || pngBuffer.length === 0)
            return null;
        return new GLib.Bytes(pngBuffer);
    }

    _onClipboardChanged() {
        if (this._skipNext) {
            this._skipNext = false;
            this._clearSkipTimeout();
            return;
        }
        if (this._paused)
            return;

        let mimetypes;
        try {
            mimetypes = this._clipboard.get_mimetypes(St.ClipboardType.CLIPBOARD) ?? [];
        } catch (e) {
            console.warn(`[supv] get_mimetypes falhou: ${e.message}`);
            return;
        }
        if (mimetypes.length === 0)
            return; // clipboard vazio / dono sumiu
        if (mimetypes.some(m => PASSWORD_HINT_MIMETYPES.includes(m.toLowerCase())))
            return; // gerenciador de senhas

        const hasText = mimetypes.some(m => TEXT_MIMETYPES.includes(m));
        const imageMime = IMAGE_MIMETYPES.find(m => mimetypes.includes(m)) ?? null;

        if (hasText) {
            this._clipboard.get_text(St.ClipboardType.CLIPBOARD, (_cb, text) => {
                if (this._paused || text === null || text === undefined || text.length === 0)
                    return;
                this.emit('text', text);
            });
        } else if (imageMime) {
            this._clipboard.get_content(St.ClipboardType.CLIPBOARD, imageMime, (_cb, bytes) => {
                if (this._paused || !bytes || bytes.get_size() === 0)
                    return;
                if (imageMime === 'image/png') {
                    this.emit('image', bytes);
                    return;
                }
                try {
                    const pngBytes = this._convertToPng(bytes);
                    if (pngBytes)
                        this.emit('image', pngBytes);
                } catch (e) {
                    console.warn(`[supv] falha ao converter imagem ${imageMime} para PNG: ${e.message}`);
                }
            });
        }
    }
}

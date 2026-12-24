// applet.js — ponto de entrada do applet Sup V para o Cinnamon.
const Applet = imports.ui.applet;
const Main = imports.ui.main;
const GLib = imports.gi.GLib;

const { History } = require('./history');
const { ClipboardMonitor } = require('./clipboardMonitor');
const { Paster } = require('./paster');
const { ClipboardPanel } = require('./panel');

class SupVApplet extends Applet.IconApplet {
    constructor(metadata, orientation, panel_height, instanceId) {
        super(orientation, panel_height, instanceId);

        this.metadata = metadata;
        this.instanceId = instanceId;
        this._pasteTimeoutId = 0;
        this._userPaused = false;

        this.set_applet_icon_symbolic_name('edit-paste-symbolic');
        this._updateTooltip();

        const cacheDir = GLib.build_filenamev([GLib.get_user_cache_dir(), 'supv']);
        this._history = new History({
            cacheDir,
            maxItems: 50,
            persist: true,
        });
        this._history.load();

        this._paster = new Paster();
        this._monitor = new ClipboardMonitor();

        this._monitor.connect('text-copied', (_mon, text) => {
            if (!this._userPaused)
                this._history.addText(text);
        });
        this._monitor.connect('image-copied', (_mon, data) => {
            if (!this._userPaused)
                this._history.addImage(data);
        });
        this._monitor.enable();

        this._panel = new ClipboardPanel({
            history: this._history,
            isPaused: () => this._userPaused,
            onTogglePause: () => this.togglePause(),
            onSelect: (item, autoPaste) => {
                this._history.touch(item.id);
                this._monitor.setClipboard(item, this._history);
                if (autoPaste) {
                    this._cancelPasteTimeout();
                    this._pasteTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 80, () => {
                        this._pasteTimeoutId = 0;
                        this._paster?.paste(true);
                        return GLib.SOURCE_REMOVE;
                    });
                }
            },
        });

        // Registrar atalho global Super+V no Cinnamon
        this._hotkeyId = 'supv-toggle-' + instanceId;
        Main.keybindingManager.addHotKey(this._hotkeyId, '<Super>v', () => {
            this.toggle();
        });
    }

    _updateTooltip() {
        const suffix = this._userPaused ? ' [PAUSADO]' : '';
        this.set_applet_tooltip(_(`Sup V — Histórico da Área de Transferência (Super+V)${suffix}`));
    }

    _cancelPasteTimeout() {
        if (this._pasteTimeoutId) {
            GLib.source_remove(this._pasteTimeoutId);
            this._pasteTimeoutId = 0;
        }
    }

    togglePause() {
        this._userPaused = !this._userPaused;
        this._updateTooltip();
        this._panel.updatePausedState();
    }

    on_applet_clicked() {
        this.toggle();
    }

    toggle() {
        if (this._panel.isOpen) {
            this._panel.close();
        } else {
            this._panel.open();
        }
    }

    on_applet_removed_from_panel() {
        this._cancelPasteTimeout();
        Main.keybindingManager.removeHotKey(this._hotkeyId);
        this._monitor.disable();
        this._history.destroy();
        this._panel.destroy();
        this._paster.destroy();
    }
}

function main(metadata, orientation, panel_height, instanceId) {
    return new SupVApplet(metadata, orientation, panel_height, instanceId);
}

// Loader hook para rodar módulos GJS (gi://GLib, gi://Gio, resource://.../signals.js) no Node.js.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function createGiMocks() {
    class Bytes {
        constructor(data) {
            this._buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        }

        get_size() {
            return this._buf.length;
        }

        toArray() {
            return new Uint8Array(this._buf);
        }
    }

    const FileError = {NOENT: 4};
    const IOErrorEnum = {NOT_FOUND: 1, CANCELLED: 19};

    function makeGError(domain, code, message) {
        const err = new Error(message);
        err.matches = (d, c) => d === domain && c === code;
        return err;
    }

    const timers = new Map();
    let nextTimerId = 1;

    const GLib = {
        Bytes,
        FileError,
        FileTest: {IS_REGULAR: 1},
        ChecksumType: {SHA256: 2},
        PRIORITY_DEFAULT: 0,
        PRIORITY_DEFAULT_IDLE: 200,
        SOURCE_REMOVE: false,
        build_filenamev(parts) {
            return path.join(...parts);
        },
        mkdir_with_parents(dir, mode) {
            fs.mkdirSync(dir, {recursive: true, mode});
            return 0;
        },
        file_test(filePath, _test) {
            try {
                return fs.statSync(filePath).isFile();
            } catch {
                return false;
            }
        },
        file_get_contents(filePath) {
            try {
                return [true, new Uint8Array(fs.readFileSync(filePath))];
            } catch (e) {
                if (e.code === 'ENOENT')
                    throw makeGError(FileError, FileError.NOENT, e.message);
                throw e;
            }
        },
        file_set_contents(filePath, content) {
            fs.writeFileSync(filePath, content);
            return true;
        },
        compute_checksum_for_string(_type, str, _len) {
            return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
        },
        compute_checksum_for_bytes(_type, bytes) {
            return crypto.createHash('sha256').update(bytes._buf).digest('hex');
        },
        timeout_add(_prio, _ms, cb) {
            const id = nextTimerId++;
            timers.set(id, cb);
            return id;
        },
        source_remove(id) {
            return timers.delete(id);
        },
        _timers: timers,
    };

    class Cancellable {
        constructor() {
            this._cancelled = false;
        }

        cancel() {
            this._cancelled = true;
        }

        is_cancelled() {
            return this._cancelled;
        }
    }

    const FileCreateFlags = {
        NONE: 0,
        PRIVATE: 1,
        REPLACE_DESTINATION: 2,
    };

    function makeFile(filePath) {
        return {
            get_path: () => filePath,
            get_child: name => makeFile(path.join(filePath, name)),
            delete(_cancellable) {
                try {
                    fs.unlinkSync(filePath);
                    return true;
                } catch (e) {
                    if (e.code === 'ENOENT')
                        throw makeGError(IOErrorEnum, IOErrorEnum.NOT_FOUND, e.message);
                    throw e;
                }
            },
            enumerate_children(_attrs, _flags, _cancellable) {
                let entries;
                try {
                    entries = fs.readdirSync(filePath);
                } catch (e) {
                    if (e.code === 'ENOENT')
                        throw makeGError(IOErrorEnum, IOErrorEnum.NOT_FOUND, e.message);
                    throw e;
                }
                let idx = 0;
                return {
                    next_file() {
                        if (idx >= entries.length)
                            return null;
                        const name = entries[idx++];
                        return {get_name: () => name};
                    },
                    close() {},
                };
            },
            replace_contents(bytes, _etag, _backup, flags, cancellable) {
                if (cancellable?.is_cancelled())
                    throw makeGError(IOErrorEnum, IOErrorEnum.CANCELLED, 'Cancelled');
                const mode = (flags & FileCreateFlags.PRIVATE) ? 0o600 : 0o644;
                fs.writeFileSync(filePath, Buffer.from(bytes), {mode});
                fs.chmodSync(filePath, mode);
                return [true, ''];
            },
            replace_contents_bytes_async(bytes, _etag, _backup, flags, cancellable, cb) {
                const mode = (flags & FileCreateFlags.PRIVATE) ? 0o600 : 0o644;
                let err = null;
                if (cancellable?.is_cancelled()) {
                    err = makeGError(IOErrorEnum, IOErrorEnum.CANCELLED, 'Cancelled');
                } else {
                    try {
                        fs.writeFileSync(filePath, Buffer.from(bytes._buf), {mode});
                        fs.chmodSync(filePath, mode);
                    } catch (e) {
                        err = e;
                    }
                }
                if (cb)
                    cb(this, {err});
            },
            replace_contents_finish(res) {
                if (res?.err)
                    throw res.err;
                return [true, ''];
            },
        };
    }

    const Gio = {
        Cancellable,
        FileCreateFlags,
        FileQueryInfoFlags: {NONE: 0},
        IOErrorEnum,
        File: {
            new_for_path: makeFile,
        },
    };

    class EventEmitter {
        connect(name, fn) {
            if (!this._listeners) {
                this._listeners = new Map();
                this._nextSig = 1;
            }
            const id = this._nextSig++;
            if (!this._listeners.has(name))
                this._listeners.set(name, new Map());
            this._listeners.get(name).set(id, fn);
            return id;
        }

        disconnect(id) {
            if (!this._listeners)
                return;
            for (const map of this._listeners.values())
                map.delete(id);
        }

        emit(name, ...args) {
            const map = this._listeners?.get(name);
            if (!map)
                return;
            for (const fn of map.values())
                fn(this, ...args);
        }
    }

    const Signals = {
        EventEmitter,
        addSignalMethods(proto) {
            proto.connect = EventEmitter.prototype.connect;
            proto.disconnect = EventEmitter.prototype.disconnect;
            proto.emit = EventEmitter.prototype.emit;
        },
    };

    return {GLib, Gio, Signals};
}

// ESM module.register() hooks
export async function resolve(specifier, context, nextResolve) {
    if (specifier === 'gi://GLib' || specifier === 'gi://Gio' || specifier === 'resource:///org/gnome/shell/misc/signals.js') {
        return {
            shortCircuit: true,
            url: `supv-mock:${specifier}`,
        };
    }
    return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
    if (url === 'supv-mock:gi://GLib') {
        return {
            shortCircuit: true,
            format: 'module',
            source: 'export default globalThis.__supvGiMocks.GLib;',
        };
    }
    if (url === 'supv-mock:gi://Gio') {
        return {
            shortCircuit: true,
            format: 'module',
            source: 'export default globalThis.__supvGiMocks.Gio;',
        };
    }
    if (url === 'supv-mock:resource:///org/gnome/shell/misc/signals.js') {
        return {
            shortCircuit: true,
            format: 'module',
            source: 'export const EventEmitter = globalThis.__supvGiMocks.Signals.EventEmitter;',
        };
    }
    return nextLoad(url, context);
}

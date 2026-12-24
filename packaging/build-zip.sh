#!/usr/bin/env bash
# Gera dist/supv@felipersd8.github.io.shell-extension.zip com `gnome-extensions pack`
# (formato aceito por `gnome-extensions install` e pelo site extensions.gnome.org).
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"
mkdir -p "$DIST"
rm -f "$ROOT/src/schemas/gschemas.compiled"
OUT="$DIST/$UUID.shell-extension.zip"
if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions pack "$ROOT/src" --force --out-dir "$DIST" \
        --extra-source=clipboardMonitor.js \
        --extra-source=history.js \
        --extra-source=panel.js \
        --extra-source=paster.js \
        --extra-source=utils.js \
        --extra-source=icons \
        --schema="$ROOT/src/schemas/org.gnome.shell.extensions.supv.gschema.xml"
else
    # Sem gnome-shell instalado (ex.: CI): monta em diretório temporário e compila o schema.
    echo "aviso: gnome-extensions não encontrado — gerando o zip com 'zip'" >&2
    command -v glib-compile-schemas >/dev/null 2>&1 || {
        echo "erro: glib-compile-schemas é necessário para gerar o zip com schema compilado" >&2
        exit 1
    }
    STAGE="$ROOT/build/zip"
    rm -rf "$STAGE" "$OUT"
    mkdir -p "$STAGE/schemas"
    for f in metadata.json extension.js prefs.js stylesheet.css \
             clipboardMonitor.js history.js panel.js paster.js utils.js; do
        cp "$ROOT/src/$f" "$STAGE/"
    done
    cp -r "$ROOT/src/icons" "$STAGE/"
    cp "$ROOT/src/schemas/org.gnome.shell.extensions.supv.gschema.xml" "$STAGE/schemas/"
    glib-compile-schemas --strict "$STAGE/schemas/"
    (cd "$STAGE" && zip -q -r "$OUT" metadata.json extension.js prefs.js stylesheet.css \
        clipboardMonitor.js history.js panel.js paster.js utils.js icons \
        schemas/org.gnome.shell.extensions.supv.gschema.xml schemas/gschemas.compiled)
    rm -rf "$STAGE"
fi
if ! unzip -l "$OUT" | grep -q 'schemas/gschemas.compiled'; then
    echo "erro: schemas/gschemas.compiled ausente no zip gerado" >&2
    exit 1
fi
echo "gerado: $DIST/$UUID.shell-extension.zip"
unzip -l "$DIST/$UUID.shell-extension.zip" | awk 'NR>3 && $4 {print "  " $4}'

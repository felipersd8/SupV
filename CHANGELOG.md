# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [Não lançado]

### Adicionado
- **Modo pausar captura**: botão no cabeçalho do painel, banner indicador, atalho `Ctrl+Shift+P`,
  clique do meio no ícone da barra superior e chave `paused` nas preferências.
- **Atalhos rápidos `Alt+1` até `Alt+9`** (com numeração discreta nos 9 primeiros cards) para
  colar instantaneamente; `Alt+Shift+1..9` apenas copia.
- **Suporte a mais formatos de imagem** no clipboard do GNOME Shell (`image/jpeg`, `image/webp`,
  `image/bmp` e `image/tiff`), convertidos automaticamente para PNG.
- **Filtro de imagens**: digitar `imagem`, `png` ou dimensões encontra capturas no filtro.
- **`Esc` inteligente**: limpa o filtro antes de fechar o painel quando há busca ativa.
- **Suíte de testes unitários** (`make unit-test` / `make check`) executada na CI, além de
  validação de scripts shell (`bash -n`) e `lintian` no `.deb`.
- **Paridade no Cinnamon**: atalhos `Ctrl+P`, `Ctrl+Shift+P`, `Alt+1..9`, `Home`/`End`,
  `Shift+Tab`, `Ctrl+Backspace`, `Ctrl+Shift+Delete`, `Esc` inteligente e modo pausar captura.

### Corrigido
- **Ordenação corrompida após recarregar histórico**: `raw.timestamp | 0` truncava timestamps
  de `Date.now()` para 32 bits com sinal (em GNOME e Cinnamon).
- **Vazamento de imagens no modo privado (`persist-history = false`)**: `History.destroy()`
  chamava `purgeDisk()` antes de limpar `this._items`, deixando imagens em `~/.cache/supv/img/`.
- **`.zip` gerado na CI sem `gschemas.compiled`**: o fallback de `packaging/build-zip.sh`
  agora compila o GSchema antes de empacotar e valida a presença do arquivo compilado.
- **Desempenho e privacidade**: eliminado o cálculo duplicado de SHA-256 ao gravar imagens,
  ignorado eco do próprio `St.Clipboard.set_*` ao colar (usando `History.touch()`), gravação
  privada (`PRIVATE`) no `flush()`, desconexão de sinais em `prefs.js`, e permissões `0700`/
  filtro de gerenciadores de senha no helper do Cinnamon.
- Descrição do `debian/control` atualizada para refletir a ativação automática no login.

## 1.0.1 — 2026-08-27

### Adicionado
- **Ativação automática**: o `.deb` (`/etc/xdg/autostart`) e o `install.sh`
  (`~/.config/autostart`) instalam uma entrada de autostart que, no primeiro login após a
  instalação, executa `gnome-extensions enable` — o GNOME Shell (Wayland) só enxerga
  extensões novas depois de um login, e antes era preciso ativar à mão. Roda uma vez só
  (marcador em `~/.config/supv/auto-enabled`); desativar manualmente é respeitado.

### Corrigido
- `build-tarball.sh` falhava na CI (SIGPIPE de `head` com `pipefail`).

## 1.0.0 — 2026-08-27

Primeira versão pública. (O projeto nasceu como "WinV" e foi renomeado para **Sup V**
antes do lançamento; o UUID é `supv@felipersd8.github.io`.)

### Adicionado
- Painel estilo Win+V em `Super+V`: abre perto do mouse, primeiro item selecionado, segue o
  tema claro/escuro do shell.
- Itens de texto (prévia de até 4 linhas + tamanho) e imagens (miniatura até 300×120,
  dimensões e tamanho).
- `Enter`/clique cola no app com foco (`Ctrl+V`, ou `Ctrl+Shift+V` em terminais);
  `Shift+Enter`/botão do meio só copia. Foco permanece no campo original.
- Fixar (`Ctrl+P`), excluir (`Delete`), "Limpar tudo" preservando fixados
  (`Ctrl+Shift+Delete`), filtro por digitação, navegação por teclado.
- Dedupe por hash (item repetido sobe), limite de itens configurável, limites de 1 MB por
  texto e 10 MB por imagem, ignora gerenciadores de senha e seleção PRIMARY.
- Persistência opcional em `~/.cache/supv` (debounced, escrita atômica).
- Preferências libadwaita com logo, atalho configurável e limpeza do histórico.
- Remove `<Super>v` de `toggle-message-tray` na ativação e restaura ao desativar
  (notificações continuam em `Super+M`).
- Empacotamento: `.deb` (dpkg-deb), zip (`gnome-extensions pack`), tarball,
  `install.sh`/`uninstall.sh`, CI que publica releases a partir de tags.
- Ferramentas de desenvolvimento: sessão headless do GNOME Shell, `eval`, screenshot,
  teclado virtual e smoke test automatizado.

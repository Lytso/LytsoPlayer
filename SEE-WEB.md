# SEE-WEB: LytsoPlay - Guia de Arquitetura, Layout & Estilo

Este guia documenta o padrão de layout, componentes e estilo visual do **LytsoPlay** para replicação consistente em outros projetos Lytso.

---

## 1. Identidade Visual & Design System

- **Tema:** Dark AMOLED & Minimalista Moderno.
- **Paleta de Cores:**
  - Fundo principal: `bg-black` (#000000)
  - Superfícies translúcidas: `bg-black/80` com `backdrop-blur-md`
  - Bordas: `border-white/10` a `border-white/20` (estados de hover/foco: `border-white/40`)
  - Acentos de alerta/fechamento: `text-red-400`, `bg-red-500/10`, `border-red-500/30`
  - Tipografia: Sans-serif moderna + Mono para metadados, tempos e links.
- **Arredondamento:** `rounded-xl` para containers e painéis flutuantes, `rounded-lg` para inputs e botões secundários, `rounded-full` para ícones de ação circular.

---

## 2. Layout, Posicionamento & Hierarquia de Janelas

- **Hierarquia de Camadas (Z-Index Unificado):**
  - Player Base & Vídeo: `z-0`
  - Overlays & Gradientes: `z-10`
  - Legendas: `z-20`
  - Barra de Controles: `z-30`
  - Header Global: `z-40`
  - Janelas Modais Flutuantes (`About`, `Playlist`, `Settings`): `z-50`
  - Indicadores Gestuais & HUD: `z-60`
  - Alertas do Sistema (Toasts): `z-[100]`

- **Arquitetura de Janelas Únicas (Exclusividade Mútua):**
  - Estado centralizado no `App.tsx` via `activePanel: 'none' | 'about' | 'playlist' | 'settings'`.
  - Abrir qualquer uma fecha instantaneamente todas as outras sem sobreposição ou conflito.
  - Fechamento imediato ao clicar fora ou pressionar `Escape`.

- **Engenharia de Orientação (Vertical vs Horizontal / Landscape):**
  - Corredor de alinhamento milimétrico compartilhado: alinhamento estrito em faixa horizontal contínua.
  - Touch targets com padrão fixo áureo de 44px (`w-11 h-11`, ícones `size={20}`) rigorosamente idênticos em modo vertical e horizontal, eliminando disparidades de escala ou saltos de breakpoint entre orientações.
  - Painéis modais ancorados (`right-4 sm:right-6`) com `max-h-[min(480px,calc(100%-5.5rem))]` e `overscroll-contain` para rolagem fluida em qualquer orientação.

---

## 3. Componentes Principais

### `VideoPlayer.tsx`
- Suporte nativo para streams HLS (`.m3u8`, `.m3u`) e arquivos locais / URLs diretas.
- **Avançar e Retroceder Instantâneo (Seek Gestual Responsivo):**
  - **Duplo Toque Gestual Inteligente (Double Tap Seek a 280ms):**
    - Lado Esquerdo: Retrocede 10s acumulativo com feedback visual instantâneo (`-10s`, `-20s`...).
    - Lado Direito: Avança 10s acumulativo com feedback visual instantâneo (`+10s`, `+20s`...).
    - Filtro de jitter: Não confunde micro-movimento táctil com gestos de volume/brilho, garantindo responsividade 100% imediata.
  - **Atalhos de Teclado:** Seta Esquerda / `J` (-10s / -5s), Seta Direita / `L` (+10s / +5s).
- **Faixa de Controles Limpa & Minimalista:** Barra inferior com Play/Pause centralizado, Volume expansível, Tempo e atalhos de Configuração e Fullscreen em 44px uniformes.
- **Controle Gestual de Brilho e Volume:** Gestos verticais fluidos no viewport com alcance de brilho de 0% (escuridão total AMOLED) a 100% no lado esquerdo, e volume de 0% a 100% no lado direito com HUD instantâneo no topo.

### `Playlist.tsx`
- Reordenação dinâmica com drag & drop acessível (`motion/react`).
- Fechamento suave por inatividade ao afastar o cursor.
- Botão "Segure para Excluir" (`HoldToDeleteButton`) com indicador radial animado contra exclusões acidentais.

---

## 4. Padrões de Código & Qualidade

- **UDF (Unidirectional Data Flow):** Estado centralizado e imutável no `App.tsx`.
- **Prevenção de Render Looping:** Throttling inteligente no `timeupdate` (10 FPS) e aceleração de hardware via GPU (`translateZ(0)`, `will-change-[filter,transform]`).
- **Créditos:** Redes sociais e identidade no menu About do cabeçalho.

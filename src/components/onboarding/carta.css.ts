/* ═══════════════════════════════════════════════════════════════════
   Onboarding — sistema visivo "Carta"
   Le reazioni hanno i colori dei gusci della Sfera:
   amato = bordeaux (anello Pilastri), non visto = petrolio, non fa per me = inchiostro.
   Niente bordi da 1px: la gerarchia la fanno dimensioni e riempimenti.
   ═══════════════════════════════════════════════════════════════════ */

const BASE = `
.ob-root.obc {
  /* Token locali, dai globali dell'app dove esistono (globals.css) */
  --ob-paper:    var(--paper, #F8F6F1);
  --ob-paper-2:  var(--paper-2, #FFFDF9);
  --ob-chip:     #EDE8DF;
  --ob-ink:      var(--ink, #1E1514);
  --ob-ink-2:    #4A423E;
  --ob-muted:    var(--ink-2, #6B6460);
  --ob-line:     var(--line, #E2DACD);
  --ob-love:     var(--bordeaux, #7A2230);
  --ob-unseen:   #2F7A89; /* petrolio per il testo: contrasto ≥ 4.5:1 sulla carta */
  --ob-unseen-bg:#E3EEF0;
  --ob-gold:     #B08A2E; /* solo per i corsivi dei titoli */
  --ob-press:    var(--dur-press, 120ms);
  --ob-ease:     var(--ease-out, cubic-bezier(.22,1,.36,1));
  --ob-safe-b:   env(safe-area-inset-bottom, 0px);
  --ob-safe-t:   env(safe-area-inset-top, 0px);
  background: var(--ob-paper);
  color: var(--ob-ink);
}
.ob-root.obc {
  position: relative; min-height: 100dvh; width: 100%; max-width: 100vw;
  /* clip e non hidden: hidden ne farebbe un contenitore di scroll e la barra in basso non resterebbe agganciata */
  overflow-x: clip;
  font-family: var(--ob-serif);
  --ob-serif: var(--font-cormorant), Georgia, serif;
  --ob-mono:  var(--font-fragment-mono), monospace;
}
.ob-root.obc *, .ob-root.obc *::before, .ob-root.obc *::after { box-sizing: border-box; }

/* Pressione: risposta immediata al tocco, mai un'attesa */
.obc-press {
  transition: transform var(--ob-press) var(--ob-ease), background-color .16s ease, color .16s ease, box-shadow .16s ease, opacity .16s ease;
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
}
.obc-press:active { transform: scale(.97); }

/* Tasto principale: pill nera piena, larghezza piena */
.obc-cta {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  width: 100%; height: 56px; padding: 0 24px;
  border: 0; border-radius: 999px;
  background: var(--ob-ink); color: var(--ob-paper);
  font-family: var(--ob-mono); font-size: 14px; letter-spacing: 0;
  cursor: pointer;
}
.obc-cta:disabled { opacity: .35; cursor: default; }
.obc-cta:disabled:active { transform: none; }

/* Tasto testuale (Salta, Modifica, Annulla): bersaglio ≥ 44px */
.obc-text-btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-height: 44px; padding: 0 14px;
  border: 0; background: transparent; color: var(--ob-ink-2);
  font-family: var(--ob-mono); font-size: 13px;
  text-decoration: underline; text-underline-offset: 3px;
  cursor: pointer;
}

/* Barra in basso fissa sopra l'home indicator (Safari e PWA) */
.obc-foot {
  position: sticky; bottom: 0; z-index: 5;
  padding: 12px 20px calc(var(--ob-safe-b) + 16px);
  background: linear-gradient(to top, var(--ob-paper) 70%, transparent);
}

.obc-title {
  font-family: var(--ob-serif); font-weight: 500;
  letter-spacing: -0.01em; line-height: 1.05; margin: 0;
}
.obc-title em { font-style: italic; color: var(--ob-gold); font-weight: 400; }
.obc-meta { font-family: var(--ob-mono); font-size: 12px; color: var(--ob-muted); letter-spacing: 0; }

@media (prefers-reduced-motion: reduce) {
  .obc-press:active { transform: none; }
}
`;

const HEADER = `
.obc-head {
  position: sticky; top: 0; z-index: 20;
  padding-top: var(--ob-safe-t);
  background: var(--ob-paper);
}
.obc-head-row {
  display: grid; grid-template-columns: 44px 1fr 44px; align-items: center;
  height: 52px; padding: 0 8px;
}
@media (min-width: 900px) { .obc-head-row { height: 64px; padding: 0 24px; } }
.obc-head-btn {
  width: 44px; height: 44px; display: grid; place-items: center;
  border: 0; border-radius: 999px; background: transparent; color: var(--ob-ink);
  cursor: pointer;
}
.obc-head-label { text-align: center; font-family: var(--ob-mono); font-size: 12px; color: var(--ob-muted); }
.obc-segs {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px;
  padding: 0 20px 10px;
  max-width: 560px; margin: 0 auto;
}
.obc-seg { height: 3px; border-radius: 2px; background: var(--ob-line); overflow: hidden; }
.obc-seg-fill {
  display: block; height: 100%; background: var(--ob-ink);
  transform-origin: left center; transition: transform .24s var(--ob-ease);
}
`;

const WELCOME = `
.obc-screen {
  position: relative; z-index: 1;
  min-height: 100dvh;
  display: flex; flex-direction: column;
}
.obc-welcome-body {
  flex: 1; animation: obc-enter .24s var(--ob-ease) both;
  width: 100%; max-width: 480px; margin: 0 auto;
  padding: calc(var(--ob-safe-t) + 40px) 24px 24px;
}
.obc-head + .obc-welcome-body { padding-top: 12px; }
.obc-w-title { font-size: clamp(44px, 13vw, 54px); margin: 28px 0 12px; }
.obc-w-sub { font-family: var(--ob-serif); font-size: 21px; line-height: 1.35; color: var(--ob-ink-2); margin: 0 0 32px; }
.obc-legend, .obc-kept { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.obc-legend-row { display: grid; grid-template-columns: 48px 1fr; gap: 14px; align-items: center; }
.obc-rxn-dot {
  width: 48px; height: 48px; border-radius: 999px;
  display: grid; place-items: center;
}
.obc-rxn-dot.is-loved { background: var(--ob-love); color: var(--ob-paper); }
.obc-rxn-dot.is-unseen { background: var(--ob-unseen-bg); color: var(--ob-unseen); }
.obc-rxn-dot.is-disliked { background: var(--ob-chip); color: var(--ob-ink); }
.obc-legend-name { display: block; font-family: var(--ob-serif); font-size: 21px; line-height: 1.15; }
.obc-legend-note { display: block; font-family: var(--ob-mono); font-size: 12px; color: var(--ob-muted); margin-top: 2px; }
.obc-kept { margin-top: 28px; padding-top: 20px; gap: 12px; }
.obc-kept-row { display: grid; grid-template-columns: 28px 1fr; gap: 10px; align-items: start; }
.obc-kept-check {
  width: 24px; height: 24px; border-radius: 999px; display: grid; place-items: center;
  background: var(--ob-ink); color: var(--ob-paper); font-size: 12px;
}
.obc-kept-name { display: block; font-family: var(--ob-serif); font-size: 19px; }
.obc-kept-note { display: block; font-family: var(--ob-mono); font-size: 12px; color: var(--ob-muted); margin-top: 2px; }
.obc-kept .obc-text-btn { margin-left: 24px; }
.obc-foot-note { text-align: center; margin: 0 0 12px; }
.obc-welcome .obc-foot { max-width: 480px; width: 100%; margin: 0 auto; }
`;

const FILMS = `
@keyframes obc-enter { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes obc-fade { from { opacity: 0; } to { opacity: 1; } }
@keyframes obc-sheet-in { from { transform: translateY(100%); } to { transform: none; } }

/* Mobile: tutto in una schermata, la griglia prende lo spazio che resta */
.obc-films { height: 100dvh; min-height: 0; }
.obc-films-body {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column;
  width: 100%; max-width: 1100px; margin: 0 auto;
  padding: 4px 20px 0;
  animation: obc-enter .24s var(--ob-ease) both;
}
.obc-films-titlebar { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin: 4px 0 14px; }
.obc-films-title { font-size: 32px; }
.obc-films-title em { color: var(--ob-love); }

.obc-grid {
  flex: 1; min-height: 0;
  display: grid; gap: 12px;
  grid-template-columns: repeat(6, 1fr);
  grid-template-rows: minmax(0, 3fr) minmax(0, 2fr);
}
.obc-film {
  grid-column: span 2;
  display: flex; flex-direction: column; min-height: 0; min-width: 0;
  padding: 0; border: 0; background: none; color: var(--ob-ink); text-align: left;
  cursor: pointer;
  -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
}
.obc-film.is-wide { grid-column: span 3; }
.obc-film-poster {
  position: relative; flex: 1; min-height: 0;
  border-radius: 12px; background-color: var(--ob-chip);
  transition: box-shadow .16s ease, filter .16s ease, opacity .16s ease;
}
.obc-film.is-wide .obc-film-poster { border-radius: 14px; }
.obc-film-fallback {
  position: absolute; inset: auto 10px 10px; color: #fff;
  font-family: var(--ob-serif); font-size: 16px; line-height: 1.1;
}
.obc-film-title {
  margin-top: 6px; font-family: var(--ob-serif); font-size: 15px; line-height: 1.2;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  transition: color .16s ease;
}
.obc-film.is-wide .obc-film-title { font-size: 16px; }
.obc-film.is-loved .obc-film-poster { box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5.5px var(--ob-love); }
.obc-film-badge {
  position: absolute; top: 8px; right: 8px;
  width: 30px; height: 30px; border-radius: 999px;
  display: grid; place-items: center;
  background: var(--ob-love); color: var(--ob-paper);
}
.obc-film.is-disliked .obc-film-poster { filter: grayscale(1); opacity: .4; }
.obc-film.is-disliked .obc-film-title { text-decoration: line-through; color: var(--ob-muted); }
.obc-film:focus-visible { outline: none; }
.obc-film:focus-visible .obc-film-poster { box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5px var(--ob-ink); }

.obc-films-foot { position: static; background: none; padding-top: 14px; }
.obc-brushbar { display: flex; align-items: center; gap: 10px; max-width: 520px; margin: 0 auto; }
.obc-brush {
  flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 4px;
  padding: 4px; border-radius: 999px; background: var(--ob-chip);
}
.obc-brush-opt {
  height: 44px; border: 0; border-radius: 999px; background: transparent;
  display: flex; align-items: center; justify-content: center; gap: 6px;
  font-family: var(--ob-mono); font-size: 14px; color: var(--ob-ink-2); cursor: pointer;
  white-space: nowrap;
}
@media (max-width: 390px) { .obc-brush-opt { font-size: 13px; gap: 4px; } }
.obc-brush-opt.is-loved.is-on { background: var(--ob-love); color: var(--ob-paper); }
.obc-brush-opt.is-disliked.is-on { background: var(--ob-ink); color: var(--ob-paper); }
.obc-next {
  flex: none; width: 52px; height: 52px; border: 0; border-radius: 999px;
  display: grid; place-items: center; background: var(--ob-ink); color: var(--ob-paper); cursor: pointer;
}
.obc-films-summary { text-align: center; margin: 10px 0 0; }

/* Anteprima a pressione lunga */
.obc-sheet-backdrop {
  position: fixed; inset: 0; z-index: 50;
  background: rgba(30, 21, 20, .32);
  animation: obc-fade .16s ease both;
  cursor: pointer; /* iOS Safari manda il click su un div solo se è "cliccabile" */
}
.obc-sheet { cursor: default; }
.obc-sheet {
  position: absolute; left: 0; right: 0; bottom: 0;
  max-width: 560px; margin: 0 auto;
  padding: 10px 20px calc(var(--ob-safe-b) + 24px);
  border-radius: 26px 26px 0 0; background: var(--ob-paper-2);
  box-shadow: 0 -12px 40px rgba(30, 21, 20, .12);
  transition: transform .24s var(--ob-ease);
  animation: obc-sheet-in .24s var(--ob-ease) both;
  touch-action: none;
}
.obc-sheet-handle { display: block; width: 40px; height: 5px; border-radius: 3px; background: var(--ob-line); margin: 0 auto 16px; }
.obc-sheet-body { display: grid; grid-template-columns: 120px 1fr; gap: 16px; align-items: start; }
.obc-sheet-poster { display: block; width: 120px; height: 180px; border-radius: 12px; background-color: var(--ob-chip); }
.obc-sheet-title { font-size: 26px; margin-bottom: 6px; }
.obc-sheet-mood { font-family: var(--ob-serif); font-size: 17px; color: var(--ob-ink-2); margin: 10px 0 0; }

/* Desktop: i 5 film su una riga */
@media (min-width: 900px) {
  .obc-films { height: auto; min-height: 100dvh; }
  .obc-films-body { flex: none; padding-top: 24px; }
  .obc-films-title { font-size: 44px; }
  .obc-grid { flex: none; grid-template-columns: repeat(5, 1fr); grid-template-rows: auto; gap: 20px; }
  .obc-film, .obc-film.is-wide { grid-column: span 1; }
  .obc-film-poster { flex: none; aspect-ratio: 2 / 3; }
  .obc-films-foot { padding-top: 32px; }
}

@media (prefers-reduced-motion: reduce) {
  .obc-films-body { animation-name: obc-fade; animation-duration: .15s; }
  .obc-sheet { animation: obc-fade .15s ease both; }
}
`;

const PILLARS = `
.obc-pillars { background: radial-gradient(circle at 50% 46%, #FBF8F2, #EAE3D7); }
.obc-pillars .obc-head { background: transparent; }
.obc-pillars-layout {
  flex: 1; width: 100%;
  display: flex; flex-direction: column; align-items: center;
  padding: 0 20px;
}
.obc-pillars-title { grid-area: title; font-size: 32px; text-align: center; margin: 0 0 6px; }
.obc-pillars-title em { color: var(--ob-love); }

/* Il cerchio: tutte le misure in % del lato (vertice 96x144, pilastri 64x96, raggi 145 e 190 su 390) */
.obc-ring-wrap { grid-area: ring; width: 100%; display: flex; justify-content: center; }
.obc-ring {
  position: relative; aspect-ratio: 1;
  width: min(100%, 390px, calc(100dvh - 400px)); min-width: 280px;
}
.obc-ring-outer { position: absolute; inset: 1.3%; border-radius: 50%; border: 1px dashed rgba(47, 122, 137, .5); }
.obc-ring-pillars { position: absolute; inset: 12.8%; border-radius: 50%; border: 1.5px solid rgba(122, 34, 48, .45); background: rgba(122, 34, 48, .04); }
.obc-slot {
  position: absolute; z-index: 2; width: 16.4%;
  transform: translate(-50%, -50%);
  display: flex; flex-direction: column; align-items: center;
  transition: opacity .16s ease;
}
.obc-slot.is-vertex { width: 24.6%; z-index: 3; transform: translate(-50%, -42%); }
.obc-slot-btn {
  position: relative; display: block; width: 100%; aspect-ratio: 2 / 3;
  padding: 0; border: 0; border-radius: 9px; background: none;
  cursor: grab; touch-action: none;
  -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
  transition: transform .16s var(--ob-ease), box-shadow .16s ease, opacity .16s ease;
}
.obc-slot-poster {
  position: absolute; inset: 0; border-radius: inherit;
  background-color: var(--ob-chip);
  box-shadow: 0 6px 16px rgba(30, 21, 20, .18);
}
.obc-slot.is-vertex .obc-slot-btn { border-radius: 12px; box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5px var(--ob-love); }
.obc-slot-rank {
  position: absolute; left: -6px; bottom: -6px;
  width: 20px; height: 20px; border-radius: 999px;
  display: grid; place-items: center;
  background: var(--ob-paper); color: var(--ob-ink);
  font-family: var(--ob-serif); font-size: 13px; line-height: 1;
  box-shadow: 0 1px 3px rgba(30, 21, 20, .2);
}
.obc-slot-title {
  margin-top: 9px; width: 140%; text-align: center;
  font-family: var(--ob-serif); font-size: 15px; line-height: 1.15;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.obc-slot.is-empty { aspect-ratio: 2 / 3; border: 1.5px dashed var(--ob-line); border-radius: 9px; }
.obc-slot-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5px var(--ob-ink); }

/* Durante il trascinamento: bersaglio evidenziato, gli altri in secondo piano */
.obc-pillars.is-dragging .obc-slot:not(.is-target):not(.is-source) { opacity: .6; }
.obc-slot.is-target .obc-slot-btn { transform: scale(.9); box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5.5px var(--ob-love); }
.obc-pillars.is-dragging .obc-slot.is-source .obc-slot-btn { opacity: .35; }
/* Due tocchi: l'elemento scelto si solleva, i pilastri diventano bersagli */
.obc-pillars:not(.is-dragging) .obc-slot.is-source .obc-slot-btn { transform: translateY(-6px) scale(1.04); box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 5px var(--ob-ink), 0 14px 28px rgba(30,21,20,.25); }
.obc-slot.is-drop .obc-slot-btn { box-shadow: 0 0 0 3px var(--ob-paper), 0 0 0 4.5px rgba(122, 34, 48, .45); }

.obc-ring-hint { grid-area: hint; text-align: center; margin: 10px 0 14px; }

/* Pannello in basso: riserve e conferma */
.obc-panel {
  grid-area: panel;
  width: calc(100% + 40px); margin-top: auto;
  padding: 16px 20px calc(var(--ob-safe-b) + 16px);
  border-radius: 26px 26px 0 0; background: var(--ob-paper-2);
  box-shadow: 0 -10px 30px rgba(30, 21, 20, .08);
}
.obc-reserves { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; min-height: 54px; }
.obc-reserves-head { flex: none; display: flex; flex-direction: column; gap: 2px; }
.obc-reserves-title { font-family: var(--ob-serif); font-size: 19px; }
.obc-reserves-list {
  flex: 1; min-width: 0;
  display: flex; gap: 8px; justify-content: flex-end;
  list-style: none; margin: 0; padding: 4px 2px;
  overflow-x: auto; scrollbar-width: none;
}
.obc-reserves-list::-webkit-scrollbar { display: none; }
.obc-reserve { flex: none; }
.obc-reserve-btn {
  display: flex; align-items: center; gap: 10px;
  padding: 0; border: 0; background: none; color: var(--ob-ink); text-align: left;
  cursor: grab; touch-action: pan-x;
  -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
}
.obc-reserve-poster {
  display: block; flex: none; width: 36px; height: 54px; border-radius: 6px;
  background-color: var(--ob-chip); box-shadow: 0 3px 8px rgba(30, 21, 20, .15);
  transition: transform .16s var(--ob-ease), box-shadow .16s ease;
}
.obc-reserve-text { display: none; }
.obc-reserve-name { font-family: var(--ob-serif); font-size: 17px; line-height: 1.15; }
.obc-pillars.is-dragging .obc-reserve.is-source .obc-reserve-poster {
  background: transparent !important; box-shadow: none; outline: 1.5px dashed var(--ob-muted); outline-offset: -1.5px;
}
.obc-pillars:not(.is-dragging) .obc-reserve.is-source .obc-reserve-poster {
  transform: translateY(-4px); box-shadow: 0 0 0 2px var(--ob-paper-2), 0 0 0 4px var(--ob-love);
}
.obc-kept-note-line { text-align: center; margin: 0 0 8px; }
.obc-inline-btn { min-height: 44px; padding: 0 4px; font-size: 12px; }
.obc-pillars.is-dragging .obc-pillars-cta { opacity: .35; }

/* La pill sta appena sopra il pannello, senza coprire le riserve */
.obc-panel { position: relative; }
.obc-drag-pill {
  position: absolute; z-index: 55; left: 50%; transform: translateX(-50%);
  bottom: calc(100% + 12px);
  max-width: calc(100% - 40px); width: max-content;
  padding: 10px 16px; border-radius: 999px;
  background: var(--ob-ink); color: var(--ob-paper);
  font-family: var(--ob-mono); font-size: 12px; line-height: 1.4; text-align: center;
  animation: obc-fade .16s ease both;
}
.obc-pill-cancel {
  border: 0; background: none; color: inherit; padding: 6px 2px;
  font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer;
}
.obc-ghost {
  position: fixed; z-index: 60; pointer-events: none;
  border-radius: 9px; background-color: var(--ob-chip);
  transform: rotate(-6deg);
  box-shadow: 0 24px 48px rgba(30, 21, 20, .35);
}

/* Desktop: il cerchio a sinistra, una colonna da 360px a destra */
@media (min-width: 900px) {
  .obc-pillars-layout {
    display: grid; align-items: start; flex: none; min-height: calc(100dvh - 64px); column-gap: 56px;
    grid-template-columns: minmax(0, 1fr) 360px;
    grid-template-rows: auto auto auto; align-content: center;
    grid-template-areas: "ring title" "ring panel" "hint panel";
    max-width: 1100px; margin: 0 auto; padding: 24px 32px 40px;
  }
  .obc-pillars-title { font-size: 44px; text-align: left; align-self: end; margin-bottom: 20px; }
  .obc-ring { width: min(100%, 540px, calc(100dvh - 200px)); }
  .obc-slot-title { font-size: 17px; }
  .obc-panel { width: auto; margin: 0; padding: 0; background: none; box-shadow: none; border-radius: 0; display: flex; flex-direction: column; }
  .obc-reserves { flex-direction: column; align-items: stretch; }
  .obc-reserves-list { flex-direction: column; justify-content: flex-start; overflow-x: visible; overflow-y: auto; max-height: 44vh; gap: 10px; }
  .obc-reserve-poster { width: 40px; height: 60px; }
  .obc-reserve-text { display: flex; flex-direction: column; gap: 2px; }
  .obc-drag-pill { position: fixed; bottom: 32px; }
}

@media (prefers-reduced-motion: reduce) {
  .obc-ghost { transform: none; }
  .obc-slot.is-target .obc-slot-btn,
  .obc-pillars:not(.is-dragging) .obc-slot.is-source .obc-slot-btn,
  .obc-pillars:not(.is-dragging) .obc-reserve.is-source .obc-reserve-poster { transform: none; }
}
`;

const EXTRAS = `
.obc-extras-body {
  flex: 1; width: 100%; max-width: 560px; margin: 0 auto;
  padding: 8px 20px 16px;
  animation: obc-enter .24s var(--ob-ease) both;
}
.obc-extras-title { font-size: clamp(34px, 9vw, 44px); margin: 4px 0 10px; }
.obc-extras-sub { font-family: var(--ob-serif); font-size: 19px; line-height: 1.35; color: var(--ob-ink-2); margin: 0 0 24px; }
.obc-extras-foot { max-width: 560px; width: 100%; margin: 0 auto; }

.obc-platforms { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.obc-platform {
  position: relative; height: 84px; padding: 10px 8px 8px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
  border: 0; border-radius: 14px; background: var(--ob-paper-2);
  cursor: pointer; color: var(--ob-ink);
}
.obc-platform.is-on { box-shadow: 0 0 0 2px var(--ob-ink); }
.obc-platform-logo { max-width: 78%; height: 26px; object-fit: contain; }
.obc-platform-name { font-family: var(--ob-mono); font-size: 11.5px; color: var(--ob-muted); }
.obc-platform-check {
  position: absolute; top: 6px; right: 6px;
  width: 20px; height: 20px; border-radius: 999px;
  display: grid; place-items: center; background: var(--ob-ink); color: var(--ob-paper);
}

.obc-form { display: grid; gap: 18px; }
.obc-field { display: grid; gap: 8px; }
.obc-field-label { font-family: var(--ob-mono); font-size: 12px; color: var(--ob-muted); }
.obc-input {
  width: 100%; min-width: 0; height: 52px; padding: 0 16px;
  border: 0; border-radius: 14px; background: var(--ob-paper-2); color: var(--ob-ink);
  font-family: var(--ob-mono); font-size: 16px; /* 16px: iOS non ingrandisce la pagina al focus */
  outline: none; -webkit-appearance: none; appearance: none;
}
.obc-input:focus-visible { box-shadow: 0 0 0 2px var(--ob-ink); }
.obc-select {
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%231E1514' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 16px center;
}
.obc-privacy { line-height: 1.5; margin: 4px 0 0; }
.obc-privacy a { color: var(--ob-ink-2); text-decoration: underline; text-underline-offset: 3px; }
.obc-foot-pair { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 12px; }

@media (min-width: 900px) {
  .obc-extras-body { padding-top: 40px; }
  .obc-platforms { grid-template-columns: repeat(4, 1fr); }
}
`;

const DONE = `
.obc-done-body {
  flex: 1; width: 100%; max-width: 560px; margin: 0 auto;
  padding: calc(var(--ob-safe-t) + 56px) 24px 16px;
  animation: obc-enter .24s var(--ob-ease) both;
}
.obc-done-title { font-size: clamp(40px, 11vw, 54px); margin: 24px 0 12px; }
.obc-done-thumbs { list-style: none; margin: 28px 0 0; padding: 0; display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
.obc-done-thumb { aspect-ratio: 2 / 3; border-radius: 7px; background-color: var(--ob-chip); box-shadow: 0 4px 10px rgba(30, 21, 20, .15); }
.obc-done-thumb.is-vertex { box-shadow: 0 0 0 2px var(--ob-paper), 0 0 0 4px var(--ob-love); }
a.obc-cta { text-decoration: none; }
`;

/* Riduzione del movimento: niente traslazioni, rotazioni o scale, solo dissolvenze da 150ms */
const REDUCED = `
@media (prefers-reduced-motion: reduce) {
  .obc-welcome-body, .obc-films-body, .obc-extras-body, .obc-done-body { animation: obc-fade .15s ease both; }
  .obc-seg-fill { transition-duration: .15s; }
  .obc-film-poster, .obc-slot-btn, .obc-reserve-poster { transition-duration: .15s; }
}
`;

export const CARTA_CSS = [BASE, HEADER, WELCOME, FILMS, PILLARS, EXTRAS, DONE, REDUCED].join("\n");

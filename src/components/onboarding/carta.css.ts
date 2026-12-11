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
.ob-root.obc::after { display: none; }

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
  flex: 1;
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

export const CARTA_CSS = [BASE, HEADER, WELCOME].join("\n");

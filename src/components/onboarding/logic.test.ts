import { describe, expect, it } from "vitest";
import type { OnboardingFilm } from "./types";
import {
  applyBrush, buildPayload, closeGroup, groupSummary, initialPillars,
  reconcilePillars, replacePillar, reservesOf, swapPillars, type Reactions,
} from "./logic";

const film = (id: number, group = 1): OnboardingFilm => ({
  id, title: `Film ${id}`, year: 2000, director: "Regista", poster_url: null,
  color_primary: "#000", color_accent: "#fff", mood: "", onboarding_group: group,
});
const films = Array.from({ length: 15 }, (_, i) => film(i + 1, Math.floor(i / 5) + 1));
const groups = [films.slice(0, 5), films.slice(5, 10), films.slice(10, 15)];

describe("pennello", () => {
  it("applica, toglie e cambia la reazione", () => {
    let r: Reactions = {};
    r = applyBrush(r, 1, "loved");
    expect(r[1]).toBe("loved");
    r = applyBrush(r, 1, "loved");
    expect(r[1]).toBeUndefined();
    r = applyBrush(r, 1, "disliked");
    r = applyBrush(r, 1, "loved");
    expect(r[1]).toBe("loved");
  });

  it("un film già chiuso come non visto prende il pennello al primo tocco", () => {
    const r = applyBrush({ 1: "unseen" }, 1, "disliked");
    expect(r[1]).toBe("disliked");
  });

  it("chiudere il gruppo segna i non toccati come unseen", () => {
    const r = closeGroup({ 1: "loved", 3: "disliked" }, groups[0]);
    expect(r).toEqual({ 1: "loved", 2: "unseen", 3: "disliked", 4: "unseen", 5: "unseen" });
    expect(groupSummary(r, groups[0])).toEqual({ loved: 1, disliked: 1, open: 3 });
  });
});

describe("payload", () => {
  it("è identico a quello di prima per le stesse scelte", () => {
    // Prima: ogni film riceveva una reazione esplicita, "Non l'ho visto" = unseen
    const before: Reactions = {};
    films.forEach((f, i) => { before[f.id] = i % 3 === 0 ? "loved" : i % 3 === 1 ? "disliked" : "unseen"; });

    // Ora: si toccano solo amati e no, il resto si chiude con "→"
    let now: Reactions = {};
    films.forEach((f, i) => {
      if (i % 3 === 0) now = applyBrush(now, f.id, "loved");
      if (i % 3 === 1) now = applyBrush(now, f.id, "disliked");
    });
    for (const g of groups) now = closeGroup(now, g);

    const at = new Date("2026-12-11T10:00:00Z");
    const common = { subscriptions: ["Netflix"], birthDate: "2000-02-22", country: "Italia", gender: "Uomo", now: at };
    const oldPayload = buildPayload({ ...common, reactions: before, pillars: films.filter(f => before[f.id] === "loved").slice(0, 6) });
    const newPayload = buildPayload({ ...common, reactions: now, pillars: initialPillars(films, now) });
    expect(newPayload).toEqual(oldPayload);
    expect(Object.keys(newPayload.reactions)).toHaveLength(15);
  });

  it("paese vuoto non viene inviato, l'ordine dei pilastri dà il rank", () => {
    const p = buildPayload({ pillars: [film(4), film(2)], reactions: {}, subscriptions: [], birthDate: "", country: "", gender: "Non specificato" });
    expect(p.country).toBeUndefined();
    expect(p.pillars).toEqual([{ filmId: 4, title: "Film 4", rank: 1 }, { filmId: 2, title: "Film 2", rank: 2 }]);
  });
});

describe("pilastri", () => {
  const loved: Reactions = {};
  [1, 2, 3, 6, 7, 8, 11, 12].forEach(id => { loved[id] = "loved"; });

  it("primi sei amati come pilastri, il resto riserve", () => {
    const pillars = initialPillars(films, loved);
    expect(pillars.map(p => p.id)).toEqual([1, 2, 3, 6, 7, 8]);
    expect(reservesOf(films, loved, pillars).map(f => f.id)).toEqual([11, 12]);
  });

  it("scambio e sostituzione", () => {
    const pillars = initialPillars(films, loved);
    expect(swapPillars(pillars, 0, 3).map(p => p.id)).toEqual([6, 2, 3, 1, 7, 8]);
    const replaced = replacePillar(pillars, 0, films[10]);
    expect(replaced.map(p => p.id)).toEqual([11, 2, 3, 6, 7, 8]);
    expect(reservesOf(films, loved, replaced).map(f => f.id)).toEqual([1, 12]);
    // una riserva che è già pilastro non duplica
    expect(replacePillar(pillars, 0, films[1])).toBe(pillars);
  });

  it("tornando ai film tiene l'ordine scelto per i film ancora amati", () => {
    const pillars = swapPillars(initialPillars(films, loved), 0, 5); // 8 al vertice
    const changed: Reactions = { ...loved, 2: "disliked", 13: "loved" };
    expect(reconcilePillars(pillars, films, changed).map(p => p.id)).toEqual([8, 3, 6, 7, 1, 11]);
  });
});

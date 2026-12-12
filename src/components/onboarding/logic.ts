/**
 * Logica pura dell'onboarding (nessun React): reazioni col "pennello", chiusura dei
 * gruppi, pilastri e riserve, payload del salvataggio. Testata in logic.test.ts.
 */
import { MAX_PILLARS, type OnboardingFilm, type Reaction } from "./types";

export type Reactions = Record<number, Reaction>;
/** Il pennello della fase film: la reazione che un tocco applica a una locandina */
export type Brush = "loved" | "disliked";

/** Reazione "attiva" di un film nella griglia: amato, no, oppure nessuna (non visto / non toccato) */
export function brushState(r: Reaction | undefined): Brush | null {
  return r === "loved" || r === "disliked" ? r : null;
}

/**
 * Tocco su una locandina con il pennello:
 * - senza reazione → prende quella del pennello
 * - già con la reazione del pennello → torna senza reazione
 * - con l'altra reazione → passa a quella del pennello
 */
export function applyBrush(reactions: Reactions, filmId: number, brush: Brush): Reactions {
  const next = { ...reactions };
  if (brushState(reactions[filmId]) === brush) delete next[filmId];
  else next[filmId] = brush;
  return next;
}

/** "→": i film del gruppo senza reazione valgono "non visto" (lo stesso valore di prima) */
export function closeGroup(reactions: Reactions, group: OnboardingFilm[]): Reactions {
  const next = { ...reactions };
  for (const f of group) {
    if (!brushState(next[f.id])) next[f.id] = "unseen";
  }
  return next;
}

export function groupSummary(reactions: Reactions, group: OnboardingFilm[]) {
  let loved = 0, disliked = 0;
  for (const f of group) {
    const s = brushState(reactions[f.id]);
    if (s === "loved") loved++;
    else if (s === "disliked") disliked++;
  }
  return { loved, disliked, open: group.length - loved - disliked };
}

/** Pilastri iniziali: i primi film amati nell'ordine in cui compaiono (come prima) */
export function initialPillars(films: OnboardingFilm[], reactions: Reactions): OnboardingFilm[] {
  return films.filter(f => reactions[f.id] === "loved").slice(0, MAX_PILLARS);
}

/** Riserve: film amati che non sono pilastri, nell'ordine dei film */
export function reservesOf(films: OnboardingFilm[], reactions: Reactions, pillars: OnboardingFilm[]) {
  const inPillars = new Set(pillars.map(p => p.id));
  return films.filter(f => reactions[f.id] === "loved" && !inPillars.has(f.id));
}

/**
 * Pilastri tornando dalla fase film: tiene l'ordine già scelto per i film ancora amati,
 * toglie quelli non più amati e completa con i nuovi amati.
 */
export function reconcilePillars(prev: OnboardingFilm[], films: OnboardingFilm[], reactions: Reactions) {
  const kept = prev.filter(p => reactions[p.id] === "loved");
  if (kept.length === 0) return initialPillars(films, reactions);
  const keptIds = new Set(kept.map(p => p.id));
  const extra = films.filter(f => reactions[f.id] === "loved" && !keptIds.has(f.id));
  return [...kept, ...extra].slice(0, MAX_PILLARS);
}

/** Pilastro i su pilastro j (il vertice compreso): si scambiano */
export function swapPillars(pillars: OnboardingFilm[], i: number, j: number) {
  if (i === j || !pillars[i] || !pillars[j]) return pillars;
  const next = [...pillars];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Riserva su pilastro: la sostituisce (il pilastro uscente torna tra le riserve) */
export function replacePillar(pillars: OnboardingFilm[], idx: number, film: OnboardingFilm) {
  if (!pillars[idx] || pillars.some(p => p.id === film.id)) return pillars;
  const next = [...pillars];
  next[idx] = film;
  return next;
}

export interface OnboardingPayload {
  pillars: { filmId: number; title: string; rank: number }[];
  reactions: Reactions;
  streaming_subscriptions: string[];
  birth_date: string;
  country: string | undefined;
  gender: string;
  timestamp: string;
}

/** Stesso payload di prima: pilastri ordinati (vertice = 1), reazioni, abbonamenti, dati */
export function buildPayload(input: {
  pillars: OnboardingFilm[];
  reactions: Reactions;
  subscriptions: string[];
  birthDate: string;
  country: string;
  gender: string;
  now?: Date;
}): OnboardingPayload {
  return {
    pillars: input.pillars.map((p, i) => ({ filmId: p.id, title: p.title, rank: i + 1 })),
    reactions: input.reactions,
    streaming_subscriptions: input.subscriptions,
    birth_date: input.birthDate,
    country: input.country || undefined,
    gender: input.gender,
    timestamp: (input.now ?? new Date()).toISOString(),
  };
}

/** Angoli (gradi) dei pilastri 2–6 sull'anello: il primo in alto, poi in senso orario */
export const RING_ANGLES = [-90, -18, 54, 126, 198] as const;

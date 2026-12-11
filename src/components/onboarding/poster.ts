import type { CSSProperties } from "react";
import type { OnboardingFilm } from "./types";

/** Sfondo di una locandina: il poster, oppure un gradiente nei colori del film */
export function posterStyle(film: OnboardingFilm): CSSProperties {
  if (film.poster_url) {
    return { backgroundImage: `url(${film.poster_url})`, backgroundSize: "cover", backgroundPosition: "center" };
  }
  return { background: `linear-gradient(155deg, ${film.color_primary} 0%, ${film.color_accent}66 70%, ${film.color_primary} 100%)` };
}

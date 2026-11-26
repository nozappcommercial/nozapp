import type { OnboardingFilm } from "@/app/onboarding/page";

export type Reaction = "loved" | "disliked" | "seen" | "unseen";
export type Phase = "welcome" | "step" | "confirm" | "streaming" | "demographics" | "done";

export const MAX_PILLARS = 6;

// Lista condivisa con il profilo: vedi src/lib/streaming-services.ts
export { STREAMING_SERVICES as STREAMING_PLATFORMS } from "@/lib/streaming-services";

export interface OnboardingFlowProps {
  films: OnboardingFilm[];
}

export type { OnboardingFilm };

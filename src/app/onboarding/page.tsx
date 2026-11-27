export const dynamic = 'force-dynamic';

import { createClient } from "@/lib/supabase/server";
import OnboardingFlow from "@/components/onboarding/OnboardingFlow";
import { getErrorMessage } from '@/lib/utils';

export interface OnboardingFilm {
    id: number;
    title: string;
    year: number;
    director: string;
    poster_url: string | null;
    color_primary: string;
    color_accent: string;
    mood: string;
    onboarding_group: number;
}

export default async function OnboardingPage() {
    const supabase = await createClient();

    // Helper for network retries (e.g., UND_ERR_CONNECT_TIMEOUT)
    const fetchWithRetry = async <T,>(operation: () => Promise<{ data: T | null, error: { message?: string; code?: string } | null }>, retries = 3, delayMs = 1500) => {
        for (let i = 0; i < retries; i++) {
            try {
                return await operation();
            } catch (error: unknown) {
                console.warn(`[Supabase Network] Onboarding fetch failed (attempt ${i + 1}/${retries}), retrying...`, getErrorMessage(error) || error);
                if (i === retries - 1) throw error;
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        }
        return { data: null, error: { message: "Unreachable" } };
    };

    // Fetch probe films ordered by group
    const { data: films, error } = await fetchWithRetry(async () => await supabase
        .from("films")
        .select("id, title, year, director, poster_url, color_primary, color_accent, mood, onboarding_group")
        .eq("is_onboarding_probe", true)
        .order("onboarding_group", { ascending: true })
        .order("id", { ascending: true }));

    if (error || !films || films.length === 0) {
        console.error("Error fetching onboarding films:", error);
        return (
            <div style={{
                minHeight: "100vh",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontFamily: "var(--font-cormorant), Georgia, serif",
                background: "#F2EDE3",
                color: "#1A1614",
            }}>
                <p>Errore nel caricamento dei film. Riprova più tardi.</p>
            </div>
        );
    }

    // Convert to typed array
    type ProbeRow = {
        id: number; title: string; year: number | null; director: string | null; poster_url: string | null;
        color_primary: string | null; color_accent: string | null; mood: string | null; onboarding_group: number | null;
    };
    const typedFilms: OnboardingFilm[] = ((films || []) as ProbeRow[]).map((f) => ({
        id: f.id,
        title: f.title,
        year: f.year || 0,
        director: f.director || "Regista sconosciuto",
        poster_url: f.poster_url,
        color_primary: f.color_primary || "#1A1614",
        color_accent: f.color_accent || "#B8895A",
        mood: f.mood || "",
        onboarding_group: f.onboarding_group || 1,
    }));

    return <OnboardingFlow films={typedFilms} />;
}

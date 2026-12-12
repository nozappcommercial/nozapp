import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { STREAMING_SERVICES, canonicalSubscriptions } from "@/lib/streaming-services";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/logger";
import { getErrorMessage } from '@/lib/utils';
import { checkPillars, MAX_PILLARS, reactionInteractions } from "@/lib/onboarding-save";

const OnboardingSchema = z.object({
    pillars: z.array(z.object({
        // Il client manda numeri; le stringhe numeriche restano accettate come prima
        filmId: z.coerce.number().int().positive(),
        rank: z.number().int().min(1)
    })).min(1).max(MAX_PILLARS),
    reactions: z.record(z.string(), z.unknown()).optional(),
    streaming_subscriptions: z.array(z.string().max(40)).max(STREAMING_SERVICES.length).optional(),
    birth_date: z.string().optional(),
    country: z.string().optional(),
    gender: z.string().optional(),
    timestamp: z.string().optional()
});

export async function POST(request: Request) {
    const supabase = await createClient();
    
    // 1. RATE LIMITING (Flood Protection)
    const ip = request.headers.get('x-real-ip') || 'anon';
    const { success, limit, remaining, reset } = await checkRateLimit(ip, 'api');
    if (!success && process.env.NODE_ENV === 'production') {
        await logSecurityEvent('rate_limit_block', {
            ip,
            path: '/api/onboarding/complete',
            level: 'warn',
            metadata: { limit, remaining, reset }
        });
        return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
    }

    // Helper for network retries (e.g., UND_ERR_CONNECT_TIMEOUT)
    const fetchWithRetry = async <T>(operation: () => Promise<{ data: T | null, error: { message?: string; code?: string } | null }>, retries = 3, delayMs = 1500) => {
        for (let i = 0; i < retries; i++) {
            try {
                const res = await operation();
                if (res.error) {
                    const msg = (res.error.message || "").toLowerCase();
                    const code = (res.error.code || "").toLowerCase();
                    if (msg.includes("fetch") || msg.includes("timeout") || msg.includes("network") || code === 'und_err_connect_timeout') {
                        throw res.error; // Force retry
                    }
                }
                return res; // Return both data and postgres error
            } catch (error: unknown) {
                console.warn(`[Supabase Network] Operation failed (attempt ${i + 1}/${retries}), retrying...`, getErrorMessage(error) || error);
                if (i === retries - 1) return { data: null, error: { message: getErrorMessage(error) || 'Network error' } };
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        }
        return { data: null, error: { message: "Unreachable" } };
    };

    // Check auth
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
        await logSecurityEvent('auth_failure', {
            ip,
            path: '/api/onboarding/complete',
            metadata: { error: authError?.message || 'No user session' }
        });
        return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    try {
        const body = await request.json();
        const parsed = OnboardingSchema.safeParse(body);

        if (!parsed.success) {
            console.error("[Onboarding] Validation failed:", JSON.stringify(parsed.error.format(), null, 2));
            return NextResponse.json({ error: "Invalid payload", details: parsed.error.format() }, { status: 400 });
        }

        const { 
            pillars, 
            reactions, 
            streaming_subscriptions, 
            birth_date, 
            country, 
            gender,
            timestamp 
        } = parsed.data;

        const pillarProblem = checkPillars(pillars);
        if (pillarProblem) {
            return NextResponse.json({ error: "Invalid payload", details: pillarProblem }, { status: 400 });
        }

        // 2. Tutto in una transazione (supabase/migrations/20261212000100_complete_onboarding.sql):
        //    utente, pilastri, payload e reazioni come interazioni. Se qualcosa fallisce non
        //    cambia nulla: l'utente non resta mai senza pilastri.
        const { error: saveError } = await fetchWithRetry(async () => await supabase.rpc('complete_onboarding', {
            p_pillars: pillars.map(p => ({ film_id: p.filmId, rank: p.rank })),
            p_interactions: reactionInteractions(reactions, pillars.map(p => p.filmId)),
            p_result: { pillars, reactions, timestamp, userId: user.id },
            p_streaming: canonicalSubscriptions(streaming_subscriptions || []),
            p_birth_date: birth_date && /^\d{4}-\d{2}-\d{2}$/.test(birth_date) ? birth_date : null,
            p_country: country && country !== 'Non specificato' ? country : null,
            p_gender: gender || null,
        }));

        if (saveError) {
            console.error("[Onboarding] Error saving onboarding:", saveError);
            // 22023: pilastri rifiutati dal database (film inesistenti o dati non validi)
            const status = saveError.code === '22023' ? 400 : 500;
            return NextResponse.json({ error: status === 400 ? "Invalid payload" : "Onboarding save error" }, { status });
        }

        console.log(`[Onboarding] Success for user ${user.id}`);

        return NextResponse.json({ success: true });
    } catch (err) {
        await logSecurityEvent('api_error', {
            ip,
            path: '/api/onboarding/complete',
            level: 'error',
            metadata: { error: err instanceof Error ? err.message : 'Unknown error' }
        });
        console.error("Onboarding complete error:", err);
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

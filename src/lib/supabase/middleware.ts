import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/types/supabase';
import { ADMIN_SESSION_COOKIE, verifyAdminSessionToken } from '@/lib/admin-session';

/**
 * Pagine istituzionali accessibili senza login (decisione D1, audit 26-11-2026).
 * Sfera, archivio, articoli e redazione restano riservati agli utenti autenticati.
 */
export const PUBLIC_PATHS = ['/manifesto', '/contatti', '/privacy', '/cookie'];

export function isPublicPath(path: string): boolean {
    return PUBLIC_PATHS.some(p => path === p || path.startsWith(`${p}/`));
}

type Role = 'base' | 'redattore' | 'analista' | 'admin';

/**
 * Log del middleware: solo errori, mai email, ID utente o altri dati personali.
 */
function logMiddlewareError(stage: string, error: { code?: string; message?: string } | null | undefined) {
    console.error(`[Middleware] ${stage}`, error ? { code: error.code, message: error.message } : '');
}

export async function updateSession(request: NextRequest) {
    let supabaseResponse = NextResponse.next({
        request: {
            headers: request.headers,
        },
    });

    const supabase = createServerClient<Database>(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) {
                    return request.cookies.get(name)?.value;
                },
                set(name: string, value: string, options: CookieOptions) {
                    request.cookies.set({
                        name,
                        value,
                        ...options,
                    });
                    supabaseResponse = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    });
                    supabaseResponse.cookies.set({
                        name,
                        value,
                        ...options,
                    });
                },
                remove(name: string, options: CookieOptions) {
                    request.cookies.set({
                        name,
                        value: '',
                        ...options,
                    });
                    supabaseResponse = NextResponse.next({
                        request: {
                            headers: request.headers,
                        },
                    });
                    supabaseResponse.cookies.set({
                        name,
                        value: '',
                        ...options,
                    });
                },
            },
        }
    );

    const {
        data: { user },
    } = await supabase.auth.getUser();

    const path = request.nextUrl.pathname;
    const isAuthRoute = path.startsWith('/login');
    const isApiRoute = path.startsWith('/api');
    const isPublic = isPublicPath(path);

    const redirectTo = (pathname: string) => {
        const url = request.nextUrl.clone();
        url.pathname = pathname;
        url.search = '';
        return NextResponse.redirect(url);
    };

    if (!user) {
        // Utenti non autenticati: solo login, API e pagine pubbliche
        if (isAuthRoute || isApiRoute || isPublic) return supabaseResponse;
        return redirectTo('/login');
    }

    // ── PROFILO E RUOLO ────────────────────────────────────────────────
    const { data: profileData, error: profileError } = await supabase
        .from('users')
        .select('onboarding_complete, role')
        .eq('id', user.id)
        .single();
    const profile = profileData as { onboarding_complete: boolean | null; role: string | null } | null;

    let onboardingComplete = profile?.onboarding_complete ?? false;
    // null = ruolo non determinabile: NON viene trattato in silenzio come 'base'
    let role: Role | null = (profile?.role as Role | undefined) ?? null;

    if (profileError) {
        // PGRST116 = nessuna riga (utente appena registrato): ruolo base, onboarding da fare
        if (profileError.code === 'PGRST116') {
            role = 'base';
        } else {
            logMiddlewareError('Role lookup failed: role is unknown for this request', profileError);
            // Recupero almeno onboarding_complete per non bloccare la navigazione dell'utente
            const { data: fallbackData, error: fallbackError } = await supabase
                .from('users')
                .select('onboarding_complete')
                .eq('id', user.id)
                .maybeSingle();
            const fallback = fallbackData as { onboarding_complete: boolean | null } | null;
            if (fallbackError) {
                logMiddlewareError('Onboarding status lookup failed', fallbackError);
            } else if (fallback) {
                onboardingComplete = fallback.onboarding_complete ?? false;
            }
        }
    }

    const hasAdminAccess = role === 'admin' || role === 'redattore' || role === 'analista';

    // API: nessun redirect
    if (isApiRoute) {
        return supabaseResponse;
    }

    // ── ADMIN ROUTES PROTECTION (Role + MFA) ───────────────────────────
    if (path.startsWith('/admin')) {
        if (!hasAdminAccess) {
            if (role === null) {
                logMiddlewareError('Admin access denied because the role could not be determined', null);
            }
            return redirectTo('/sphere');
        }

        // Role-based restrictions within /admin
        if (role === 'redattore' && (path.startsWith('/admin/utenti') || path.startsWith('/admin/analisi'))) {
            return redirectTo('/admin');
        }

        if (role === 'analista' && (path.startsWith('/admin/utenti') || path.startsWith('/admin/collegamenti') || path.startsWith('/admin/redazione') || path.startsWith('/admin/template'))) {
            return redirectTo('/admin');
        }

        if (path !== '/admin/verify') {
            // Cookie firmato HMAC: verifica firma, scadenza e appartenenza all'utente in sessione
            const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
            const check = await verifyAdminSessionToken(token, user.id);
            if (!check.valid) {
                if (check.reason === 'no_secret') {
                    logMiddlewareError('ADMIN_SESSION_SECRET is missing or too short: admin sessions cannot be verified', null);
                }
                const response = redirectTo('/admin/verify');
                // Rimuove cookie non validi (es. il vecchio valore fisso "verified")
                if (token) response.cookies.delete(ADMIN_SESSION_COOKIE);
                return response;
            }
        }
    }

    // Pagine pubbliche: accessibili anche durante l'onboarding (es. link all'informativa privacy)
    if (isPublic) {
        return supabaseResponse;
    }

    // Ensure we don't end in an infinite redirect loop if going to /onboarding
    if (!onboardingComplete && path !== '/onboarding' && !isAuthRoute && !path.startsWith('/admin')) {
        return redirectTo('/onboarding');
    }

    // "Rifai l'onboarding" dal profilo arriva con ?rifai=1: senza questa eccezione chi ha già
    // completato l'onboarding veniva rimandato subito alla sfera
    const isRedoOnboarding = path === '/onboarding' && request.nextUrl.searchParams.get('rifai') === '1';
    if (onboardingComplete && ((path === '/onboarding' && !isRedoOnboarding) || isAuthRoute || path === '/')) {
        return redirectTo('/sphere');
    }

    if ((isAuthRoute || path === '/') && !path.startsWith('/admin')) {
        return redirectTo('/sphere');
    }

    return supabaseResponse;
}

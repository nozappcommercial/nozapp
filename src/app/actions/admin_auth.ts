'use server';

import { createClient } from '@/lib/supabase/server';
import { cookies, headers } from 'next/headers';
import { logSecurityEvent } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { ADMIN_SESSION_COOKIE, ADMIN_SESSION_MAX_AGE_SECONDS, createAdminSessionToken } from '@/lib/admin-session';

/** "Troppi tentativi: riprova tra N minuti" (reset = timestamp in ms di Upstash) */
function tooManyAttemptsMessage(reset: number) {
    const minutes = Math.max(1, Math.ceil((reset - Date.now()) / 60000));
    return `Troppi tentativi: riprova tra ${minutes} ${minutes === 1 ? 'minuto' : 'minuti'}.`;
}

/**
 * GENERATE AND "SEND" OTP
 * ───────────────────────
 * For now, this simulates sending an SMS by saving the code to the DB
 * and logging it to the console (development only).
 */
export async function generateAdminOTP() {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user || !user.email) return { success: false, error: 'Non autorizzato o email mancante' };

        // Verify role
        const { data: profile } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single();

        const hasAdminAccess = ['admin', 'redattore', 'analista'].includes(profile?.role || '');
        if (!hasAdminAccess) return { success: false, error: 'Accesso riservato agli amministratori' };

        const sendLimit = await checkRateLimit(user.id, 'adminOtpSend');
        if (!sendLimit.success) {
            await logSecurityEvent('rate_limit_block', {
                userId: user.id,
                path: '/admin/login',
                level: 'warn',
                metadata: { limitType: 'adminOtpSend', stage: 'otp_generation' }
            });
            return { success: false, error: tooManyAttemptsMessage(sendLimit.reset) };
        }

        // REAL SENDING VIA SUPABASE AUTH (EMAIL)
        const { error: otpError } = await supabase.auth.signInWithOtp({
            email: user.email,
        });

        if (otpError) {
            console.error('[ADMIN MFA] Error sending Email OTP:', otpError);
            await logSecurityEvent('auth_failure', {
                userId: user.id,
                path: '/admin/login',
                level: 'error',
                metadata: { error: otpError.message, stage: 'otp_generation' }
            });
            return { success: false, error: 'Errore Supabase: ' + otpError.message };
        }
        
        await logSecurityEvent('auth_success', {
            userId: user.id,
            path: '/admin/login',
            metadata: { stage: 'otp_generation' }
        });

        return { success: true, message: 'Codice inviato via Email' };
    } catch (e: unknown) {
        console.error('[ADMIN MFA] Unexpected error in generateAdminOTP:', e);
        return { success: false, error: 'Errore imprevisto durante l\'invio.' };
    }
}


/**
 * VERIFY OTP
 * ──────────
 * Validates the code and sets a session cookie.
 */
export async function verifyAdminOTP(code: string) {
    try {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return { success: false, error: 'Non autorizzato' };

        // 0. LIMITE AI TENTATIVI (prima di qualsiasi confronto, master key compresa)
        const attemptLimit = await checkRateLimit(user.id, 'adminOtpVerify');
        if (!attemptLimit.success) {
            await logSecurityEvent('rate_limit_block', {
                userId: user.id,
                path: '/admin/login',
                level: 'warn',
                metadata: { limitType: 'adminOtpVerify', stage: 'otp_verification' }
            });
            return { success: false, error: tooManyAttemptsMessage(attemptLimit.reset) };
        }

        // 1. MASTER OTP BYPASS (Security check: only if user is admin)
        const masterOtp = process.env.MASTER_ADMIN_OTP;
        if (masterOtp && code === masterOtp && masterOtp.length >= 8) {
            const { data: profile } = await supabase
                .from('users')
                .select('role')
                .eq('id', user.id)
                .single();

            const hasAdminAccess = ['admin', 'redattore', 'analista'].includes(profile?.role || '');
            if (hasAdminAccess) {
                await logSecurityEvent('auth_success', {
                    userId: user.id,
                    path: '/admin/login',
                    metadata: { stage: 'master_otp_bypass' }
                });
                
                // Proceed to mark as verified and set cookie (logic follows below)
            } else {
                return { success: false, error: 'Codice non valido' };
            }
        } else {
            // 2. STANDARD SUPABASE OTP VERIFICATION
            const { data: verifyData, error: verifyError } = await supabase.auth.verifyOtp({
                email: user.email!,
                token: code,
                type: 'email'
            });

            if (verifyError || !verifyData.user) {
                await logSecurityEvent('auth_failure', {
                    userId: user.id,
                    path: '/admin/login',
                    level: 'warn',
                    metadata: { stage: 'otp_verification', error: verifyError?.message || 'Invalid token' }
                });
                return { success: false, error: 'Codice non valido o scaduto' };
            }
        }

        await logSecurityEvent('auth_success', {
            userId: user.id,
            path: '/admin/login',
            metadata: { stage: 'otp_verification_success' }
        });

        // Success: Mark as verified in our custom users table
        await supabase
            .from('users')
            .update({
                admin_verified_at: new Date().toISOString()
            })
            .eq('id', user.id);

        // Set secure session cookie: token firmato HMAC-SHA256 `userId.scadenza.firma`
        // (verificato dal middleware: firma, scadenza e utente in sessione). Scade in 2 ore.
        let token: string;
        try {
            token = await createAdminSessionToken(user.id);
        } catch {
            console.error('[ADMIN MFA] ADMIN_SESSION_SECRET is missing or too short');
            return { success: false, error: 'Configurazione del server incompleta: contatta un amministratore.' };
        }

        const cookieStore = await cookies();
        cookieStore.set(ADMIN_SESSION_COOKIE, token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/',
            maxAge: ADMIN_SESSION_MAX_AGE_SECONDS
        });

        return { success: true };
    } catch (e: unknown) {
        console.error('[ADMIN MFA] Unexpected error in verifyAdminOTP:', e);
        return { success: false, error: 'Errore imprevisto durante la verifica.' };
    }
}

/**
 * GET ADMIN PROFILE
 */
export async function getAdminProfile() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

    return profile;
}

/**
 * SIGN OUT ACTION
 * ────────────────
 * Signs out from Supabase and clears all session cookies (including admin).
 */
export async function signOutAction() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.auth.signOut();
    
    // Clear admin session cookie
    const cookieStore = await cookies();
    cookieStore.delete(ADMIN_SESSION_COOKIE);
    
    if (user) {
        await logSecurityEvent('auth_success', {
            userId: user.id,
            path: '/admin',
            metadata: { stage: 'logout' }
        });
    }
    
    return { success: true };
}

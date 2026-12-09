'use client';

import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { logSecurityEvent } from '@/lib/logger';
import styles from './login.module.css';

/**
 * LOGIN — un solo ingresso
 * ------------------------
 * 1. Google (primario) oppure email → "Continua con email".
 * 2. Password, con due scelte: "Accedi" (account esistente) o "Crea account"
 *    (chiede anche il nome). Non controlliamo se l'email esiste: lo dice Supabase.
 * Restano "Password dimenticata?" (reset) e la vista "Nuova password" del link di reset.
 * La logica Supabase è quella di prima: cambia solo l'interfaccia.
 */

type Step = 'start' | 'password' | 'reset' | 'update-password';
type Mode = 'signin' | 'signup';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AuthPage() {
    const [step, setStep] = useState<Step>('start');
    const [mode, setMode] = useState<Mode>('signin');

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [honeypot, setHoneypot] = useState(''); // campo anti-bot
    const [showPassword, setShowPassword] = useState(false);

    const [errors, setErrors] = useState<Record<string, string>>({});
    const [alert, setAlert] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [loading, setLoading] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const passwordRef = useRef<HTMLInputElement>(null);

    const supabase = createClient();

    // Arrivo dal link di reset (?view=update-password) o da un errore del callback (?error=auth)
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        if (params.get('view') === 'update-password') setStep('update-password');
        if (params.get('error') === 'auth') setAlert({ type: 'error', message: 'Accesso non riuscito. Riprova.' });
    }, []);

    const go = (next: Step) => {
        setErrors({});
        setAlert(null);
        setStep(next);
    };

    /** Uscita animata verso la sfera (scale 1.05 + dissolvenza), poi navigazione */
    const enterSphere = () => {
        setLeaving(true);
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.setTimeout(() => { window.location.href = '/sphere'; }, reduce ? 0 : 320);
    };

    const handleOAuth = async () => {
        try {
            const { error } = await supabase.auth.signInWithOAuth({
                provider: 'google',
                options: { redirectTo: `${window.location.origin}/auth/callback` },
            });
            if (error) throw error;
        } catch (err: unknown) {
            setAlert({ type: 'error', message: err instanceof Error ? err.message : 'Errore con Google' });
        }
    };

    const checkHoneypot = async () => {
        if (!honeypot) return false;
        await logSecurityEvent('honeypot_hit', { level: 'warn', path: '/login', metadata: { field: 'website_url', value: honeypot } });
        setAlert({ type: 'error', message: 'Richiesta non valida.' });
        return true;
    };

    const onEmail = (e: FormEvent) => {
        e.preventDefault();
        if (!email) return setErrors({ email: 'Scrivi la tua email' });
        if (!EMAIL_RE.test(email)) return setErrors({ email: 'Formato email non valido' });
        go('password');
        window.setTimeout(() => passwordRef.current?.focus(), 60);
    };

    const run = async (fn: () => Promise<void>) => {
        setAlert(null);
        setLoading(true);
        try {
            await fn();
        } catch (err: unknown) {
            const isRateLimit = err instanceof Error && err.message.includes('429');
            await logSecurityEvent('auth_failure', {
                level: isRateLimit ? 'warn' : 'info',
                path: '/login',
                metadata: { view: step === 'password' ? mode : step, email: email.split('@')[0] + '@***', error: err instanceof Error ? err.message : 'Unknown error' },
            });
            setAlert({
                type: 'error',
                message: isRateLimit
                    ? 'Troppe richieste. Attendi un momento prima di riprovare.'
                    : err instanceof Error ? err.message : 'Si è verificato un errore imprevisto.',
            });
        } finally {
            setLoading(false);
        }
    };

    const onPassword = async (e: FormEvent) => {
        e.preventDefault();
        if (await checkHoneypot()) return;
        const next: Record<string, string> = {};
        if (!password) next.password = 'Scrivi la password';
        else if (password.length < 8) next.password = 'Almeno 8 caratteri';
        if (mode === 'signup' && username.trim().length < 2) next.username = 'Almeno 2 caratteri';
        setErrors(next);
        if (Object.keys(next).length) return;

        await run(async () => {
            if (mode === 'signin') {
                const { error } = await supabase.auth.signInWithPassword({ email, password });
                if (error) return setAlert({ type: 'error', message: error.message === 'Invalid login credentials' ? 'Email o password non corretti. Se non hai un account, scegli "Crea account".' : error.message });
                enterSphere();
            } else {
                const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: { data: { display_name: username.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback` },
                });
                if (error) return setAlert({ type: 'error', message: error.message });
                setAlert({ type: 'success', message: 'Account creato. Controlla la tua email per confermarlo.' });
            }
        });
    };

    const onReset = async (e: FormEvent) => {
        e.preventDefault();
        if (await checkHoneypot()) return;
        if (!EMAIL_RE.test(email)) return setErrors({ email: 'Formato email non valido' });
        setErrors({});
        await run(async () => {
            const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/profile` });
            if (error) return setAlert({ type: 'error', message: error.message });
            setAlert({ type: 'success', message: "Se l'email esiste, ti abbiamo inviato un link per reimpostare la password." });
        });
    };

    const onUpdate = async (e: FormEvent) => {
        e.preventDefault();
        if (password.length < 8) return setErrors({ password: 'Almeno 8 caratteri' });
        setErrors({});
        await run(async () => {
            const { error } = await supabase.auth.updateUser({ password });
            if (error) return setAlert({ type: 'error', message: error.message });
            setAlert({ type: 'success', message: 'Password aggiornata.' });
            window.setTimeout(enterSphere, 900);
        });
    };

    const honeypotField = (
        <div className={styles.honeypot} aria-hidden>
            <input type="text" name="website_url" value={honeypot} onChange={e => setHoneypot(e.target.value)} tabIndex={-1} autoComplete="off" />
        </div>
    );

    const passwordField = (id: string, autoComplete: string, label: string, placeholder?: string) => (
        <div className={styles.field}>
            <label className={styles.label} htmlFor={id}>{label}</label>
            <div className={styles.passwordWrap}>
                <input
                    ref={passwordRef}
                    id={id}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={autoComplete}
                    className={`${styles.input} ${errors.password ? styles.invalid : ''}`}
                    value={password}
                    placeholder={placeholder}
                    onChange={e => setPassword(e.target.value)}
                    disabled={loading}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={errors.password ? `${id}-err` : undefined}
                />
                <button type="button" className={styles.eye} aria-label={showPassword ? 'Nascondi password' : 'Mostra password'} aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>
                    <EyeIcon off={showPassword} />
                </button>
            </div>
            {errors.password && <span id={`${id}-err`} className={styles.error}>{errors.password}</span>}
        </div>
    );

    return (
        <main className={`${styles.page} ${leaving ? styles.leaving : ''}`}>
            <div className={styles.motif} aria-hidden>
                <span className={`${styles.ring} ${styles.r3}`} />
                <span className={`${styles.ring} ${styles.r2}`} />
                <span className={`${styles.ring} ${styles.r1}`} />
                <span className={styles.dot} />
            </div>

            <div className={styles.content}>
                <header className={styles.head}>
                    <h1 className={styles.title}>NoZapp <em>Sphere</em></h1>
                    <p className={styles.payoff}>Smetti di fare zapping. Ogni film che vedi apre la strada al prossimo.</p>
                </header>

                {alert && (
                    <p className={`${styles.alert} ${alert.type === 'error' ? styles.alertError : styles.alertOk}`} role={alert.type === 'error' ? 'alert' : 'status'}>
                        {alert.message}
                    </p>
                )}

                {step === 'start' && (
                    <div className={styles.step} key="start">
                        <button type="button" className={`${styles.btn} ${styles.btnInk} pressable`} onClick={handleOAuth} disabled={loading}>
                            <GoogleIcon /> Continua con Google
                        </button>
                        <div className={styles.divider}><span>oppure</span></div>
                        <form onSubmit={onEmail} noValidate className={styles.form}>
                            <div className={styles.field}>
                                <label className={styles.srOnly} htmlFor="auth-email">Email</label>
                                <input
                                    id="auth-email"
                                    type="email"
                                    inputMode="email"
                                    autoComplete="email"
                                    placeholder="La tua email"
                                    className={`${styles.input} ${errors.email ? styles.invalid : ''}`}
                                    value={email}
                                    onChange={e => setEmail(e.target.value)}
                                    aria-invalid={Boolean(errors.email)}
                                    aria-describedby={errors.email ? 'auth-email-err' : undefined}
                                />
                                {errors.email && <span id="auth-email-err" className={styles.error}>{errors.email}</span>}
                            </div>
                            <button type="submit" className={`${styles.btn} ${styles.btnWine} pressable`}>
                                Continua con email <span aria-hidden>→</span>
                            </button>
                        </form>
                    </div>
                )}

                {step === 'password' && (
                    <div className={`${styles.step} ${styles.push}`} key="password">
                        <div className={styles.who}>
                            <span className={styles.whoEmail}>{email}</span>
                            <button type="button" className={styles.link} onClick={() => go('start')}>Cambia</button>
                        </div>
                        <form onSubmit={onPassword} noValidate className={styles.form}>
                            {mode === 'signup' && (
                                <div className={styles.field}>
                                    <label className={styles.label} htmlFor="auth-name">Come ti chiami</label>
                                    <input
                                        id="auth-name"
                                        type="text"
                                        autoComplete="nickname"
                                        className={`${styles.input} ${errors.username ? styles.invalid : ''}`}
                                        value={username}
                                        onChange={e => setUsername(e.target.value)}
                                        disabled={loading}
                                        aria-invalid={Boolean(errors.username)}
                                        aria-describedby={errors.username ? 'auth-name-err' : undefined}
                                    />
                                    {errors.username && <span id="auth-name-err" className={styles.error}>{errors.username}</span>}
                                </div>
                            )}
                            {passwordField('auth-password', mode === 'signup' ? 'new-password' : 'current-password', mode === 'signup' ? 'Nuova password' : 'Password', mode === 'signup' ? 'Almeno 8 caratteri' : undefined)}
                            {honeypotField}
                            <button type="submit" className={`${styles.btn} ${styles.btnWine} pressable`} disabled={loading}>
                                {loading ? 'Un momento…' : mode === 'signin' ? 'Accedi' : 'Crea account'}
                            </button>
                            <button
                                type="button"
                                className={`${styles.btn} ${styles.btnGhost} pressable`}
                                disabled={loading}
                                onClick={() => { setErrors({}); setAlert(null); setMode(m => (m === 'signin' ? 'signup' : 'signin')); }}
                            >
                                {mode === 'signin' ? 'Crea account' : 'Ho già un account: accedi'}
                            </button>
                            {mode === 'signin' && (
                                <button type="button" className={styles.link} onClick={() => go('reset')}>Password dimenticata?</button>
                            )}
                        </form>
                    </div>
                )}

                {step === 'reset' && (
                    <div className={`${styles.step} ${styles.push}`} key="reset">
                        <p className={styles.stepTitle}>Reimposta la password</p>
                        <p className={styles.stepDesc}>Ti mandiamo un link per sceglierne una nuova.</p>
                        <form onSubmit={onReset} noValidate className={styles.form}>
                            <div className={styles.field}>
                                <label className={styles.srOnly} htmlFor="reset-email">Email</label>
                                <input id="reset-email" type="email" autoComplete="email" placeholder="La tua email" className={`${styles.input} ${errors.email ? styles.invalid : ''}`} value={email} onChange={e => setEmail(e.target.value)} disabled={loading} />
                                {errors.email && <span className={styles.error}>{errors.email}</span>}
                            </div>
                            {honeypotField}
                            <button type="submit" className={`${styles.btn} ${styles.btnWine} pressable`} disabled={loading}>Invia il link</button>
                            <button type="button" className={styles.link} onClick={() => go('password')}>Torna alla password</button>
                        </form>
                    </div>
                )}

                {step === 'update-password' && (
                    <div className={`${styles.step} ${styles.push}`} key="update">
                        <p className={styles.stepTitle}>Nuova password</p>
                        <form onSubmit={onUpdate} noValidate className={styles.form}>
                            {passwordField('update-password', 'new-password', 'Nuova password', 'Almeno 8 caratteri')}
                            <button type="submit" className={`${styles.btn} ${styles.btnWine} pressable`} disabled={loading}>Salva la password</button>
                        </form>
                    </div>
                )}

                <p className={styles.terms}>
                    {/* Non esiste ancora una pagina dei Termini: per ora il link va solo alla Privacy */}
                    Continuando accetti Termini e <Link href="/privacy">Privacy</Link>
                </p>
            </div>
        </main>
    );
}

function GoogleIcon() {
    return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
            <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
            <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
            <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
            <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
        </svg>
    );
}

function EyeIcon({ off }: { off?: boolean }) {
    return off ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
}

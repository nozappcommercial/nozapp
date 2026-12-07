'use client';

import React, { useEffect, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';

/**
 * NOTIFICHE DELLA LISTA "DA VEDERE"
 * ---------------------------------
 * Iscrive il browser (o la PWA installata) alle notifiche push: service worker /sw.js,
 * PushManager con la chiave pubblica VAPID, iscrizione salvata da /api/push/subscription.
 * Su iPhone e iPad le notifiche funzionano solo con l'app aggiunta alla schermata Home.
 */

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '';

type Status = 'checking' | 'unsupported' | 'ios-install' | 'not-configured' | 'denied' | 'off' | 'on' | 'busy';

function base64ToUint8(base64: string): Uint8Array<ArrayBuffer> {
    const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(padded);
    const out = new Uint8Array(new ArrayBuffer(raw.length));
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
}

function detectStatus(): Promise<Status> | Status {
    if (typeof window === 'undefined') return 'checking';
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
    if (!supported) return ios && !standalone ? 'ios-install' : 'unsupported';
    if (!VAPID_PUBLIC_KEY) return 'not-configured';
    if (Notification.permission === 'denied') return 'denied';
    return navigator.serviceWorker.getRegistration('/sw.js')
        .then(reg => reg?.pushManager.getSubscription())
        .then(sub => (sub ? 'on' : 'off'))
        .catch(() => 'off' as const);
}

export default function PushAlertsToggle() {
    const [status, setStatus] = useState<Status>('checking');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve(detectStatus()).then(s => { if (!cancelled) setStatus(s); });
        return () => { cancelled = true; };
    }, []);

    const enable = async () => {
        setStatus('busy'); setError(null);
        try {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') { setStatus(permission === 'denied' ? 'denied' : 'off'); return; }
            const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
            await navigator.serviceWorker.ready;
            const sub = (await reg.pushManager.getSubscription())
                ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64ToUint8(VAPID_PUBLIC_KEY) });
            const res = await fetch('/api/push/subscription', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(sub.toJSON()),
            });
            if (!res.ok) {
                await sub.unsubscribe().catch(() => {});
                throw new Error(res.status === 503 ? 'Le notifiche non sono ancora attive sul sito.' : 'Iscrizione non salvata.');
            }
            setStatus('on');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Attivazione non riuscita.');
            setStatus('off');
        }
    };

    const disable = async () => {
        setStatus('busy'); setError(null);
        try {
            const reg = await navigator.serviceWorker.getRegistration('/sw.js');
            const sub = await reg?.pushManager.getSubscription();
            if (sub) {
                await fetch('/api/push/subscription', {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ endpoint: sub.endpoint }),
                });
                await sub.unsubscribe();
            }
            setStatus('off');
        } catch {
            setError('Disattivazione non riuscita.');
            setStatus('on');
        }
    };

    const note: Partial<Record<Status, string>> = {
        unsupported: 'Questo browser non supporta le notifiche: gli avvisi compaiono quando apri la sfera.',
        'ios-install': 'Su iPhone e iPad aggiungi NoZapp alla schermata Home (Condividi → Aggiungi a Home) e attiva le notifiche dall’app.',
        'not-configured': 'Le notifiche non sono ancora attive sul sito: gli avvisi compaiono quando apri la sfera.',
        denied: 'Hai bloccato le notifiche per questo sito: puoi riattivarle dalle impostazioni del browser.',
        on: 'Ti avvisiamo una volta al giorno se un film della lista arriva su un tuo abbonamento o al cinema.',
        off: 'Attivale per sapere quando un film della lista arriva su un tuo abbonamento o al cinema.',
    };

    const canToggle = status === 'on' || status === 'off' || status === 'busy';

    return (
        <div className="pf-push">
            {canToggle && (
                <button
                    type="button"
                    role="switch"
                    aria-checked={status === 'on'}
                    className={`pf-btn pf-push-btn ${status === 'on' ? 'is-on' : ''}`}
                    onClick={status === 'on' ? disable : enable}
                    disabled={status === 'busy'}
                >
                    {status === 'on' ? <Bell size={14} aria-hidden /> : <BellOff size={14} aria-hidden />}
                    {status === 'busy' ? 'Un momento…' : status === 'on' ? 'Notifiche attive' : 'Attiva le notifiche'}
                </button>
            )}
            <p className="pf-share-note" role="status">{error ?? note[status] ?? ''}</p>
        </div>
    );
}

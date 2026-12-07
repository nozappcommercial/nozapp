'use client';

import React, { useState } from 'react';
import { Share2 } from 'lucide-react';

/**
 * "Condividi la mia sfera": scarica l'immagine del percorso (/api/share/my-sphere) e la
 * passa al menu di condivisione del dispositivo (Web Share API con file); dove non è
 * disponibile, la scarica come file PNG.
 */
export default function ShareSphereButton() {
    const [state, setState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

    const share = async () => {
        setState('loading');
        try {
            const res = await fetch('/api/share/my-sphere', { cache: 'no-store' });
            if (!res.ok) throw new Error(String(res.status));
            const blob = await res.blob();
            const file = new File([blob], 'la-mia-sfera-nozapp.png', { type: 'image/png' });
            if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
                try {
                    await navigator.share({ files: [file], title: 'La mia sfera su NoZapp' });
                } catch (e) {
                    // Condivisione annullata dall'utente: nessun errore da mostrare
                    if ((e as DOMException)?.name === 'AbortError') { setState('idle'); return; }
                    throw e;
                }
            } else {
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = file.name;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 5000);
            }
            setState('done');
        } catch {
            setState('error');
        }
    };

    return (
        <div className="pf-share">
            <button type="button" className="pf-btn pf-share-btn" onClick={share} disabled={state === 'loading'}>
                <Share2 size={14} aria-hidden />
                {state === 'loading' ? 'Preparo l’immagine…' : 'Condividi la mia sfera'}
            </button>
            <p className="pf-share-note" role="status">
                {state === 'error'
                    ? 'Non è stato possibile preparare l’immagine. Riprova.'
                    : state === 'done'
                        ? 'Fatto. L’immagine contiene solo i titoli dei film del tuo percorso.'
                        : 'Un’immagine con i tuoi pilastri e le ultime tappe: solo titoli di film, nessun dato personale.'}
            </p>
        </div>
    );
}

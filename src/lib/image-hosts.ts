/**
 * IMAGE HOSTS
 * -----------
 * Unica fonte degli host di immagini consentiti. Usata da:
 * - next.config.mjs (remotePatterns, duplicato lì perché il file è .mjs)
 * - form admin (ArticleForm, CinemaForm) per validare gli URL
 * - componenti che mostrano le cover, per non passare a next/image URL non ottimizzabili
 *
 * Gli URL devono puntare a un file immagine diretto (non a una pagina web, es.
 * `https://unsplash.com/photos/...`, che fa rispondere 400 a /_next/image).
 */

export type ImageKind = 'article' | 'cinema';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';

/** Host di Supabase Storage ricavato da NEXT_PUBLIC_SUPABASE_URL (es. xyz.supabase.co) */
export function getSupabaseStorageHost(): string | null {
    try {
        return SUPABASE_URL ? new URL(SUPABASE_URL).hostname : null;
    } catch {
        return null;
    }
}

const STORAGE_PATH_PREFIX = '/storage/v1/object/public/';

/** Host ammessi per tipo di contenuto */
function allowedHosts(kind: ImageKind): string[] {
    const storage = getSupabaseStorageHost();
    const base = kind === 'article'
        ? ['images.unsplash.com']
        : ['image.tmdb.org', 'images.unsplash.com', 'a.ltrbxd.com'];
    return storage ? [...base, storage] : base;
}

export const IMAGE_URL_EXAMPLES: Record<ImageKind, string> = {
    article: 'https://images.unsplash.com/photo-…?w=1600',
    cinema: 'https://image.tmdb.org/t/p/w500/….jpg',
};

export interface ImageUrlCheck {
    ok: boolean;
    error?: string;
}

/**
 * Verifica che l'URL sia https, su un host consentito e (per Storage) sul percorso pubblico.
 * Una stringa vuota è considerata valida: il campo immagine è facoltativo.
 */
export function checkImageUrl(raw: string | null | undefined, kind: ImageKind): ImageUrlCheck {
    const value = (raw || '').trim();
    if (!value) return { ok: true };

    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return { ok: false, error: 'URL non valido.' };
    }

    if (url.protocol !== 'https:') {
        return { ok: false, error: "L'URL deve iniziare con https://" };
    }

    const hosts = allowedHosts(kind);
    if (!hosts.includes(url.hostname)) {
        if (url.hostname === 'unsplash.com' || url.hostname === 'www.unsplash.com') {
            return {
                ok: false,
                error: "Questo è l'indirizzo di una pagina Unsplash, non dell'immagine. Apri l'immagine e copia l'indirizzo che inizia con https://images.unsplash.com/",
            };
        }
        return { ok: false, error: `Host non consentito. Usa: ${hosts.join(', ')}` };
    }

    const storage = getSupabaseStorageHost();
    if (storage && url.hostname === storage && !url.pathname.startsWith(STORAGE_PATH_PREFIX)) {
        return { ok: false, error: 'Per Supabase Storage usa un URL pubblico (/storage/v1/object/public/…).' };
    }

    return { ok: true };
}

/** Restituisce l'URL se è mostrabile con next/image, altrimenti null (→ placeholder) */
export function safeImageSrc(raw: string | null | undefined, kind: ImageKind): string | null {
    const value = (raw || '').trim();
    if (!value) return null;
    return checkImageUrl(value, kind).ok ? value : null;
}

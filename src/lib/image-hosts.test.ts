import { describe, it, expect } from 'vitest';
import { checkImageUrl, safeImageSrc } from './image-hosts';

describe('checkImageUrl', () => {
    it('accetta un URL diretto images.unsplash.com per gli articoli', () => {
        expect(checkImageUrl('https://images.unsplash.com/photo-123?w=1600', 'article').ok).toBe(true);
    });

    it('rifiuta le pagine unsplash.com con un messaggio dedicato', () => {
        const res = checkImageUrl('https://unsplash.com/photos/abc', 'article');
        expect(res.ok).toBe(false);
        expect(res.error).toContain('images.unsplash.com');
    });

    it('accetta i poster TMDB per il cinema ma non per gli articoli', () => {
        const url = 'https://image.tmdb.org/t/p/w500/abc.jpg';
        expect(checkImageUrl(url, 'cinema').ok).toBe(true);
        expect(checkImageUrl(url, 'article').ok).toBe(false);
    });

    it('considera valida una stringa vuota e rifiuta http', () => {
        expect(checkImageUrl('', 'article').ok).toBe(true);
        expect(checkImageUrl('http://images.unsplash.com/x', 'article').ok).toBe(false);
    });

    it('safeImageSrc restituisce null per URL non mostrabili', () => {
        expect(safeImageSrc('https://unsplash.com/it/foto/xyz', 'article')).toBeNull();
        expect(safeImageSrc(null, 'article')).toBeNull();
    });
});

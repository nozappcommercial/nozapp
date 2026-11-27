import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Registra una lettura di un articolo in `article_analytics`.
 * Una sola riga per utente/articolo/giorno (indice unico article_id, user_id, viewed_on
 * creato dalla migrazione 20261126000100). Scrive con la service role, lato server,
 * perché le policy RLS consentono l'accesso alla tabella solo ai ruoli admin.
 * Non lancia mai: un errore di tracciamento non deve rompere la pagina.
 * Attivo solo con NODE_ENV=production (deploy Vercel o `next start`).
 */
export async function trackArticleView(articleId: string, userId: string): Promise<void> {
    // Solo in produzione: le visite in sviluppo locale (collegato al DB reale) non vanno contate
    if (process.env.NODE_ENV !== 'production') return;
    try {
        const admin = createAdminClient();
        const viewedOn = new Date().toISOString().slice(0, 10); // giorno UTC

        const { error } = await admin
            .from('article_analytics')
            .upsert(
                { article_id: articleId, user_id: userId, viewed_on: viewedOn },
                { onConflict: 'article_id,user_id,viewed_on', ignoreDuplicates: true }
            );

        if (!error) return;

        // 42P10: indice unico assente (es. migrazione non ancora applicata) → deduplica manuale
        if (error.code === '42P10') {
            const { data: existing } = await admin
                .from('article_analytics')
                .select('id')
                .eq('article_id', articleId)
                .eq('user_id', userId)
                .eq('viewed_on', viewedOn)
                .limit(1);
            if (existing && existing.length > 0) return;
            const { error: insertError } = await admin
                .from('article_analytics')
                .insert({ article_id: articleId, user_id: userId, viewed_on: viewedOn });
            if (insertError) console.error('[ArticleAnalytics] Insert failed:', insertError.message);
            return;
        }

        console.error('[ArticleAnalytics] Tracking failed:', error.message);
    } catch (err) {
        console.error('[ArticleAnalytics] Tracking error:', err instanceof Error ? err.message : err);
    }
}

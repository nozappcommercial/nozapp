'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { checkImageUrl } from '@/lib/image-hosts';
import { createAdminClient } from '@/lib/supabase/admin';

type WithAuthor = { author_id?: string | null; author?: { display_name: string | null } | null };

/** Articolo nelle liste pubbliche (home, archivio) */
export interface ArticleSummary extends WithAuthor {
    id: string;
    title: string;
    slug: string;
    excerpt: string | null;
    cover_image: string | null;
    published_at: string | null;
    expires_at?: string | null;
}

/** Articolo completo (pagina /redazione/[slug]) */
export interface ArticleDetail extends ArticleSummary {
    content: string;
    status: 'draft' | 'published';
}

/**
 * Le policy RLS di `users` permettono a un utente di leggere solo la propria riga:
 * sul sito la join `author:users(display_name)` arriva vuota e la firma ricadeva su
 * "Redazione", mentre nell'admin compariva il nome reale. Qui il nome pubblico
 * dell'autore (solo display_name) viene letto con la service role, così sito e admin
 * mostrano la stessa firma (vedi getAuthorName in src/lib/author.ts).
 */
async function attachAuthorNames<T extends WithAuthor>(articles: T[]): Promise<T[]> {
    const ids = Array.from(new Set(articles.map(a => a.author_id).filter((id): id is string => !!id)));
    if (ids.length === 0) return articles;
    try {
        const admin = createAdminClient();
        const { data } = await admin.from('users').select('id, display_name').in('id', ids);
        const names = new Map((data || []).map(u => [u.id as string, u.display_name as string | null]));
        return articles.map(a => ({
            ...a,
            author: { display_name: (a.author_id && names.get(a.author_id)) || a.author?.display_name || null },
        }));
    } catch {
        return articles;
    }
}

// Helper to check if user is admin
async function checkAdmin() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) return false;

    const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

    return profile?.role === 'admin' || profile?.role === 'redattore';
}

const ArticleSchema = z.object({
    id: z.string().uuid().optional(),
    title: z.string().min(1, 'Il titolo è obbligatorio'),
    slug: z.string().min(1, 'Lo slug è obbligatorio').regex(/^[a-z0-9-]+$/, 'Slug non valido'),
    content: z.string().min(1, 'Il contenuto è obbligatorio'),
    excerpt: z.string().optional(),
    cover_image: z.string()
        .superRefine((v, ctx) => {
            const res = checkImageUrl(v, 'article');
            if (!res.ok) ctx.addIssue({ code: 'custom', message: res.error || 'URL immagine non valido' });
        })
        .optional(),
    status: z.enum(['draft', 'published']),
    published_at: z.string().optional(),
    expires_at: z.string().optional().nullable(),
    /** Film citati nell'articolo (article_films), in ordine */
    film_ids: z.array(z.number().int().positive()).max(30).optional(),
});

export async function upsertArticle(formData: z.infer<typeof ArticleSchema>) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const parsed = ArticleSchema.safeParse(formData);
    if (!parsed.success) {
        throw new Error(parsed.error.issues.map(i => i.message).join(' · '));
    }
    const validatedData = parsed.data;
    const supabase = await createClient();
    
    const { data: { user } } = await supabase.auth.getUser();

    const articleData = {
        title: validatedData.title,
        slug: validatedData.slug,
        content: validatedData.content,
        excerpt: validatedData.excerpt || null,
        cover_image: validatedData.cover_image || null,
        status: validatedData.status,
        author_id: user?.id,
        published_at: validatedData.published_at || new Date().toISOString(),
        expires_at: validatedData.expires_at || null,
    };

    let error;
    let articleId = validatedData.id;
    if (validatedData.id) {
        const { error: updateError } = await supabase
            .from('articles')
            .update(articleData)
            .eq('id', validatedData.id);
        error = updateError;
    } else {
        const { data: inserted, error: insertError } = await supabase
            .from('articles')
            .insert(articleData)
            .select('id')
            .single();
        error = insertError;
        articleId = inserted?.id;
    }

    if (error) {
        console.error('Error upserting article:', error);
        throw new Error('Errore durante il salvataggio dell\'articolo');
    }

    // Film citati: si sostituisce l'elenco. Prima della migrazione article_films la
    // tabella non esiste: l'articolo resta salvato e l'elenco viene ignorato.
    let filmsWarning: string | null = null;
    if (articleId && validatedData.film_ids) {
        filmsWarning = await saveArticleFilms(articleId, validatedData.film_ids);
    }

    revalidatePath('/admin/redazione');
    revalidatePath('/redazione');
    revalidatePath('/sphere'); // Because of EditorialSection
    return { success: true, warning: filmsWarning };
}

async function saveArticleFilms(articleId: string, filmIds: number[]): Promise<string | null> {
    const supabase = await createClient();
    const ids = Array.from(new Set(filmIds));
    const { error: delErr } = await supabase.from('article_films').delete().eq('article_id', articleId);
    if (delErr) {
        console.error('article_films non aggiornata', delErr.code, delErr.message);
        return 'Articolo salvato, ma i film citati non sono stati salvati (migrazione article_films non applicata?).';
    }
    if (ids.length === 0) return null;
    const { error: insErr } = await supabase
        .from('article_films')
        .insert(ids.map((film_id, position) => ({ article_id: articleId, film_id, position })));
    if (insErr) {
        console.error('article_films non aggiornata', insErr.code, insErr.message);
        return 'Articolo salvato, ma i film citati non sono stati salvati.';
    }
    return null;
}

export interface CitedFilm {
    id: number;
    title: string;
    year: number | null;
    director: string | null;
    poster_url: string | null;
}

/**
 * Film citati in un articolo, in ordine. Usa le RLS dell'utente: per un articolo non
 * visibile restituisce un elenco vuoto; [] anche prima della migrazione.
 */
export async function getArticleFilms(articleId: string): Promise<CitedFilm[]> {
    const supabase = await createClient();
    const { data, error } = await supabase
        .from('article_films')
        .select('position, films(id, title, year, director, poster_url)')
        .eq('article_id', articleId)
        .order('position');
    if (error) return [];
    return (data || [])
        .map(r => (Array.isArray(r.films) ? r.films[0] : r.films) as CitedFilm | null)
        .filter((f): f is CitedFilm => !!f);
}

export async function deleteArticle(id: string) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { error } = await supabase
        .from('articles')
        .delete()
        .eq('id', id);

    if (error) {
        console.error('Error deleting article:', error);
        throw new Error('Errore durante l\'eliminazione dell\'articolo');
    }

    revalidatePath('/admin/redazione');
    revalidatePath('/redazione');
    revalidatePath('/sphere');
    return { success: true };
}

export async function getArticlesAdmin() {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('articles')
        .select(`
            *,
            author:users(display_name)
        `)
        .order('published_at', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching articles admin:', error);
        return [];
    }

    return data;
}

export async function getArticleById(id: string) {
    const isAdmin = await checkAdmin();
    if (!isAdmin) throw new Error('Non autorizzato');

    const supabase = await createClient();
    const { data, error } = await supabase
        .from('articles')
        .select('*')
        .eq('id', id)
        .single();

    if (error) {
        console.error('Error fetching article by id:', error);
        return null;
    }

    return data;
}

export async function getPublishedArticles(): Promise<ArticleSummary[]> {
    const supabase = await createClient();
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
        .from('articles')
        .select(`
            id, title, slug, excerpt, cover_image, published_at, author_id,
            author:users(display_name)
        `)
        .eq('status', 'published')
        .lte('published_at', now)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order('published_at', { ascending: false });

    if (error) {
        console.error('Error fetching published articles:', error);
        return [];
    }

    return attachAuthorNames((data || []) as unknown as ArticleSummary[]);
}

export async function getArticleBySlug(slug: string): Promise<ArticleDetail | null> {
    const supabase = await createClient();
    const now = new Date().toISOString();

    // First, check if the current user is an admin
    const { data: { user } } = await supabase.auth.getUser();
    let isAdmin = false;
    if (user) {
        const { data: profile } = await supabase
            .from('users')
            .select('role')
            .eq('id', user.id)
            .single();
        isAdmin = profile?.role === 'admin' || profile?.role === 'redattore';
    }

    let query = supabase
        .from('articles')
        .select(`
            *,
            author:users(display_name)
        `)
        .eq('slug', slug);

    // If NOT admin, apply publication filters
    if (!isAdmin) {
        query = query
            .eq('status', 'published')
            .lte('published_at', now)
            .or(`expires_at.is.null,expires_at.gt.${now}`);
    }

    const { data, error } = await query.single();

    if (error) {
        if (error.code !== 'PGRST116') { // Ignore "no rows found" console error
            console.error('Error fetching article by slug:', error);
        }
        return null;
    }

    const [withAuthor] = await attachAuthorNames([data as unknown as ArticleDetail]);
    return withAuthor;
}

/**
 * Fetch non-scheduled articles for the archive (includes expired)
 */
export async function getArchivedArticles(): Promise<ArticleSummary[]> {
    const supabase = await createClient();
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
        .from('articles')
        .select(`
            id, title, slug, excerpt, cover_image, published_at, expires_at, author_id,
            author:users(display_name)
        `)
        .eq('status', 'published')
        .lte('published_at', now)
        .order('published_at', { ascending: false });

    if (error) {
        console.error('Error fetching archived articles:', error);
        return [];
    }

    return attachAuthorNames((data || []) as unknown as ArticleSummary[]);
}

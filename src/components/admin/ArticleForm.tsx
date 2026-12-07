'use client';

import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Save, X, Loader2, Link as LinkIcon, Type, FileText, Image as ImageIcon, Trash2 } from 'lucide-react';
import { upsertArticle, deleteArticle } from '@/app/actions/editorial';
import { slugify } from '@/lib/slug';
import type { Database } from '@/types/supabase';
import { checkImageUrl, IMAGE_URL_EXAMPLES } from '@/lib/image-hosts';
import { getErrorMessage } from '@/lib/utils';
import ArticleFilmsPicker from './ArticleFilmsPicker';
import type { EdgeFilm } from '@/app/actions/editorial_edges';

type EditorView = 'write' | 'preview' | 'split';

const noopSubscribe = () => () => {};

interface ArticleFormProps {
    initialData?: Partial<Database['public']['Tables']['articles']['Row']>;
    isEditing?: boolean;
    /** Film citati già collegati (article_films) */
    initialFilms?: EdgeFilm[];
}

export default function ArticleForm({ initialData, isEditing = false, initialFilms = [] }: ArticleFormProps) {
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [formData, setFormData] = useState({
        id: initialData?.id,
        title: initialData?.title || '',
        slug: initialData?.slug || '',
        content: initialData?.content || '',
        excerpt: initialData?.excerpt || '',
        cover_image: initialData?.cover_image || '',
        status: initialData?.status || 'draft',
        published_at: initialData?.published_at ? new Date(initialData.published_at).toISOString().slice(0, 16) : new Date().toISOString().slice(0, 16),
        expires_at: initialData?.expires_at ? new Date(initialData.expires_at).toISOString().slice(0, 16) : '',
    });

    // Lo slug segue il titolo finché l'utente non lo modifica a mano.
    // In modifica non viene mai rigenerato: gli slug già pubblicati restano invariati (D5).
    const [slugTouched, setSlugTouched] = useState<boolean>(isEditing || !!initialData?.slug);
    const [editorView, setEditorView] = useState<EditorView>('write');
    const [coverLoadError, setCoverLoadError] = useState(false);
    const [films, setFilms] = useState<EdgeFilm[]>(initialFilms);

    // Titolo su più righe: il campo cresce con il testo, così i titoli lunghi si leggono per intero
    const titleRef = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        const el = titleRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
    }, [formData.title]);
    // Prefisso URL reale: NEXT_PUBLIC_SITE_URL se impostata, altrimenti il dominio corrente
    const siteOrigin = useSyncExternalStore(
        noopSubscribe,
        () => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin,
        () => process.env.NEXT_PUBLIC_SITE_URL || ''
    );

    const coverCheck = checkImageUrl(formData.cover_image, 'article');

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;

        if (name === 'slug') {
            setSlugTouched(true);
            setFormData(prev => ({ ...prev, slug: value }));
            return;
        }

        if (name === 'cover_image') setCoverLoadError(false);

        setFormData(prev => {
            const next = { ...prev, [name]: value };
            if (name === 'title' && !slugTouched) next.slug = slugify(value);
            return next;
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!coverCheck.ok) {
            setError(`Immagine di copertina: ${coverCheck.error}`);
            return;
        }

        setIsLoading(true);

        try {
            const res = await upsertArticle({
                ...formData,
                published_at: new Date(formData.published_at).toISOString(),
                expires_at: formData.expires_at ? new Date(formData.expires_at).toISOString() : null,
                status: formData.status as 'draft' | 'published',
                film_ids: films.map(f => f.id),
            });
            if (res.warning) {
                // Articolo salvato, film citati no: lo si dice invece di uscire in silenzio
                setError(res.warning);
                setIsLoading(false);
                return;
            }
            router.push('/admin/redazione');
            router.refresh();
        } catch (err: unknown) {
            setError(getErrorMessage(err) || 'Errore durante il salvataggio');
            setIsLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm('Sei sicuro di voler eliminare questo articolo?')) return;

        if (!formData.id) return;
        setIsDeleting(true);
        try {
            await deleteArticle(formData.id);
            router.push('/admin/redazione');
            router.refresh();
        } catch (err: unknown) {
            setError(getErrorMessage(err) || 'Errore durante l\'eliminazione');
            setIsDeleting(false);
        }
    };

    return (
        <>
            <style>{`
                input[type="datetime-local"] {
                    width: 100%;
                    -webkit-appearance: none;
                    min-width: 0;
                }
                input[type="datetime-local"]::-webkit-datetime-edit {
                    padding: 0;
                }
                input[type="datetime-local"]::-webkit-calendar-picker-indicator {
                    flex-shrink: 0;
                }
            `}</style>
            <form onSubmit={handleSubmit} className="space-y-12 animate-in fade-in duration-700 pb-20">
            {error && (
                <div className="p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-sm font-fragment">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                {/* Main Content Areas */}
                <div className="lg:col-span-2 space-y-8 min-w-0">
                    {/* Title */}
                    <div className="space-y-2">
                        <label htmlFor="article-title" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                            <Type size={12} /> Titolo dell’Articolo
                        </label>
                        <textarea
                            ref={titleRef}
                            id="article-title"
                            name="title"
                            rows={1}
                            value={formData.title}
                            // Il titolo resta di una riga logica: niente a capo, nemmeno incollando
                            onChange={e => {
                                e.target.value = e.target.value.replace(/[\r\n]+/g, ' ');
                                handleChange(e);
                            }}
                            onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }}
                            required
                            placeholder="Sinfonie silenziose: il colore nel cinema di..."
                            className="w-full bg-transparent border-none text-4xl md:text-5xl font-light leading-tight placeholder:opacity-20 focus:ring-0 p-0 outline-none resize-none overflow-hidden"
                        />
                    </div>

                    {/* Slug */}
                    <div className="space-y-2">
                        <label htmlFor="article-slug" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                            <LinkIcon size={12} /> Slug (URL)
                        </label>
                        {/* Su schermi stretti il prefisso va sopra: in riga lasciava allo slug poche lettere */}
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 text-[var(--gold)] font-fragment text-sm">
                            <span className="shrink-0 text-xs sm:text-sm break-all">{siteOrigin.replace(/^https?:\/\//, '')}/redazione/</span>
                            <input
                                id="article-slug"
                                type="text"
                                name="slug"
                                value={formData.slug}
                                onChange={handleChange}
                                required
                                placeholder="titolo-articolo"
                                className="flex-1 min-w-0 w-full bg-white/50 px-2 py-1.5 sm:py-0.5 rounded border border-black/5 focus:outline-none focus:border-[var(--gold)]/30"
                            />
                        </div>
                    </div>

                    {/* Excerpt */}
                    <div className="space-y-2">
                        <label htmlFor="article-excerpt" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                            <FileText size={12} /> Sommario (Estratto)
                        </label>
                        <textarea
                            id="article-excerpt"
                            name="excerpt"
                            value={formData.excerpt}
                            onChange={handleChange}
                            rows={3}
                            placeholder="Breve introduzione che apparirà nella card della home..."
                            className="w-full bg-white/40 border border-black/5 rounded-xl p-4 text-sm font-fragment leading-relaxed focus:bg-white/80 transition-all outline-none"
                        />
                    </div>

                    {/* Content */}
                    <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <label htmlFor="article-content" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                <FileText size={12} /> Contenuto (Markdown supportato)
                            </label>
                            <div role="tablist" aria-label="Vista editor" className="flex gap-1 rounded-full bg-black/5 p-1 font-fragment text-[10px] uppercase tracking-widest">
                                {([
                                    { id: 'write', label: 'Scrivi' },
                                    { id: 'preview', label: 'Anteprima' },
                                    { id: 'split', label: 'Affiancata' },
                                ] as { id: EditorView; label: string }[]).map(tab => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={editorView === tab.id}
                                        onClick={() => setEditorView(tab.id)}
                                        className={`rounded-full px-3 py-1 transition-colors ${editorView === tab.id ? 'bg-white text-black shadow-sm' : 'text-black/50 hover:text-black'} ${tab.id === 'split' ? 'hidden lg:inline-block' : ''}`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className={editorView === 'split' ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : ''}>
                            <textarea
                                id="article-content"
                                name="content"
                                value={formData.content}
                                onChange={handleChange}
                                required
                                rows={20}
                                placeholder="Scrivi qui il tuo articolo..."
                                className={`w-full bg-white/40 border border-black/5 rounded-xl p-6 text-lg leading-relaxed focus:bg-white/80 transition-all outline-none font-serif min-h-[500px] ${editorView === 'preview' ? 'hidden' : ''}`}
                            />
                            {editorView !== 'write' && (
                                <div className="min-h-[500px] overflow-auto rounded-xl border border-black/5 bg-white/70 p-6 prose prose-stone max-w-none font-serif">
                                    {formData.content.trim() ? (
                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{formData.content}</ReactMarkdown>
                                    ) : (
                                        <p className="font-fragment text-xs uppercase tracking-widest opacity-40">Nessun contenuto da mostrare.</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Sidebar / Settings */}
                <div className="space-y-8 min-w-0">
                    <div className="bg-white/60 p-6 rounded-2xl ring-1 ring-black/5 space-y-6 sticky top-24">
                        {/* Status */}
                        <div className="space-y-2">
                            <label className="font-fragment text-[10px] uppercase tracking-widest opacity-40 block">Stato Pubblicazione</label>
                            <select
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                className="w-full bg-white border border-black/5 rounded-lg px-4 py-2 text-sm outline-none"
                            >
                                <option value="draft">Bozza</option>
                                <option value="published">Pubblicato</option>
                            </select>
                        </div>

                        {/* Programmazione */}
                        <div className="space-y-2">
                            <label className="font-fragment text-[10px] uppercase tracking-widest opacity-40 block">Programmazione</label>
                            <input
                                type="datetime-local"
                                name="published_at"
                                value={formData.published_at}
                                onChange={handleChange}
                                className="w-full max-w-full min-w-0 bg-white border border-black/5 rounded-lg px-2 py-2 text-[13px] outline-none font-fragment"
                            />
                        </div>

                        {/* Scadenza */}
                        <div className="space-y-2">
                            <label className="font-fragment text-[10px] uppercase tracking-widest opacity-40 block">Scadenza (Opzionale)</label>
                            <input
                                type="datetime-local"
                                name="expires_at"
                                value={formData.expires_at}
                                onChange={handleChange}
                                className="w-full max-w-full min-w-0 bg-white border border-black/5 rounded-lg px-2 py-2 text-[13px] outline-none font-fragment"
                            />
                        </div>

                        <hr className="border-black/5" />

                        <ArticleFilmsPicker value={films} onChange={setFilms} />

                        <hr className="border-black/5" />

                        {/* Cover Image */}
                        <div className="space-y-2">
                            <label htmlFor="article-cover" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                <ImageIcon size={12} /> URL Immagine Copertina
                            </label>
                            <input
                                id="article-cover"
                                type="url"
                                name="cover_image"
                                value={formData.cover_image}
                                onChange={handleChange}
                                placeholder={IMAGE_URL_EXAMPLES.article}
                                aria-invalid={!coverCheck.ok}
                                aria-describedby="article-cover-help"
                                className={`w-full bg-white border rounded-lg px-4 py-2 text-[11px] font-fragment outline-none ${coverCheck.ok ? 'border-black/5' : 'border-red-300'}`}
                            />
                            <p id="article-cover-help" className={`text-[10px] font-fragment leading-relaxed ${coverCheck.ok ? 'opacity-40' : 'text-red-600'}`}>
                                {coverCheck.ok
                                    ? 'URL diretto di un\'immagine su images.unsplash.com o Supabase Storage.'
                                    : coverCheck.error}
                            </p>
                            {formData.cover_image && coverCheck.ok && (
                                <div className="mt-2 aspect-video rounded-lg overflow-hidden ring-1 ring-black/5 bg-black/5 flex items-center justify-center">
                                    {coverLoadError ? (
                                        <p className="px-4 text-center text-[10px] font-fragment uppercase tracking-widest text-red-600">
                                            Impossibile caricare l&apos;immagine: controlla che l&apos;URL punti a un file immagine.
                                        </p>
                                    ) : (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={formData.cover_image}
                                            alt="Anteprima copertina"
                                            className="w-full h-full object-cover"
                                            onError={() => setCoverLoadError(true)}
                                        />
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Actions */}
                        <div className="pt-4 flex flex-col gap-3">
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-[#1a1a1a] text-white rounded-full hover:bg-black transition-all disabled:opacity-50"
                            >
                                {isLoading ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                                {isEditing ? 'Salva Modifiche' : 'Crea Articolo'}
                            </button>

                            <button
                                type="button"
                                onClick={() => router.back()}
                                className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-black/5 text-black/60 rounded-full hover:bg-black/10 transition-all text-sm"
                            >
                                <X size={16} /> Annulla
                            </button>

                            {isEditing && (
                                <button
                                    type="button"
                                    onClick={handleDelete}
                                    disabled={isDeleting}
                                    className="w-full flex items-center justify-center gap-2 px-6 py-3 text-red-600/60 hover:text-red-600 hover:bg-red-50 rounded-full transition-all text-sm mt-4"
                                >
                                    {isDeleting ? <Loader2 className="animate-spin" size={16} /> : <Trash2 size={16} />}
                                    Elimina Articolo
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </form>
    </>
    );
}
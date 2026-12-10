'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Save, X, Loader2, Calendar, Link as LinkIcon, Type, Clapperboard, Image as ImageIcon, Trash2, Tag } from 'lucide-react';
import { upsertCinemaMovie, deleteCinemaMovie, getTmdbMovieForForm, CinemaMovieFormData, type TmdbSearchHit } from '@/app/actions/cinema';
import TmdbMoviePicker from '@/components/admin/TmdbMoviePicker';
import { checkImageUrl, IMAGE_URL_EXAMPLES } from '@/lib/image-hosts';
import type { Database } from '@/types/supabase';
import { getErrorMessage } from '@/lib/utils';

interface CinemaFormProps {
    initialData?: Partial<Database['public']['Tables']['cinema_movies']['Row']>;
    isEditing?: boolean;
}

export default function CinemaForm({ initialData, isEditing = false }: CinemaFormProps) {
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Inizializzazione lazy: Date.now() calcolato una sola volta, non a ogni render
    const [formData, setFormData] = useState(() => ({
        id: initialData?.id,
        title: initialData?.title || '',
        director: initialData?.director || '',
        year: initialData?.year || new Date().getFullYear(),
        poster_url: initialData?.poster_url || '',
        themes: initialData?.themes?.join(', ') || '',
        expires_at: initialData?.expires_at ? new Date(initialData.expires_at).toISOString().slice(0, 16) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16), // Default 30 days
    }));

    const [posterLoadError, setPosterLoadError] = useState(false);

    // Collegamento a TMDB: id del film scelto con la ricerca (null = inserito a mano)
    const [tmdbId, setTmdbId] = useState<number | null>(initialData?.tmdb_id ?? null);
    const [linking, setLinking] = useState(false);

    const handleTmdbPick = async (hit: TmdbSearchHit) => {
        setLinking(true);
        setError(null);
        try {
            const movie = await getTmdbMovieForForm(hit.tmdbId);
            if (!movie) {
                setError('Film non trovato su TMDB');
                return;
            }
            setTmdbId(movie.tmdbId);
            setPosterLoadError(false);
            setFormData(prev => ({
                ...prev,
                title: movie.title,
                // Se TMDB non conosce regista o anno si tiene quello già scritto
                director: movie.director || prev.director,
                year: movie.year ?? prev.year,
                poster_url: movie.posterUrl ?? prev.poster_url,
            }));
        } catch (e) {
            setError(getErrorMessage(e) || 'Dati TMDB non disponibili');
        } finally {
            setLinking(false);
        }
    };
    const posterCheck = checkImageUrl(formData.poster_url, 'cinema');

    // Titolo su più righe: il campo cresce con il testo (su iPhone i titoli lunghi venivano tagliati)
    const titleRef = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        const el = titleRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
    }, [formData.title]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'poster_url') setPosterLoadError(false);
        setFormData(prev => ({ 
            ...prev, 
            [name]: name === 'year' ? parseInt(value) || 0 : value 
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (!posterCheck.ok) {
            setError(`Poster: ${posterCheck.error}`);
            return;
        }

        setIsLoading(true);

        try {
            const themesArray = formData.themes.split(',').map((t: string) => t.trim()).filter((t: string) => t !== '');
            
            await upsertCinemaMovie({
                ...formData,
                // Mandato solo se c'è qualcosa da salvare o da scollegare (prima della migrazione initialData non ha tmdb_id)
                tmdb_id: tmdbId ?? (initialData && 'tmdb_id' in initialData ? null : undefined),
                themes: themesArray,
                expires_at: new Date(formData.expires_at).toISOString(),
            } as CinemaMovieFormData);

            router.push('/admin/cinema');
            router.refresh();
        } catch (err: unknown) {
            setError(getErrorMessage(err) || 'Errore durante il salvataggio');
            setIsLoading(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm('Sei sicuro di voler rimuovere questo film?')) return;
        
        if (!formData.id) return;
        setIsDeleting(true);
        try {
            await deleteCinemaMovie(formData.id);
            router.push('/admin/cinema');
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
                    <div className="lg:col-span-2 space-y-8">
                        <div className="space-y-3">
                            <TmdbMoviePicker onPick={handleTmdbPick} disabled={linking || isLoading} />
                            {linking && (
                                <p className="flex items-center gap-2 text-xs opacity-60">
                                    <Loader2 size={12} className="animate-spin" /> Compilo i campi da TMDB…
                                </p>
                            )}
                            {tmdbId && !linking && (
                                <div className="flex flex-wrap items-center gap-3 text-xs">
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 px-3 py-1 font-fragment uppercase tracking-widest text-[9px]">
                                        Collegato a TMDB
                                    </span>
                                    <a
                                        href={`https://www.themoviedb.org/movie/${tmdbId}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="underline underline-offset-2 opacity-60 hover:opacity-100"
                                    >
                                        Scheda #{tmdbId}
                                    </a>
                                    <button type="button" onClick={() => setTmdbId(null)} className="underline underline-offset-2 opacity-60 hover:opacity-100">
                                        Scollega
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label htmlFor="cinema-title" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                <Clapperboard size={12} /> Titolo del Film
                            </label>
                            <textarea
                                ref={titleRef}
                                id="cinema-title"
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
                                placeholder="Il Ragazzo e l'Airone"
                                className="w-full bg-transparent border-none text-4xl md:text-5xl font-light leading-tight placeholder:opacity-20 focus:ring-0 p-0 outline-none resize-none overflow-hidden"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-2">
                                <label className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                    <Type size={12} /> Regista
                                </label>
                                <input
                                    type="text"
                                    name="director"
                                    value={formData.director}
                                    onChange={handleChange}
                                    required
                                    placeholder="Hayao Miyazaki"
                                    className="w-full bg-white/40 border border-black/5 rounded-xl p-4 text-sm font-fragment focus:bg-white/80 transition-all outline-none"
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                    <Calendar size={12} /> Anno di Produzione
                                </label>
                                <input
                                    type="number"
                                    name="year"
                                    value={formData.year}
                                    onChange={handleChange}
                                    required
                                    min="1880"
                                    max="2100"
                                    className="w-full bg-white/40 border border-black/5 rounded-xl p-4 text-sm font-fragment focus:bg-white/80 transition-all outline-none"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                <Tag size={12} /> Temi / Tag (separati da virgola)
                            </label>
                            <input
                                type="text"
                                name="themes"
                                value={formData.themes}
                                onChange={handleChange}
                                placeholder="Animazione, Avventura, Onirico"
                                className="w-full bg-white/40 border border-black/5 rounded-xl p-4 text-sm font-fragment focus:bg-white/80 transition-all outline-none"
                            />
                        </div>

                        <div className="p-6 bg-[var(--gold-dim)]/5 rounded-2xl border border-[var(--gold-dim)]/20 space-y-4">
                            <div className="flex items-center gap-3">
                                <Calendar className="text-[var(--gold)]" size={20} />
                                <div>
                                    <h4 className="text-sm font-medium">Scadenza Automatica</h4>
                                    <p className="text-[11px] opacity-40 italic">Il film verrà rimosso automaticamente dal carosello pubblico a questa data.</p>
                                </div>
                            </div>
                            <input
                                type="datetime-local"
                                name="expires_at"
                                value={formData.expires_at}
                                onChange={handleChange}
                                required
                                className="w-full max-w-full bg-white border border-black/5 rounded-lg px-2 md:px-4 py-2 text-[13px] md:text-sm outline-none font-fragment min-w-0"
                            />
                        </div>
                    </div>

                    <div className="space-y-8">
                        <div className="bg-white/60 p-6 rounded-2xl ring-1 ring-black/5 space-y-6 sticky top-24">
                            <div className="space-y-4">
                                <label htmlFor="cinema-poster" className="flex items-center gap-2 font-fragment text-[10px] uppercase tracking-widest opacity-40">
                                    <ImageIcon size={12} /> URL Poster (Verticale)
                                </label>
                                <input
                                    id="cinema-poster"
                                    type="url"
                                    name="poster_url"
                                    value={formData.poster_url}
                                    onChange={handleChange}
                                    placeholder={IMAGE_URL_EXAMPLES.cinema}
                                    aria-invalid={!posterCheck.ok}
                                    aria-describedby="cinema-poster-help"
                                    className={`w-full bg-white border rounded-lg px-4 py-2 text-[11px] font-fragment outline-none ${posterCheck.ok ? 'border-black/5' : 'border-red-300'}`}
                                />
                                <p id="cinema-poster-help" className={`text-[10px] font-fragment leading-relaxed ${posterCheck.ok ? 'opacity-40' : 'text-red-600'}`}>
                                    {posterCheck.ok
                                        ? 'URL diretto del poster, es. image.tmdb.org/t/p/w500/… o Supabase Storage.'
                                        : posterCheck.error}
                                </p>
                                {formData.poster_url && posterCheck.ok ? (
                                    <div className="aspect-[2/3] rounded-lg overflow-hidden ring-1 ring-black/5 bg-black/5 flex items-center justify-center">
                                        {posterLoadError ? (
                                            <p className="px-4 text-center text-[10px] font-fragment uppercase tracking-widest text-red-600">
                                                Impossibile caricare l&apos;immagine: controlla che l&apos;URL punti a un file immagine.
                                            </p>
                                        ) : (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img src={formData.poster_url} alt="Anteprima poster" className="w-full h-full object-cover" onError={() => setPosterLoadError(true)} />
                                        )}
                                    </div>
                                ) : formData.poster_url ? (
                                    <div className="aspect-[2/3] rounded-lg border-2 border-dashed border-red-200 flex items-center justify-center px-4 text-center text-[10px] font-fragment uppercase tracking-widest text-red-600">
                                        URL non valido: anteprima non disponibile
                                    </div>
                                ) : (
                                    <div className="aspect-[2/3] rounded-lg border-2 border-dashed border-black/5 flex items-center justify-center text-black/10">
                                        <ImageIcon size={40} strokeWidth={1} />
                                    </div>
                                )}
                            </div>

                            <div className="pt-4 flex flex-col gap-3">
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-[#1a1a1a] text-white rounded-full hover:bg-black transition-all disabled:opacity-50"
                                >
                                    {isLoading ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                                    {isEditing ? 'Salva Modifiche' : 'Aggiungi film'}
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
                                        Rimuovi film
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

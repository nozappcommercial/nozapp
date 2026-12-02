'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { ExternalLink, LocateFixed, MapPin, Navigation, Search } from 'lucide-react';
import {
    DEFAULT_RADIUS_KM, findNearby, formatDistance, isValidLatLng, mapsUrl, recommendCinema, roundCoord,
    type DirectoryCinema, type LatLng, type NearbyCinema,
} from '@/lib/cinema/geo';
import { ITALIAN_CITIES } from '@/lib/cinema/cities';

/**
 * TROVA UN CINEMA VICINO
 * ----------------------
 * Privacy: la posizione viene chiesta solo al click (consenso esplicito), arrotondata
 * a ~1 km e tenuta solo in memoria. Il server riceve soltanto la richiesta dell'elenco
 * completo delle sale (senza parametri): le distanze si calcolano qui, nel browser.
 *
 * Ripieghi: posizione negata/non disponibile → scelta della città; nessuna sala nel
 * raggio → raggio allargato fino a 50 km; elenco non disponibile → messaggio e lista nazionale.
 */

/** Esito dell'ultima richiesta di posizione; i risultati già mostrati (es. per città) restano */
type GeoError = 'denied' | 'unavailable' | null;

type Origin = LatLng & { label: string; kind: 'device' | 'city' };

const RADII = [5, 15, 30, 50] as const;
const MAX_LIST = 12;

interface DirectoryResponse {
    cinemas: DirectoryCinema[];
    available: boolean;
}

export default function CinemaFinder() {
    const [locating, setLocating] = useState(false);
    const [geoError, setGeoError] = useState<GeoError>(null);
    const [origin, setOrigin] = useState<Origin | null>(null);
    const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_RADIUS_KM);
    const [directory, setDirectory] = useState<DirectoryCinema[] | null>(null);
    const [directoryError, setDirectoryError] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [city, setCity] = useState('');
    const directoryPromise = useRef<Promise<DirectoryCinema[] | null> | null>(null);
    const resultsRef = useRef<HTMLDivElement>(null);

    /** Scarica una sola volta l'elenco delle sale (nessun parametro: il server non sa dove sei) */
    const loadDirectory = useCallback(() => {
        if (!directoryPromise.current) {
            directoryPromise.current = fetch('/api/cinema/directory')
                .then(r => (r.ok ? (r.json() as Promise<DirectoryResponse>) : Promise.reject(new Error(String(r.status)))))
                .then(data => {
                    setDirectory(data.cinemas);
                    setDirectoryError(!data.available);
                    return data.cinemas;
                })
                .catch(() => {
                    directoryPromise.current = null; // si potrà riprovare
                    setDirectoryError(true);
                    return null;
                });
        }
        return directoryPromise.current;
    }, []);

    const showResults = useCallback((next: Origin) => {
        setOrigin(next);
        setSelectedId(null);
        setGeoError(null);
        requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }, []);

    const locate = useCallback(() => {
        if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
            setGeoError('unavailable');
            return;
        }
        setLocating(true);
        setGeoError(null);
        void loadDirectory();
        navigator.geolocation.getCurrentPosition(
            pos => {
                setLocating(false);
                const p = { lat: roundCoord(pos.coords.latitude), lng: roundCoord(pos.coords.longitude) };
                if (!isValidLatLng(p)) {
                    setGeoError('unavailable');
                    return;
                }
                setCity('');
                showResults({ ...p, label: 'la tua posizione', kind: 'device' });
            },
            err => {
                setLocating(false);
                setGeoError(err.code === err.PERMISSION_DENIED ? 'denied' : 'unavailable');
            },
            { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 },
        );
    }, [loadDirectory, showResults]);

    const chooseCity = useCallback((name: string) => {
        setCity(name);
        const c = ITALIAN_CITIES.find(x => x.name === name);
        if (!c) return;
        void loadDirectory();
        showResults({ lat: c.lat, lng: c.lng, label: c.name, kind: 'city' });
    }, [loadDirectory, showResults]);

    const search = useMemo(() => {
        if (!origin || !directory || directory.length === 0) return null;
        return findNearby(directory, origin, radiusKm);
    }, [origin, directory, radiusKm]);

    const recommended = useMemo(() => (search ? recommendCinema(search.results) : null), [search]);
    const featured: NearbyCinema | null = useMemo(() => {
        if (!search) return null;
        return search.results.find(r => r.cinema.id === selectedId) ?? recommended;
    }, [search, selectedId, recommended]);

    const loadingDirectory = origin !== null && directory === null && !directoryError;

    return (
        <section aria-labelledby="cinema-vicino-title" className="space-y-8">
            <div className="rounded-[28px] border border-black/10 bg-white/60 p-6 md:p-10 shadow-[0_10px_40px_rgba(0,0,0,0.04)]">
                <div className="flex items-center gap-3 text-[var(--gold)] mb-4">
                    <MapPin size={16} strokeWidth={1.5} />
                    <span className="font-fragment text-[10px] uppercase tracking-[0.3em]">Vicino a te</span>
                </div>
                <h2 id="cinema-vicino-title" className="text-4xl md:text-5xl font-light leading-none tracking-tight mb-4">
                    Trova un <em className="italic text-[var(--gold)]">cinema</em>
                </h2>
                <p className="text-xl md:text-2xl font-light opacity-70 max-w-2xl leading-snug mb-8">
                    Ti consigliamo la sala più vicina e le altre nel raggio che scegli.
                </p>

                <div className="flex flex-col md:flex-row md:items-center gap-4">
                    <button
                        type="button"
                        onClick={locate}
                        disabled={locating}
                        className="inline-flex items-center justify-center gap-3 rounded-full bg-[var(--ember)] text-white px-7 py-4 min-h-[52px] font-fragment text-[11px] uppercase tracking-[0.2em] hover:bg-[var(--ember)]/90 disabled:opacity-60 transition-colors"
                    >
                        <LocateFixed size={16} strokeWidth={1.5} aria-hidden />
                        {locating ? 'Cerco la posizione…' : 'Usa la mia posizione'}
                    </button>

                    <label className="flex items-center gap-3 font-fragment text-[10px] uppercase tracking-[0.2em] opacity-80">
                        <span className="shrink-0">oppure</span>
                        <select
                            value={city}
                            onChange={e => chooseCity(e.target.value)}
                            className="w-full md:w-64 min-h-[48px] rounded-full border border-black/15 bg-white/80 px-5 font-cormorant text-lg normal-case tracking-normal"
                            aria-label="Scegli una città"
                        >
                            <option value="">Scegli una città…</option>
                            {ITALIAN_CITIES.map(c => (
                                <option key={c.name} value={c.name}>{c.name}</option>
                            ))}
                        </select>
                    </label>
                </div>

                <p className="mt-6 text-base opacity-60 max-w-2xl leading-relaxed">
                    La posizione resta sul tuo dispositivo: la usiamo solo per calcolare le distanze,
                    non la inviamo ai nostri server e non la salviamo.
                </p>

                {geoError === 'denied' && (
                    <p role="status" className="mt-6 rounded-2xl bg-[var(--ember)]/5 border border-[var(--ember)]/15 px-5 py-4 text-lg">
                        Non hai concesso la posizione. Nessun problema: scegli una città qui sopra,
                        oppure guarda i film in sala in Italia più in basso.
                    </p>
                )}
                {geoError === 'unavailable' && (
                    <p role="status" className="mt-6 rounded-2xl bg-[var(--ember)]/5 border border-[var(--ember)]/15 px-5 py-4 text-lg">
                        Non riesco a determinare la posizione su questo dispositivo. Scegli una città qui sopra,
                        oppure guarda i film in sala in Italia più in basso.
                    </p>
                )}
            </div>

            <div ref={resultsRef} className="scroll-mt-8" aria-live="polite">
                {origin && (
                    <Results
                        origin={origin}
                        radiusKm={radiusKm}
                        onRadius={setRadiusKm}
                        loading={loadingDirectory}
                        directoryError={directoryError}
                        search={search}
                        featured={featured}
                        recommendedId={recommended?.cinema.id ?? null}
                        onSelect={setSelectedId}
                    />
                )}
            </div>
        </section>
    );
}

function Results({
    origin, radiusKm, onRadius, loading, directoryError, search, featured, recommendedId, onSelect,
}: {
    origin: Origin;
    radiusKm: number;
    onRadius: (r: number) => void;
    loading: boolean;
    directoryError: boolean;
    search: ReturnType<typeof findNearby> | null;
    featured: NearbyCinema | null;
    recommendedId: string | null;
    onSelect: (id: string) => void;
}) {
    const from = origin.kind === 'device' ? 'da te' : `dal centro di ${origin.label}`;

    if (loading) {
        return <p className="font-fragment text-[10px] uppercase tracking-[0.3em] opacity-60 py-6">Carico le sale…</p>;
    }
    if (directoryError || !search) {
        return (
            <p role="status" className="rounded-2xl border border-dashed border-black/15 px-6 py-8 text-xl font-light opacity-80">
                L’elenco delle sale non è disponibile in questo momento. Intanto trovi qui sotto i film in sala in Italia.
            </p>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Raggio di ricerca">
                <span className="font-fragment text-[10px] uppercase tracking-[0.25em] opacity-60 mr-1">Entro</span>
                {RADII.map(r => (
                    <button
                        key={r}
                        type="button"
                        onClick={() => onRadius(r)}
                        aria-pressed={radiusKm === r}
                        className={`min-h-[40px] min-w-[52px] sm:min-w-[64px] rounded-full border px-3 sm:px-4 font-fragment text-[11px] tracking-[0.1em] transition-colors ${
                            radiusKm === r
                                ? 'bg-[var(--text)] text-white border-[var(--text)]'
                                : 'border-black/15 hover:border-black/40'
                        }`}
                    >
                        {r} km
                    </button>
                ))}
            </div>

            {search.results.length === 0 ? (
                <p role="status" className="rounded-2xl border border-dashed border-black/15 px-6 py-8 text-xl font-light opacity-80">
                    Nessuna sala entro {search.radiusKm} km {from}. Qui sotto trovi i film in sala in Italia.
                </p>
            ) : (
                <>
                    {search.widened && (
                        <p role="status" className="text-lg opacity-70">
                            Nessuna sala entro {radiusKm} km: ho allargato la ricerca a {search.radiusKm} km.
                        </p>
                    )}

                    {featured && <FeaturedCinema item={featured} isRecommended={featured.cinema.id === recommendedId} from={from} />}

                    {search.results.length > 1 && (
                        <div>
                            <h3 className="font-fragment text-[10px] uppercase tracking-[0.3em] opacity-60 mb-3">
                                {search.results.length} sale entro {search.radiusKm} km · tocca per sceglierne un’altra
                            </h3>
                            <ul className="divide-y divide-black/5 rounded-2xl border border-black/10 bg-white/50 overflow-hidden">
                                {search.results.slice(0, MAX_LIST).map(r => (
                                    <li key={r.cinema.id}>
                                        <button
                                            type="button"
                                            onClick={() => onSelect(r.cinema.id)}
                                            aria-current={featured?.cinema.id === r.cinema.id ? 'true' : undefined}
                                            className={`w-full text-left flex items-center justify-between gap-4 px-5 py-4 min-h-[56px] transition-colors hover:bg-black/[0.03] ${
                                                featured?.cinema.id === r.cinema.id ? 'bg-[var(--gold)]/10' : ''
                                            }`}
                                        >
                                            <span className="min-w-0">
                                                <span className="block text-xl leading-tight truncate">{r.cinema.name}</span>
                                                {(r.cinema.address || r.cinema.city) && (
                                                    <span className="block text-base opacity-60 truncate">
                                                        {[r.cinema.address, r.cinema.city].filter(Boolean).join(' · ')}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="shrink-0 font-fragment text-[11px] tracking-[0.1em] opacity-70">
                                                {formatDistance(r.distanceKm)}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

function FeaturedCinema({ item, isRecommended, from }: { item: NearbyCinema; isRecommended: boolean; from: string }) {
    const c = item.cinema;
    const searchShowtimes = `https://www.google.com/search?q=${encodeURIComponent(`${c.name} ${c.city ?? ''} orari film`.trim())}`;

    return (
        <article className="rounded-[28px] bg-[var(--text)] text-white p-6 md:p-10 space-y-6">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-fragment text-[10px] uppercase tracking-[0.3em]">
                <span className="text-[var(--gold)]">{isRecommended ? 'Ti consigliamo' : 'Sala scelta'}</span>
                <span className="opacity-50 hidden sm:inline" aria-hidden>·</span>
                <span className="opacity-70">{formatDistance(item.distanceKm)} {from}</span>
                {c.screens && (
                    <>
                        <span className="opacity-50 hidden sm:inline" aria-hidden>·</span>
                        <span className="opacity-70">{c.screens === 1 ? '1 sala' : `${c.screens} sale`}</span>
                    </>
                )}
            </div>
            <div>
                <h3 className="text-4xl md:text-6xl font-light leading-[0.95] tracking-tight">{c.name}</h3>
                {(c.address || c.city) && (
                    <p className="mt-3 text-xl opacity-70">
                        {[c.address, [c.city, c.province && c.province.length <= 3 ? `(${c.province})` : null].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}
                    </p>
                )}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 px-5 py-4 text-lg leading-relaxed">
                <span className="font-fragment text-[10px] uppercase tracking-[0.25em] text-[var(--gold)] block mb-1">Orari</span>
                Gli orari delle singole sale non sono ancora integrati in NoZapp.
                {c.website ? ' Trovi la programmazione aggiornata sul sito del cinema.' : ' Puoi cercarli sul web.'}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
                {c.website ? (
                    <a
                        href={c.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--gold)] text-[var(--text)] px-6 py-3 min-h-[48px] font-fragment text-[11px] uppercase tracking-[0.2em]"
                    >
                        Orari sul sito del cinema <ExternalLink size={14} aria-hidden />
                    </a>
                ) : (
                    <a
                        href={searchShowtimes}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--gold)] text-[var(--text)] px-6 py-3 min-h-[48px] font-fragment text-[11px] uppercase tracking-[0.2em]"
                    >
                        Cerca gli orari <Search size={14} aria-hidden />
                    </a>
                )}
                <a
                    href={mapsUrl(c)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-white/25 px-6 py-3 min-h-[48px] font-fragment text-[11px] uppercase tracking-[0.2em] hover:bg-white/10 transition-colors"
                >
                    Indicazioni <Navigation size={14} aria-hidden />
                </a>
            </div>
        </article>
    );
}

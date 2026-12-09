import React, { cache } from 'react';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { trackArticleView } from '@/lib/article-analytics';
import { getAuthorName } from '@/lib/author';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, Calendar, User, Clock } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import ScrollReveal from '@/components/animations/ScrollReveal';
import SectionScrollSnap from '@/components/layout/SectionScrollSnap';
import { getArticleBySlug, getArticleFilms } from '@/app/actions/editorial';
import Footer from '@/components/layout/Footer';
import BackToTop from '@/components/layout/BackToTop';
import CoverPlaceholder from '@/components/ui/CoverPlaceholder';
import { safeImageSrc } from '@/lib/image-hosts';

interface ArticlePageProps {
    params: Promise<{
        slug: string;
    }>;
}

const formatDate = (dateStr: string, full = true) => {
    return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: full ? 'long' : '2-digit',
        year: 'numeric'
    }).format(new Date(dateStr));
};

// Calculate reading time roughly
const getReadingTime = (text: string) => {
    const wordsPerMinute = 200;
    const words = text.split(/\s+/).length;
    return Math.ceil(words / wordsPerMinute);
};

// Una sola query per richiesta, condivisa tra generateMetadata e la pagina
const getArticle = cache(getArticleBySlug);

export async function generateMetadata({ params }: ArticlePageProps): Promise<Metadata> {
    const { slug } = await params;
    const article = await getArticle(slug);
    if (!article) {
        return { title: 'Articolo non trovato' };
    }

    const description = (article.excerpt || article.content || '')
        .replace(/[#*_>`\[\]()!-]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 160);
    return {
        title: article.title,
        description,
        alternates: { canonical: `/redazione/${article.slug}` },
        openGraph: {
            type: 'article',
            title: article.title,
            description,
            url: `/redazione/${article.slug}`,
            siteName: 'NoZapp',
            locale: 'it_IT',
            publishedTime: article.published_at || undefined,
            authors: [getAuthorName(article.author)],
            // Immagine: opengraph-image.tsx della stessa cartella (copertina e titolo)
        },
        twitter: {
            card: 'summary_large_image',
            title: article.title,
            description,
        },
    };
}

export default async function ArticlePage({ params }: ArticlePageProps) {
    const { slug } = await params;
    const article = await getArticle(slug);

    if (!article) {
        notFound();
    }

    // Tracciamento della lettura (lato server, dopo la risposta): una riga per utente/articolo/giorno
    if (article.status === 'published') {
        const supabase = await createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) after(() => trackArticleView(article.id, user.id));
    }

    const readingTime = getReadingTime(article.content);
    // Film citati dalla redazione: si aprono nella sfera (/sphere?film=<id>)
    const citedFilms = await getArticleFilms(article.id);
    const cover = safeImageSrc(article.cover_image, 'article');

    return (
        <main className="min-h-screen bg-[#faf7f2] font-cormorant selection:bg-gold/20 relative">
            {/* Titolo a schermo intero: uno scorrimento verso il basso porta al contenuto */}
            <section id="titolo" className="min-h-[100svh] flex flex-col justify-between px-8 md:px-16 lg:px-24 pt-[calc(env(safe-area-inset-top)+3rem)] pb-12 md:pt-[calc(env(safe-area-inset-top)+4rem)] md:pb-16 max-w-7xl mx-auto">
                {/* Su mobile i due link vanno su righe separate (prima la "/" restava appesa a fine riga) */}
                <nav className="flex flex-col items-start gap-0 sm:flex-row sm:flex-wrap sm:items-center sm:gap-8 text-[10px] font-fragment uppercase tracking-[0.12em] opacity-60">
                    <Link 
                        href="/sphere" 
                        className="inline-flex items-center gap-2 min-h-[44px] hover:opacity-100 transition-opacity group"
                    >
                        <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" /> 
                        Torna alla Sfera
                    </Link>
                    <span className="hidden sm:inline opacity-20" aria-hidden="true">/</span>
                    <Link 
                        href="/archivio" 
                        className="inline-flex items-center gap-2 min-h-[44px] hover:opacity-100 transition-opacity"
                    >
                        Archivio NoZapp
                    </Link>
                </nav>
                
                <div className="space-y-8 animate-in fade-in slide-in-from-bottom-8 duration-1000 max-w-6xl">
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-fragment text-[10px] uppercase tracking-[0.12em] text-[var(--gold)]">
                        <span className="flex items-center gap-2">
                            <Calendar size={12} strokeWidth={1.5} />
                            {article.published_at ? formatDate(article.published_at) : ''}
                        </span>
                        <span className="opacity-20 hidden md:inline">|</span>
                        <span className="flex items-center gap-2">
                            <Clock size={12} strokeWidth={1.5} />
                            {readingTime} min di lettura
                        </span>
                        <span className="opacity-20 hidden md:inline">|</span>
                        <span>{getAuthorName(article.author)}</span>
                    </div>
                    
                    <h1 className="text-6xl md:text-8xl lg:text-9xl font-light leading-[0.85] tracking-tight text-[#1a1a1a] text-balance">
                        {article.title}
                    </h1>
                </div>

                <div className="flex justify-start motion-safe:animate-bounce opacity-50">
                    <a href="#contenuto" className="font-fragment text-[8px] uppercase tracking-[0.12em] py-3">Esplora il contenuto ⇣</a>
                </div>
            </section>
            <SectionScrollSnap sectionId="titolo" />
            <div id="contenuto" />

            {/* Featured Image - Animated on scroll (placeholder grafico se la cover manca) */}
            <ScrollReveal 
                // Dopo lo scatto questo è il primo blocco in alto: sotto ora e batteria nell'app installata
                className="w-full px-8 md:px-16 lg:px-24 pt-[calc(env(safe-area-inset-top)+1.5rem)] max-w-7xl mx-auto mb-20"
            >
                <div className="relative aspect-[21/9] md:aspect-[21/8] overflow-hidden rounded-sm ring-1 ring-black/5">
                    {cover ? (
                        <Image
                            src={cover}
                            alt=""
                            fill
                            priority
                            sizes="(max-width: 1280px) 100vw, 1280px"
                            className="object-cover"
                        />
                    ) : (
                        <CoverPlaceholder />
                    )}
                </div>
            </ScrollReveal>

            {/* Article Content */}
            <article className="max-w-4xl mx-auto px-8 py-12 md:py-20 space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-1500 delay-500">
                {article.excerpt && (
                    <p className="text-3xl md:text-4xl font-light italic leading-relaxed text-[#1a1a1a]/70 border-l-2 border-[var(--gold)] pl-8 md:pl-12 py-4">
                        {article.excerpt}
                    </p>
                )}

                <div className="prose prose-xl prose-stone max-w-none 
                    prose-headings:font-light prose-headings:font-cormorant prose-headings:tracking-tight
                    prose-h2:text-4xl prose-h2:mt-16 prose-h2:mb-6 prose-h2:text-[#1a1a1a]
                    prose-p:text-xl md:prose-p:text-2xl prose-li:text-xl md:prose-li:text-2xl prose-p:leading-relaxed prose-p:text-[#1a1a1a]/85 prose-p:mb-8
                    prose-blockquote:border-[var(--gold)] prose-blockquote:bg-black/5 prose-blockquote:p-8 prose-blockquote:rounded-r-xl prose-blockquote:italic
                    prose-a:text-[var(--gold)] prose-a:no-underline prose-a:hover:underline
                    prose-img:rounded-sm prose-img:shadow-xl prose-img:mx-auto prose-img:block
                    prose-strong:font-medium prose-strong:text-black
                    font-serif">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {article.content}
                    </ReactMarkdown>
                </div>

                {citedFilms.length > 0 && (
                    <section aria-labelledby="film-citati" className="space-y-6">
                        <h2 id="film-citati" className="font-fragment text-[10px] uppercase tracking-[0.12em] text-[var(--gold)]">
                            I film di cui parliamo
                        </h2>
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {citedFilms.map(f => (
                                <li key={f.id}>
                                    <Link
                                        href={`/sphere?film=${f.id}`}
                                        className="group flex items-center justify-between gap-4 min-h-[56px] px-5 py-3 rounded-xl ring-1 ring-black/10 bg-white/60 hover:bg-white transition-colors"
                                    >
                                        <span className="min-w-0">
                                            <span className="block text-2xl leading-tight">{f.title}</span>
                                            <span className="block font-fragment text-[10px] tracking-wider opacity-50 mt-1">
                                                {[f.director, f.year].filter(Boolean).join(' · ')}
                                            </span>
                                        </span>
                                        <span className="font-fragment text-[9px] uppercase tracking-[0.12em] opacity-60 group-hover:opacity-100 whitespace-nowrap">
                                            Apri nella sfera →
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                <div className="pt-12">
                    <hr className="border-black/5" />

                    <footer className="flex flex-col md:flex-row md:items-center justify-between gap-12 py-12">
                        <div className="flex items-center gap-6">
                            <div className="relative w-16 h-16 rounded-full ring-1 ring-black/10 overflow-hidden bg-black/5 flex items-center justify-center">
                                <User size={24} strokeWidth={1} className="opacity-40" />
                            </div>
                            <div className="flex flex-col">
                                <span className="font-fragment text-[9px] uppercase tracking-[0.12em] opacity-40 mb-1">Collaboratore Redazionale</span>
                                <span className="text-2xl italic">{getAuthorName(article.author)}</span>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <Link 
                                href="/sphere"
                                className="flex items-center gap-3 px-8 py-3 bg-black text-white text-[10px] font-fragment uppercase tracking-[0.12em] rounded-full hover:bg-[var(--gold)] transition-all duration-500 group"
                            >
                                <ArrowLeft size={12} className="group-hover:-translate-x-1 transition-transform" />
                                TORNA ALLA SFERA
                            </Link>
                        </div>
                    </footer>
                </div>
            </article>

            <Footer />
            <BackToTop />
        </main>
    );
}



import { ImageResponse } from 'next/og';
import { createClient } from '@supabase/supabase-js';
import { config } from '@/lib/config';
import { safeImageSrc } from '@/lib/image-hosts';
import { logoDataUrl, OG_COLORS, OG_SIZE } from '@/lib/og/brand';

/**
 * Immagine di condivisione di un articolo: copertina a sinistra, titolo a destra.
 * Letta con il client anonimo (RLS: solo articoli pubblicati e non scaduti), quindi
 * funziona anche per i bot dei social senza login (il proxy non la reindirizza).
 */
export const alt = 'Articolo della redazione NoZapp';
export const size = OG_SIZE;
export const contentType = 'image/png';
export const revalidate = 3600;

interface Props {
    params: Promise<{ slug: string }>;
}

async function getArticle(slug: string) {
    const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        auth: { persistSession: false },
    });
    const now = new Date().toISOString();
    const { data } = await supabase
        .from('articles')
        .select('title, cover_image')
        .eq('slug', slug)
        .eq('status', 'published')
        .lte('published_at', now)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .maybeSingle();
    return data as { title: string; cover_image: string | null } | null;
}

export default async function Image({ params }: Props) {
    const { slug } = await params;
    const [article, logo] = await Promise.all([getArticle(slug), logoDataUrl()]);
    const title = article?.title ?? 'La redazione di NoZapp';
    const cover = safeImageSrc(article?.cover_image, 'article');
    const titleSize = title.length > 80 ? 50 : title.length > 45 ? 60 : 72;

    return new ImageResponse(
        (
            <div style={{ width: '100%', height: '100%', display: 'flex', background: OG_COLORS.paper, color: OG_COLORS.ink }}>
                <div style={{ width: 480, height: '100%', display: 'flex', background: OG_COLORS.paperDeep, position: 'relative' }}>
                    {cover ? (
                        <img src={cover} width={480} height={630} alt="" style={{ objectFit: 'cover', width: 480, height: 630 }} />
                    ) : (
                        <div style={{ display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', background: OG_COLORS.ember }}>
                            <img src={logo} width={260} height={260} alt="" style={{ borderRadius: '50%' }} />
                        </div>
                    )}
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 64px 56px' }}>
                    <div style={{ fontSize: 24, letterSpacing: 6, textTransform: 'uppercase', color: OG_COLORS.ember }}>La redazione</div>
                    <div style={{ fontSize: titleSize, lineHeight: 1.05, letterSpacing: -1, display: 'flex' }}>{title}</div>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                        <img src={logo} width={64} height={64} alt="" style={{ borderRadius: '50%' }} />
                        <div style={{ marginLeft: 18, fontSize: 30, letterSpacing: 4 }}>NOZAPP</div>
                    </div>
                </div>
            </div>
        ),
        { ...size },
    );
}

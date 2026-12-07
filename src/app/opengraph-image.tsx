import { ImageResponse } from 'next/og';
import { logoDataUrl, OG_COLORS, OG_SIZE, ShellRings } from '@/lib/og/brand';

/** Immagine di condivisione del sito (tutte le pagine senza un'immagine propria) */
export const alt = 'NoZapp: cinema curato dalla redazione, una sfera di film costruita sui tuoi gusti';
export const size = OG_SIZE;
export const contentType = 'image/png';

export default async function Image() {
    const logo = await logoDataUrl();
    return new ImageResponse(
        (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    padding: '0 88px',
                    background: `radial-gradient(ellipse 80% 80% at 70% 50%, #faf7f2 0%, ${OG_COLORS.paper} 45%, ${OG_COLORS.paperDeep} 100%)`,
                    color: OG_COLORS.ink,
                    position: 'relative',
                }}
            >
                <ShellRings size={560} left={760} top={35} />
                <img src={logo} width={260} height={260} alt="" style={{ borderRadius: '50%' }} />
                <div style={{ display: 'flex', flexDirection: 'column', marginLeft: 64, maxWidth: 640 }}>
                    <div style={{ fontSize: 30, letterSpacing: 8, textTransform: 'uppercase', color: OG_COLORS.ember }}>NoZapp</div>
                    <div style={{ fontSize: 76, lineHeight: 1.02, marginTop: 18, letterSpacing: -2 }}>La sfera semantica del cinema</div>
                    <div style={{ fontSize: 30, lineHeight: 1.3, marginTop: 26, color: '#4a3a3c' }}>
                        Film curati dalla redazione, collegati ai tuoi gusti.
                    </div>
                </div>
            </div>
        ),
        { ...size },
    );
}

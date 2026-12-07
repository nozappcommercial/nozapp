import { ImageResponse } from 'next/og';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { logoDataUrl, OG_COLORS } from '@/lib/og/brand';
import { buildShareModel, shortTitle, stepsLabel } from '@/lib/share/my-sphere';
import { siteUrl } from '@/lib/site-url';

/**
 * GET /api/share/my-sphere — immagine PNG (1080×1350) del percorso dell'utente
 * ---------------------------------------------------------------------------
 * Solo per l'utente autenticato, sui suoi dati (RLS): pilastri e film visti o piaciuti,
 * in ordine di tempo. Contiene solo titoli di film. Nessuna cache condivisa.
 */

const SIZE = { width: 1080, height: 1350 };
const DRAW = 560;
const SHELL = [OG_COLORS.ember, OG_COLORS.gold, OG_COLORS.cold];

type Joined = { title: string } | { title: string }[] | null;
const titleOf = (f: Joined) => (Array.isArray(f) ? f[0]?.title : f?.title) ?? null;

export async function GET() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 });

    const [{ data: pillarRows }, { data: interactionRows }, logo] = await Promise.all([
        supabase.from('user_pillars').select('rank, film_id, films(title)').eq('user_id', user.id).order('rank'),
        supabase
            .from('user_film_interactions')
            .select('film_id, interaction_type, updated_at, films(title)')
            .eq('user_id', user.id)
            .in('interaction_type', ['seen', 'liked'])
            .order('updated_at', { ascending: true }),
        logoDataUrl(),
    ]);

    const pillarIds = new Set((pillarRows ?? []).map(p => p.film_id as number));
    const pillars = (pillarRows ?? []).map(p => titleOf(p.films as Joined)).filter((t): t is string => !!t);
    const steps = (interactionRows ?? [])
        .filter(r => !pillarIds.has(r.film_id as number))
        .map(r => titleOf(r.films as Joined))
        .filter((t): t is string => !!t);

    const m = buildShareModel({ pillars, steps }, DRAW);
    const host = new URL(siteUrl()).host;
    const pathD = m.path.map((i, k) => `${k ? 'L' : 'M'}${m.points[i].x} ${m.points[i].y}`).join(' ');

    return new ImageResponse(
        (
            <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', padding: '72px 80px 64px', background: `radial-gradient(ellipse 90% 70% at 50% 40%, #faf7f2 0%, ${OG_COLORS.paper} 50%, ${OG_COLORS.paperDeep} 100%)`, color: OG_COLORS.ink }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <div style={{ fontSize: 26, letterSpacing: 8, color: OG_COLORS.ember }}>NOZAPP</div>
                        <div style={{ fontSize: 84, lineHeight: 1, marginTop: 12, letterSpacing: -2 }}>La mia sfera</div>
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element -- next/og disegna un <img>, non usa next/image */}
                    <img src={logo} width={120} height={120} alt="" style={{ borderRadius: '50%' }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'center', marginTop: 36 }}>
                    <svg width={DRAW} height={DRAW} viewBox={`0 0 ${DRAW} ${DRAW}`}>
                        {m.rings.map((r, k) => (
                            <circle key={k} cx={DRAW / 2} cy={DRAW / 2} r={r} fill="none" stroke={SHELL[k]} strokeOpacity={0.55} strokeWidth={3} />
                        ))}
                        {pathD && <path d={pathD} fill="none" stroke={OG_COLORS.gold} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />}
                        {m.points.map((p, k) => (
                            <circle
                                key={k}
                                cx={p.x}
                                cy={p.y}
                                r={p.kind === 'here' ? 16 : p.kind === 'pillar' ? 12 : 9}
                                fill={p.kind === 'pillar' ? OG_COLORS.ember : p.kind === 'here' ? OG_COLORS.ember : OG_COLORS.gold}
                                stroke="#fff"
                                strokeWidth={p.kind === 'here' ? 6 : 3}
                            />
                        ))}
                    </svg>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', marginTop: 28, fontSize: 30, lineHeight: 1.3 }}>
                    <div style={{ display: 'flex', fontSize: 22, letterSpacing: 5, color: OG_COLORS.ember }}>PARTENZA</div>
                    <div style={{ display: 'flex', marginTop: 6 }}>{m.pillars.map(t => shortTitle(t, 28)).join(' · ') || 'Nessun pilastro'}</div>
                    <div style={{ display: 'flex', fontSize: 22, letterSpacing: 5, color: OG_COLORS.ember, marginTop: 26 }}>
                        {`IL MIO PERCORSO · ${stepsLabel(m.totalSteps).toUpperCase()}`}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6 }}>
                        {m.recent.map(s => (
                            <div key={s.n} style={{ display: 'flex' }}>
                                <span style={{ width: 70, color: '#7a5d16' }}>{s.n}</span>
                                <span>{shortTitle(s.title, 44)}</span>
                                {s.n === m.totalSteps && <span style={{ marginLeft: 16, color: OG_COLORS.ember }}>· Sei qui</span>}
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ display: 'flex', marginTop: 'auto', justifyContent: 'space-between', fontSize: 22, letterSpacing: 3, color: '#4a3a3c' }}>
                    <span>Il cinema che ti somiglia</span>
                    <span>{host}</span>
                </div>
            </div>
        ),
        { ...SIZE, headers: { 'Cache-Control': 'private, no-store' } },
    );
}

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

/**
 * Iscrizione del browser alle notifiche della lista "Da vedere".
 * POST: salva (o aggiorna) l'iscrizione Web Push dell'utente. DELETE: la cancella.
 * Si salvano solo endpoint e chiavi pubbliche generate dal browser.
 */

const SubscriptionSchema = z.object({
    endpoint: z.string().url().startsWith('https://').max(1000),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

async function currentUser() {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    return { supabase, user };
}

export async function POST(req: Request) {
    const { supabase, user } = await currentUser();
    if (!user) return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 });
    const parsed = SubscriptionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Iscrizione non valida' }, { status: 400 });
    const { endpoint, keys } = parsed.data;
    // Lo stesso browser può essere passato a un altro account: l'endpoint è unico
    await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', user.id);
    const { error } = await supabase.from('push_subscriptions').insert({ user_id: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth });
    if (error) {
        const missing = error.code === '42P01' || error.code === 'PGRST205';
        return NextResponse.json({ error: missing ? 'Notifiche non ancora attive' : 'Iscrizione non salvata' }, { status: missing ? 503 : 500 });
    }
    return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
    const { supabase, user } = await currentUser();
    if (!user) return NextResponse.json({ error: 'Non autorizzato' }, { status: 401 });
    const body = await req.json().catch(() => null) as { endpoint?: string } | null;
    if (!body?.endpoint) return NextResponse.json({ error: 'Endpoint mancante' }, { status: 400 });
    await supabase.from('push_subscriptions').delete().eq('endpoint', body.endpoint).eq('user_id', user.id);
    return NextResponse.json({ ok: true });
}

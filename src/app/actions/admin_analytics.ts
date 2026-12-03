"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ageFromBirthDate } from "@/lib/age";
import { getNowPlayingItaly } from "@/lib/cinema/now-playing";

export interface DashboardStats {
    totalUsers: number;
    totalClicks: number;
    topArticles: {
        id: string;
        title: string;
        clicks: number;
    }[];
    ageStats: {
        label: string;
        count: number;
    }[];
    countryStats: {
        country: string;
        count: number;
    }[];
    genderStats: {
        label: string;
        count: number;
    }[];
}

/**
 * Fetch analytics data for the dashboard
 */
export async function getDashboardAnalytics(): Promise<DashboardStats> {
    const supabase = await createClient();
    const { data: { user: currentUser } } = await supabase.auth.getUser();

    // 1. Safety Check: Only admins can view analytics
    const { data: adminCheck } = await supabase
        .from('users')
        .select('role')
        .eq('id', currentUser?.id)
        .single();

    if (adminCheck?.role !== 'admin' && adminCheck?.role !== 'analista') throw new Error("Unauthorized access to analytics");

    // 2. Use Admin Client to bypass RLS for aggregate statistics
    const adminSupabase = createAdminClient();

    // 3. Basic counts
    const { count: userCount } = await adminSupabase.from('users').select('*', { count: 'exact', head: true });
    const { count: clickCount } = await adminSupabase.from('article_analytics').select('*', { count: 'exact', head: true });

    // 4. Top articles (Group by article_id)
    const { data: recentClicks } = await adminSupabase
        .from('article_analytics')
        .select('article_id, articles(title)')
        .limit(1000);

    const articleMap = new Map<string, { title: string, count: number }>();
    recentClicks?.forEach(c => {
        const id = c.article_id;
        const current = articleMap.get(id) || { title: (c.articles as { title?: string } | null)?.title || 'Sconosciuto', count: 0 };
        articleMap.set(id, { ...current, count: current.count + 1 });
    });

    const topArticles = Array.from(articleMap.entries())
        .map(([id, val]) => ({ id, title: val.title, clicks: val.count }))
        .sort((a, b) => b.clicks - a.clicks)
        .slice(0, 5);

    // 5. Demographics (Age, Country, Gender)
    const { data: usersData } = await adminSupabase.from('users').select('birth_date, country, gender');
    
    const ageGroups = {
        'Under 18': 0, '18-24': 0, '25-34': 0, '35-44': 0, '45-54': 0, '55+': 0, 'N/A': 0
    };

    const countMap = new Map<string, number>();
    const genderMap = new Map<string, number>();

    usersData?.forEach(u => {
        // Country
        const c = u.country || 'Sconosciuto';
        countMap.set(c, (countMap.get(c) || 0) + 1);

        // Gender
        const g = u.gender || 'Non specificato';
        genderMap.set(g, (genderMap.get(g) || 0) + 1);

        // Age
        if (!u.birth_date) {
            ageGroups['N/A']++;
        } else {
            const age = ageFromBirthDate(u.birth_date);
            if (age === null) ageGroups['N/A']++;
            else if (age < 18) ageGroups['Under 18']++;
            else if (age < 25) ageGroups['18-24']++;
            else if (age < 35) ageGroups['25-34']++;
            else if (age < 45) ageGroups['35-44']++;
            else if (age < 55) ageGroups['45-54']++;
            else ageGroups['55+']++;
        }
    });

    return {
        totalUsers: userCount || 0,
        totalClicks: clickCount || 0,
        topArticles,
        ageStats: Object.entries(ageGroups).map(([label, count]) => ({ label, count })),
        countryStats: Array.from(countMap.entries()).map(([country, count]) => ({ country, count }))
            .sort((a, b) => b.count - a.count).slice(0, 5),
        genderStats: Array.from(genderMap.entries()).map(([label, count]) => ({ label, count }))
    };
}

export interface PlatformStatusData {
    totalUsers: number;
    publishedArticles: number;
    graphEdges: number;
    /** Film scelti dalla redazione ancora attivi (cinema_movies) */
    cinemaMovies: number;
    /** Film in sala in Italia secondo TMDB (null se TMDB non risponde) */
    nowPlayingMovies: number | null;
    /** Sale attive nell'elenco OSM e data dell'ultimo import */
    activeCinemas: number;
    lastCinemaImport: string | null;
    fetchedAt: string;
}

/**
 * Dati reali per il riquadro di stato della dashboard admin.
 * Accessibile a tutti i ruoli del pannello (admin, redattore, analista).
 */
export async function getPlatformStatus(): Promise<PlatformStatusData> {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");

    const { data: profile } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

    if (!['admin', 'redattore', 'analista'].includes(profile?.role || '')) {
        throw new Error("Unauthorized");
    }

    const admin = createAdminClient();
    const now = new Date().toISOString();

    const [users, articles, edges, cinema, cinemas, lastImport, nowPlaying] = await Promise.all([
        admin.from('users').select('*', { count: 'exact', head: true }),
        admin.from('articles').select('*', { count: 'exact', head: true })
            .eq('status', 'published')
            .lte('published_at', now)
            .or(`expires_at.is.null,expires_at.gt.${now}`),
        admin.from('editorial_edges').select('*', { count: 'exact', head: true }),
        admin.from('cinema_movies').select('*', { count: 'exact', head: true }).gt('expires_at', now),
        admin.from('cinemas').select('*', { count: 'exact', head: true }).eq('active', true),
        admin.from('cinemas').select('last_seen_at').order('last_seen_at', { ascending: false }).limit(1).maybeSingle(),
        // In cache 6 ore: di solito non costa una chiamata a TMDB
        getNowPlayingItaly({ waitMs: 2000 }),
    ]);

    return {
        totalUsers: users.count || 0,
        publishedArticles: articles.count || 0,
        graphEdges: edges.count || 0,
        cinemaMovies: cinema.count || 0,
        nowPlayingMovies: nowPlaying.available ? nowPlaying.movies.length : null,
        activeCinemas: cinemas.count || 0,
        lastCinemaImport: lastImport.data?.last_seen_at ?? null,
        fetchedAt: new Date().toISOString(),
    };
}

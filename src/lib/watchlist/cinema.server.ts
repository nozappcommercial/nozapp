import 'server-only';
import { getNowPlayingItaly } from '@/lib/cinema/now-playing';
import { splitByRelease, todayInRome } from '@/lib/cinema/release-order';

/** Film del catalogo in sala oggi in Italia (TMDB now_playing, cache 6 ore); vuoto se TMDB non risponde */
export async function catalogIdsInCinema(waitMs = 1500): Promise<Set<number>> {
    const nowPlaying = await getNowPlayingItaly({ waitMs });
    const { released } = splitByRelease(nowPlaying.movies, todayInRome());
    return new Set(released.map(m => m.catalog?.id).filter((id): id is number => typeof id === 'number'));
}

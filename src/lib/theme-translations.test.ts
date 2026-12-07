import { describe, expect, it } from 'vitest';
import { parseCsv, readTranslationsCsv, translateEdgeLabel, translateGenre, translateTheme, translationsSql } from './theme-translations';

const tr = { 'Noir and dark crime dramas': 'noir e drammi criminali cupi', 'Crude humor and satire': 'umorismo crudo e satira' };

describe('traduzione dei temi', () => {
    it('usa la traduzione e, se manca, il testo originale', () => {
        expect(translateTheme('Crude humor and satire', tr)).toBe('umorismo crudo e satira');
        expect(translateTheme('Epic heroes', tr)).toBe('Epic heroes');
        expect(translateTheme('Epic heroes', null)).toBe('Epic heroes');
        expect(translateTheme('Epic heroes', { 'Epic heroes': '  ' })).toBe('Epic heroes');
    });

    it('traduce i generi noti e lascia gli altri', () => {
        expect(translateGenre('Science Fiction')).toBe('fantascienza');
        expect(translateGenre('Nanogenre')).toBe('Nanogenre');
    });

    it('traduce le label dei collegamenti automatici e lascia quelle della redazione', () => {
        expect(translateEdgeLabel('Temi in comune: Noir and dark crime dramas (+2)', tr)).toBe('Temi in comune: noir e drammi criminali cupi (+2)');
        expect(translateEdgeLabel('Temi in comune: Noir and dark crime dramas', tr)).toBe('Temi in comune: noir e drammi criminali cupi');
        expect(translateEdgeLabel('Generi in comune: Crime, Drama', tr)).toBe('Generi in comune: poliziesco, drammatico');
        expect(translateEdgeLabel('Temi in comune: Unknown theme', tr)).toBe('Temi in comune: Unknown theme');
        expect(translateEdgeLabel('Stessa ossessione per il potere', tr)).toBe('Stessa ossessione per il potere');
    });
});

describe('CSV e SQL delle traduzioni', () => {
    it('legge celle con virgole e virgolette', () => {
        expect(parseCsv('a,b\n"x, y","say ""hi"""\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    });

    it('salta le righe senza traduzione e ignora le colonne in più', () => {
        const rows = readTranslationsCsv('theme,film_count,theme_it\n"Crude humor and satire",12,umorismo crudo e satira\nEpic heroes,3,\n');
        expect(rows).toEqual([{ theme: 'Crude humor and satire', theme_it: 'umorismo crudo e satira' }]);
    });

    it('rifiuta un CSV senza le colonne attese', () => {
        expect(() => readTranslationsCsv('tema,traduzione\na,b')).toThrow();
    });

    it('scrive un INSERT idempotente con gli apici raddoppiati', () => {
        const sql = translationsSql([{ theme: "Love's labours", theme_it: "fatiche d'amore" }]);
        expect(sql).toContain("('Love''s labours', 'fatiche d''amore')");
        expect(sql).toContain('ON CONFLICT (theme) DO UPDATE');
    });
});

import { describe, expect, it } from 'vitest';
import { comuneLabel, normalizeName, searchComuni, type Comune } from './comuni';

const c = (name: string, province: string): Comune => ({ name, province, lat: 0, lng: 0 });
const list = [
    c('Roma', 'RM'), c('Romano di Lombardia', 'BG'), c('Castelromano', 'XX'),
    c('Castro', 'BG'), c('Castro', 'LE'), c('Castrovillari', 'CS'),
    c("Sant'Agata de' Goti", 'BN'), c('Forlì', 'FC'), c('Reggio nell\'Emilia', 'RE'), c('Reggio di Calabria', 'RC'),
];

describe('ricerca dei comuni', () => {
    it('prima il nome uguale, poi chi inizia così, poi chi lo contiene', () => {
        expect(searchComuni(list, 'roma').map(comuneLabel)).toEqual(['Roma (RM)', 'Romano di Lombardia (BG)', 'Castelromano (XX)']);
    });

    it('ignora accenti, apostrofi e maiuscole', () => {
        expect(searchComuni(list, 'forli')[0].name).toBe('Forlì');
        expect(searchComuni(list, 'santagata')[0].name).toBe("Sant'Agata de' Goti");
        expect(searchComuni(list, "SANT'AGATA")[0].name).toBe("Sant'Agata de' Goti");
        expect(normalizeName("Reggio nell'Emilia")).toBe('reggio nell emilia');
    });

    it('distingue gli omonimi con la sigla della provincia', () => {
        expect(searchComuni(list, 'castro').slice(0, 2).map(comuneLabel)).toEqual(['Castro (BG)', 'Castro (LE)']);
        expect(searchComuni(list, 'castro le').map(comuneLabel)).toEqual(['Castro (LE)']);
        expect(searchComuni(list, 'Castro (LE)').map(comuneLabel)).toEqual(['Castro (LE)']);
    });

    it('cerca anche dentro i nomi composti e rispetta il limite', () => {
        expect(searchComuni(list, 'calabria').map(c => c.name)).toEqual(['Reggio di Calabria']);
        expect(searchComuni(list, 'reggio', 1)).toHaveLength(1);
        expect(searchComuni(list, 'r')).toEqual([]);
    });
});

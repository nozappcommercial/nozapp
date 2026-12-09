/**
 * true se il testo usa solo l'alfabeto latino (più punteggiatura, cifre e segni comuni).
 * Serve per non applicare il corsivo ai titoli originali in giapponese, tamil, cirillico…:
 * Cormorant non ha quei glifi e il browser li inclina artificialmente, rendendoli poco leggibili.
 */
export function isLatinScript(text: string): boolean {
    return !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text);
}

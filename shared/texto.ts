import type { TextoDoClipe } from './contract'

/**
 * (2.21) A ENTRADA do texto livre, em conta pura (sem fonte, sem React): o
 * Remotion desenha com ela e o teste a confere.
 */

/** Uma letra a cada tanto, no "digitar". */
export const SEG_POR_LETRA = 0.035
/** Uma palavra a cada tanto, no "palavras". */
export const SEG_POR_PALAVRA = 0.22

/** Quanto do texto ja apareceu (a animacao de entrada dele), em caracteres. */
export function letrasVisiveis(t: Pick<TextoDoClipe, 'animacao' | 'conteudo'>, segundos: number): number {
  const total = t.conteudo.length
  if (t.animacao === 'digitar') return Math.min(total, Math.floor(segundos / SEG_POR_LETRA) + 1)
  if (t.animacao === 'palavras') {
    const palavras = Math.floor(segundos / SEG_POR_PALAVRA) + 1
    // Ate o fim da N-esima palavra (os espacos e quebras contam como separador).
    const re = /\S+/g
    let achadas = 0
    let fim = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(t.conteudo)) !== null) {
      achadas += 1
      fim = m.index + m[0].length
      if (achadas >= palavras) return fim
    }
    return total
  }
  return total
}

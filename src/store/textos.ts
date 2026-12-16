import { fonteDaLegenda, temNegritoDeVerdade, type SobreposicaoSalva } from '@shared/contract'
import type { FamiliaDeFonteDoPc } from '@shared/channels'
import { resolverFonte } from './projeto/estilo'
import { ehDeAnime } from '@shared/anime'
import { letraDoAnime, motionComUrls } from './anime'

/**
 * (2.21) A FONTE DE CADA TEXTO, resolvida para o video: o arquivo que carrega
 * (o negrito e o italico de verdade, quando a familia tem) e o que o navegador
 * faz na marra. O preview e o render chamam esta mesma funcao -- as duas telas
 * saem iguais.
 *
 * Fonte que sumiu do PC cai na Komika que vem no app, como a legenda.
 */
export function textosComFonte<T extends SobreposicaoSalva>(
  sobreposicoes: readonly T[],
  fontes: readonly { nome: string; url: string }[],
  fontesDoPc: readonly FamiliaDeFonteDoPc[] | null,
): (T & { fonteDoTexto?: { family: string; url: string } | null; negritoSintetico?: boolean; italicoSintetico?: boolean })[] {
  return sobreposicoes.map((o) => {
    // O texto livre e a cena de motion (2.24) escolhem a letra do mesmo jeito.
    const t = o.tipo === 'texto' ? o.texto : o.tipo === 'motion' ? o.motion : undefined
    if (!t) return o
    // (2.25) A cena de anime tem letra propria: so o kanji vem de um arquivo.
    if (o.motion && ehDeAnime(o.motion.modelo)) return { ...o, motion: motionComUrls(o.motion), fonteDoTexto: letraDoAnime(o.motion), negritoSintetico: false, italicoSintetico: false }
    const f = t.fonte ? resolverFonte(t.fonte, fontes, fontesDoPc) : null
    const r = fonteDaLegenda(f, { negrito: t.negrito, italico: t.italico, forcarNegrito: false })
    return {
      ...o,
      fonteDoTexto: r.font,
      negritoSintetico: t.negrito && !temNegritoDeVerdade(f),
      italicoSintetico: r.sintese.italico,
    }
  })
}

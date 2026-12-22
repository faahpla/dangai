import { fonteDaLegenda, temNegritoDeVerdade, type SobreposicaoSalva } from '@shared/contract'
import type { FamiliaDeFonteDoPc } from '@shared/channels'
import { resolverFonte } from './projeto/estilo'
import { ehDeAnime } from '@shared/anime'
import { letraDoAnime, motionComUrls } from './anime'
import { quadroDoClipe } from './quadro'
import { paginaComUrls } from './pagina'
import type { QuadroDaLista, QuadroNaTela } from '@shared/quadro'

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
  /** (2.31) Os itens do quadro da lista. */
  quadro: QuadroDaLista | null = null,
): (T & { quadroNaTela?: QuadroNaTela | null; fonteDoTexto?: { family: string; url: string } | null; negritoSintetico?: boolean; italicoSintetico?: boolean })[] {
  return sobreposicoes.map((o) => {
    // O texto livre e a cena de motion (2.24) escolhem a letra do mesmo jeito.
    const t = o.tipo === 'texto' ? o.texto : o.tipo === 'motion' ? o.motion : undefined
    if (!t) return o
    if (o.motion?.modelo === 'quadro') return { ...o, quadroNaTela: quadroDoClipe(quadro, sobreposicoes, o.id), fonteDoTexto: null, negritoSintetico: false, italicoSintetico: false }
    if (o.pagina) return { ...o, pagina: paginaComUrls(o.pagina), fonteDoTexto: null, negritoSintetico: false, italicoSintetico: false }
    // (2.25) A cena de anime tem letra propria: so o kanji vem de um arquivo.
    if (o.motion && ehDeAnime(o.motion.modelo)) return { ...o, motion: motionComUrls(o.motion), fonteDoTexto: letraDoAnime(o.motion), negritoSintetico: false, italicoSintetico: false }
    // (2.31) A letra limpa e a gigante vem no app: a fonte escolhida fica guardada, sem ser carregada.
    if (o.tipo === 'texto' && o.texto && o.texto.letra !== 'fonte') return { ...o, fonteDoTexto: null, negritoSintetico: false, italicoSintetico: false }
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

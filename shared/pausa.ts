import { velocidadeDa } from './contract'
import { fatorDaVelocidade, fimDo, fonteDo, novoId, type EdicaoDeAudio, type TrechoDaGravacao } from './edicao-de-audio'

/**
 * A PAUSA PARA O MEME (02/12) -- as contas, sem disco e sem tela.
 *
 * "Quero pausar o video, colocar o meme e depois voltar pro video normal. Eu
 * escolho onde, o audio e cortado naquele momento, o bloco entra no meio, e as
 * legendas nao podem dessincronizar."
 *
 * Uma pausa e um silencio de `duracao` segundos aberto na narracao em `em`.
 * Tudo o que vinha depois de `em` anda `duracao` para frente (mapaDaPausa); o
 * bloco que estava tocando em `em` e cortado ali, e a primeira metade fica
 * embaixo do meme enquanto ele toca.
 */

/** Menor pausa (um meme de meio segundo ja e piscar) e folga das pontas. */
export const MENOR_PAUSA_SEC = 0.3
const FORA_DA_PALAVRA = 0.002

/**
 * ONDE A PAUSA ENTRA: na agulha, mas nunca no meio de uma palavra -- cortar a
 * fala no meio da silaba e o que mais denuncia o corte. Dentro de uma palavra,
 * vai para a ponta mais perto (o comeco ou o fim dela). Entre palavras, fica
 * onde ele pos. Nunca encosta no comeco nem no fim do video.
 */
export function pontoDaPausa(
  agulha: number,
  palavras: readonly { start: number; end: number }[],
  duracao: number,
): number {
  let t = agulha
  const dentro = palavras.find((w) => t > w.start + 1e-3 && t < w.end - 1e-3)
  if (dentro) t = t - dentro.start <= dentro.end - t ? dentro.start : dentro.end
  /*
   * Um pouquinho para FORA da palavra: no ponto exato, o mapa nao sabe se o
   * fim dela fica ou anda -- e a palavra esticava por cima do meme na
   * legenda. Dois milesimos nao se ouvem.
   */
  if (palavras.some((w) => Math.abs(w.end - t) <= 1e-3)) t += FORA_DA_PALAVRA
  else if (palavras.some((w) => Math.abs(w.start - t) <= 1e-3)) t -= FORA_DA_PALAVRA
  return Math.min(Math.max(t, 0.05), Math.max(duracao - 0.05, 0.05))
}

/** Velho -> novo: antes do ponto fica, do ponto em diante anda `duracao`. */
export function mapaDaPausa(em: number, duracao: number): (t: number) => number {
  return (t) => (t < em - 1e-6 ? t : t + duracao)
}

/**
 * A ETAPA DE AUDIO COM A PAUSA, para voltar ao Audio depois e ela continuar
 * la: os trechos depois do ponto andam, e o trecho que passa pelo ponto e
 * dividido em dois. Os tempos da linha da etapa sao a 100% -- a velocidade
 * acelera a mistura inteira, silencio incluido --, entao ponto e duracao vao
 * multiplicados por ela. `tempos` passa a ser o desta edicao: o proximo
 * "Pronto" casa com a narracao que tem a pausa, sem mexer em nada.
 */
export function edicaoComPausa(edicao: EdicaoDeAudio, em: number, duracao: number, saida: string): EdicaoDeAudio {
  const fator = fatorDaVelocidade(edicao.cadeia)
  const pe = em * fator
  const pd = duracao * fator
  const trechos: TrechoDaGravacao[] = []
  for (const x of edicao.trechos) {
    if (fimDo(x) <= pe + 1e-6) {
      trechos.push(x)
    } else if (x.em >= pe - 1e-6) {
      trechos.push({ ...x, em: x.em + pd })
    } else {
      const corte = x.de + (pe - x.em)
      trechos.push({ ...x, ate: corte })
      trechos.push({ ...x, id: novoId(), de: corte, em: pe + pd })
    }
  }
  return {
    ...edicao,
    trechos,
    saida,
    tempos: {
      trechos: trechos.map((x) => ({ de: x.de, ate: x.ate, em: x.em, fonte: fonteDo(x), id: x.id })),
      velocidade: edicao.cadeia.velocidade ?? 100,
    },
  }
}

/** Um quadro a 24 fps: a fronteira de bloco mais perto que isto do ponto e "o ponto". */
const UM_QUADRO = 1 / 24

/**
 * A FRONTEIRA DE BLOCO A MENOS DE UM QUADRO ANTES DO PONTO vai para o ponto.
 * Ali o bloco nao pode ser cortado (sobraria menos de um quadro), e a fronteira
 * ficaria do lado de ca do mapa: o bloco seguinte esticaria por baixo do meme
 * e voltaria adiantado no clipe dele. O de depois perde o pedacinho do comeco
 * (o clipe anda junto, sourceStart).
 */
export function alinharFronteira<
  S extends { start: number; end: number; sourceStart: number; sourceStartB?: number | null; velocidade?: number },
>(
  scenes: readonly S[],
  em: number,
): S[] {
  return scenes.map((c, i, todas) => {
    const proxima = todas[i + 1]
    if (proxima && em - proxima.start > 0 && em - proxima.start < UM_QUADRO + 1e-9) return { ...c, end: em }
    const anterior = i > 0
    if (anterior && em - c.start > 0 && em - c.start < UM_QUADRO + 1e-9) {
      const d = (em - c.start) * velocidadeDa(c)
      return {
        ...c,
        start: em,
        sourceStart: c.sourceStart + d,
        ...(c.sourceStartB != null ? { sourceStartB: c.sourceStartB + d } : {}),
      }
    }
    return c
  })
}

/**
 * O CLIPE QUE ESTA TOCANDO NO PONTO e cortado em dois, como o bloco: o
 * primeiro acaba no ponto, o segundo comeca nele (o mapa leva para depois do
 * meme) e continua o arquivo de onde parou. Vale para os videos da faixa de
 * video e para os sons das faixas de audio -- a musica tambem "pausa". O fade
 * de entrada fica no primeiro, o de saida no segundo.
 */
export function cortarNoPonto<
  T extends {
    id: string
    at: number
    durationSec: number
    inicioSec: number
    usarSec: number | null
    fadeInSec?: number
    fadeOutSec?: number
    velocidade?: number | null
  },
>(itens: readonly T[], em: number, deveCortar: (t: T) => boolean = () => true): T[] {
  const saida: T[] = []
  for (const t of itens) {
    // (2.22) Um clipe com velocidade gasta `vel` s do arquivo por segundo do video.
    const vel = velocidadeDa(t)
    const toca = Math.max(0, t.usarSec ?? (t.durationSec - t.inicioSec) / vel)
    const andou = em - t.at
    if (!deveCortar(t) || andou <= 0.05 || toca - andou <= 0.05) {
      saida.push(t)
      continue
    }
    saida.push({ ...t, usarSec: andou, fadeOutSec: 0 })
    saida.push({ ...t, id: `${t.id}+pausa${Math.round(em * 1000)}`, at: em, inicioSec: t.inicioSec + andou * vel, usarSec: toca - andou, fadeInSec: 0 })
  }
  return saida
}

/**
 * A LEGENDA EDITADA que tem palavras dos dois lados do ponto vira duas: a de
 * antes acaba no ponto, a de depois comeca na primeira palavra dela (e o mapa
 * a leva para depois do meme). Sem isto, o bloco inteiro ficava em cima do meme.
 */
export function dividirLegendasNoPonto<
  B extends { from: number; durationInFrames: number; words: { from: number; durationInFrames: number }[] },
>(blocos: readonly B[], corte: number): B[] {
  const saida: B[] = []
  for (const b of blocos) {
    const antes = b.words.filter((w) => w.from < corte)
    const depois = b.words.filter((w) => w.from >= corte)
    if (antes.length === 0 || depois.length === 0) {
      saida.push(b)
      continue
    }
    const fimA = Math.max(b.from + 1, corte)
    saida.push({
      ...b,
      durationInFrames: fimA - b.from,
      words: antes.map((w) => ({ ...w, durationInFrames: Math.max(1, Math.min(w.from + w.durationInFrames, fimA) - w.from) })),
    })
    const inicioB = depois[0]!.from
    saida.push({ ...b, from: inicioB, durationInFrames: Math.max(1, b.from + b.durationInFrames - inicioB), words: depois })
  }
  return saida
}

/** O mesmo arquivo, sem diferenca de barra nem de maiuscula (o Windows nao diferencia). */
export function mesmoCaminho(a: string, b: string): boolean {
  const n = (x: string): string => x.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
  return n(a) === n(b)
}

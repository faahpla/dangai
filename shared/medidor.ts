import { ehDeAnime } from './anime'
import { alertaEmSegundos } from './spoiler'
import { duracaoDoTrecho, tocaDaSobreposicao, type Scene, type SobreposicaoSalva, type TrechoDeAudioSalvo } from './contract'
import { EFEITO_ATE_SEC } from './encaixar-som'
import { ehMusica, vaosEm } from './parar-musica'
import { relogio } from './quadro'
import { lugarDoBloco, type RostoDoProjeto } from './rosto'

/**
 * (2.31) O MEDIDOR: "simples quando conta, editado quando explica, silencio
 * quando pesa". Diz onde o video passou do ponto, para os dois lados: arte
 * demais, som demais, a mesma cena por tempo demais, e tempo demais sem respiro.
 *
 * As reguas foram medidas em 123 projetos prontos dele (22/12/2026) e nos dois
 * videos de referencia. Aviso falso faz ele parar de olhar: o limite fica ACIMA
 * do maximo que ele ja publicou.
 */
interface Regua {
  /** Sons demais: mais que `quantos` em `em` segundos. */
  som: { quantos: number; em: number }
  /** A mesma imagem, sem nada novo, enquanto ele fala. */
  parado: number
  /** Arte de tela cheia seguida, sem o anime aparecer. */
  arte: number
  /** Sem nenhum respiro. null = no curto nao se cobra. */
  respiro: number | null
}
/*
 * Som: o longo dele que ficou bom chega a 11 em 30 s, e o que cansa fica em ~15
 * o tempo todo; nos curtos, o maximo foi 17 em 20 s. Parado: maximo de 6,3 s no
 * longo e 4,7 s no curto; o respiro do karu vai ate 8 s.
 */
const REGUA: Readonly<Record<'short' | 'long', Regua>> = {
  long: { som: { quantos: 13, em: 30 }, parado: 8, arte: 12, respiro: 150 },
  short: { som: { quantos: 17, em: 20 }, parado: 6.5, arte: 8, respiro: null },
}
/** Dois sons quase juntos (o riser e o estalo) sao uma batida so. */
const JUNTOS_SEC = 0.25
/** O que conta como respiro: a voz para, a musica para, ou a cena fica. */
const VOZ_PARADA_SEC = 0.8
const MUSICA_PARADA_SEC = 0.5
const CENA_QUE_FICA_SEC = 5

export interface Trecho {
  de: number
  ate: number
}
export type TipoDoMedidor = 'som' | 'parado' | 'arte' | 'respiro'
export interface AvisoDoMedidor extends Trecho {
  tipo: TipoDoMedidor
  texto: string
}
export interface Medidor {
  /** Onde ha arte ou texto na tela. */
  artes: Trecho[]
  sons: number[]
  calmas: Trecho[]
  avisos: AvisoDoMedidor[]
}

/** O pouco do projeto que a conta usa: serve o store e o arquivo. */
export interface ParaMedir {
  duracao: number
  formato: 'short' | 'long'
  cenas: readonly Scene[]
  imagens: readonly { path: string }[]
  sobreposicoes: readonly SobreposicaoSalva[]
  trilhas: readonly TrechoDeAudioSalvo[]
  palavras: readonly { start: number; end: number }[]
  rosto: RostoDoProjeto | null
  mudas?: { video: readonly number[]; audio: readonly number[] }
}

/** Cobre o anime inteiro: quadro, pagina, cena de anime e texto no preto. */
const cobreATela = (o: SobreposicaoSalva): boolean => o.motion?.modelo === 'spoiler' || o.quadro !== undefined || o.pagina !== undefined || (o.motion !== undefined && ehDeAnime(o.motion.modelo)) || (o.texto?.tela ?? 0) >= 0.7
const ehArte = (o: SobreposicaoSalva): boolean => o.tipo === 'texto' || o.tipo === 'motion'

function juntar(trechos: readonly Trecho[], folga: number): Trecho[] {
  const saida: Trecho[] = []
  for (const t of [...trechos].sort((a, b) => a.de - b.de)) {
    const u = saida.at(-1)
    if (u && t.de <= u.ate + folga) u.ate = Math.max(u.ate, t.ate)
    else saida.push({ de: t.de, ate: t.ate })
  }
  return saida
}
const seg = (v: number): string => `${Math.round(v)} s`

export function medir(p: ParaMedir): Medidor {
  const r = REGUA[p.formato]
  // Do alerta de spoiler conta o que cobre a tela; o selo no canto nao e arte.
  const dura = (o: SobreposicaoSalva): number => (o.motion?.modelo === 'spoiler' ? alertaEmSegundos(tocaDaSobreposicao(o)) : tocaDaSobreposicao(o))
  const clipes = p.sobreposicoes.filter((o) => !p.mudas?.video.includes(o.faixa)).map((o) => ({ o, de: o.at, ate: Math.min(p.duracao, o.at + dura(o)) }))
  const trilhas = p.trilhas.filter((t) => !p.mudas?.audio.includes(t.faixa))
  const avisos: AvisoDoMedidor[] = []

  // 1. Arte de tela cheia, uma emendada na outra.
  for (const t of juntar(clipes.filter((c) => cobreATela(c.o)), 0.6)) {
    if (t.ate - t.de > r.arte) avisos.push({ tipo: 'arte', ...t, texto: `${seg(t.ate - t.de)} seguidos de arte, sem o anime. Deixe uma cena aparecer no meio.` })
  }

  // 2. Som em cima de som.
  const sons = trilhas.filter((t) => !ehMusica(t) && duracaoDoTrecho(t) <= EFEITO_ATE_SEC).map((t) => t.at).sort((a, b) => a - b).filter((x, i, l) => i === 0 || x - l[i - 1]! > JUNTOS_SEC)
  const cheias: (Trecho & { n: number })[] = []
  sons.forEach((x, i) => {
    const dentro = sons.filter((y) => y >= x && y < x + r.som.em)
    if (dentro.length <= r.som.quantos) return
    const u = cheias.at(-1)
    if (u && x <= u.ate) {
      u.ate = dentro.at(-1)!
      u.n = Math.max(u.n, dentro.length)
    } else cheias.push({ de: sons[i]!, ate: dentro.at(-1)!, n: dentro.length })
  })
  for (const c of cheias) avisos.push({ tipo: 'som', de: c.de, ate: c.ate, texto: `${c.n} sons em ${r.som.em} s. Fique com os que mostram alguma coisa.` })

  // 3. A mesma imagem por tempo demais, com ele falando por cima.
  const falando = (de: number, ate: number): number => p.palavras.reduce((s, w) => s + Math.max(0, Math.min(ate, w.end) - Math.max(de, w.start)), 0) / (ate - de)
  const novidades = [...new Set([0, p.duracao, ...p.cenas.map((c) => c.start), ...clipes.flatMap((c) => [c.de, c.ate, ...(c.o.pagina?.itens.map((i) => c.de + i.em) ?? []), ...(c.o.quadro ? [c.de + c.o.quadro.em] : [])])])]
    .filter((x) => x >= 0 && x <= p.duracao)
    .sort((a, b) => a - b)
  const ficam: Trecho[] = []
  novidades.slice(1).forEach((ate, i) => {
    const de = novidades[i]!
    if (ate - de < CENA_QUE_FICA_SEC) return
    const cena = p.cenas.find((c) => de + 0.01 >= c.start && de + 0.01 < c.end)
    // Ele na tela segura sozinho: nao e cena parada.
    if (p.rosto && cena && lugarDoBloco(cena, p.imagens[cena.imageIndex]?.path, p.rosto) === 'cheio') return
    ficam.push({ de, ate })
    if (ate - de > r.parado && falando(de, ate) >= 0.4) avisos.push({ tipo: 'parado', de, ate, texto: `A mesma cena por ${seg(ate - de)} enquanto você fala. Corte para outra, ou explique com uma arte.` })
  })

  // 4. O respiro: a voz para, a musica para, ou a cena fica.
  const vozes = juntar(p.palavras.map((w) => ({ de: w.start, ate: w.end })), VOZ_PARADA_SEC)
  const silencios = vozes.slice(1).map((v, i) => ({ de: vozes[i]!.ate, ate: v.de }))
  const vaos = trilhas.filter(ehMusica).flatMap((t) => vaosEm(trilhas, t.at + duracaoDoTrecho(t) + 0.01)).filter((v) => v.ate - v.de >= MUSICA_PARADA_SEC)
  const calmas = juntar([...silencios, ...vaos.map((v) => ({ de: v.de, ate: v.ate })), ...ficam], 0.1)
  if (r.respiro !== null && p.palavras.length > 0) {
    const marcos = [{ de: 0, ate: 0 }, ...calmas, { de: p.duracao, ate: p.duracao }]
    marcos.slice(1).forEach((c, i) => {
      const de = marcos[i]!.ate
      if (c.de - de > r.respiro!) avisos.push({ tipo: 'respiro', de, ate: c.de, texto: `De ${relogio(de)} a ${relogio(c.de)} sem nenhum respiro. Deixe uma cena falar, ou pare a música antes da frase que pesa.` })
    })
  }
  return { artes: juntar(clipes.filter((c) => ehArte(c.o)), 0), sons, calmas, avisos: avisos.sort((a, b) => a.de - b.de) }
}

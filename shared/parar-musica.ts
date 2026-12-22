import { duracaoDoTrecho, type TrechoDeAudioSalvo } from './contract'
import { EFEITO_ATE_SEC } from './encaixar-som'
import { faixaLivre } from './som-preso'

/**
 * (2.31) A MUSICA QUE PARA E VOLTA: o silencio antes da frase que pesa, com um
 * clique. A musica abre um vao e CONTINUA POR BAIXO: na volta ela esta onde
 * estaria se nunca tivesse parado, e a batida dela segue casada com os cortes.
 *
 * Nada de campo novo: sao dois pedacos do mesmo arquivo, com um buraco entre
 * eles. Puxar as bordas funciona como em qualquer clipe, e "voltar" os junta.
 */
type Trilha = Pick<TrechoDeAudioSalvo, 'id' | 'path' | 'faixa' | 'at' | 'durationSec' | 'inicioSec' | 'usarSec' | 'fadeInSec' | 'fadeOutSec' | 'presoA'>

/** Ela corta seca (6 centesimos so tiram o estalo) e volta subindo. */
export const PARA_SEC = 0.06
export const VOLTA_SEC = 0.35
/** Silencio mais curto que isto parece defeito, e nao escolha. */
export const MENOR_VAO_SEC = 0.35
/** Sobra menor que isto nao vira um pedaco: musica que toca um instante e some parece defeito. */
const SOBRA_ANTES_SEC = 0.4
const SOBRA_DEPOIS_SEC = 1.2

const fim = (t: Trilha): number => t.at + duracaoDoTrecho(t)
/** Um pedaco curto ainda e musica quando o arquivo dele e comprido (no short, a musica troca a cada poucos segundos). */
const ARQUIVO_DE_MUSICA_SEC = 25
/** Musica = o que toca comprido e nao esta preso num texto. Efeito e meme curto continuam tocando. */
export const ehMusica = (t: Trilha): boolean => !t.presoA && (duracaoDoTrecho(t) > EFEITO_ATE_SEC || (t.durationSec > ARQUIVO_DE_MUSICA_SEC && duracaoDoTrecho(t) > 1.5))

/** Quais musicas tocam em cima de `de`. */
export const musicasEm = <T extends Trilha>(trilhas: readonly T[], de: number): T[] => trilhas.filter((t) => ehMusica(t) && t.at < de + 1e-3 && fim(t) > de + 0.05)

/** Abre o silencio de `de` a `ate` nas musicas que tocam ali. A mesma lista de volta quando nao ha nenhuma. */
export function pararMusica<T extends Trilha>(trilhas: readonly T[], de: number, ate: number): readonly T[] {
  const alvos = new Set(musicasEm(trilhas, de).map((t) => t.id))
  if (alvos.size === 0 || ate - de < MENOR_VAO_SEC) return trilhas
  return trilhas.flatMap((t) => {
    if (!alvos.has(t.id)) return [t]
    const antes = de - t.at
    const depois = fim(t) - ate
    const saida: T[] = []
    if (antes > SOBRA_ANTES_SEC) saida.push({ ...t, usarSec: antes, fadeInSec: Math.min(t.fadeInSec, antes / 2), fadeOutSec: Math.min(PARA_SEC, antes / 2) })
    if (depois > SOBRA_DEPOIS_SEC) saida.push({ ...t, id: `${t.id}-v${Math.round(ate * 1000)}`, at: ate, inicioSec: t.inicioSec + (ate - t.at), usarSec: depois, fadeInSec: Math.min(VOLTA_SEC, depois / 2), fadeOutSec: Math.min(t.fadeOutSec, depois / 2) })
    return saida
  })
}

export interface Vao<T> {
  antes: T
  depois: T
  de: number
  ate: number
}

/** O silencio que esta em `t`: dois pedacos vizinhos da mesma musica, com o arquivo continuando por baixo. */
export function vaosEm<T extends Trilha>(trilhas: readonly T[], t: number): Vao<T>[] {
  const saida: Vao<T>[] = []
  for (const antes of trilhas) {
    if (antes.presoA || fim(antes) > t + 1e-3) continue
    const depois = trilhas.filter((x) => x.id !== antes.id && x.path === antes.path && x.faixa === antes.faixa && x.at >= fim(antes) - 1e-6).sort((a, b) => a.at - b.at)[0]
    if (!depois || depois.at < t - 1e-3 || depois.at - fim(antes) < 0.05) continue
    const pulou = depois.inicioSec - (antes.inicioSec + duracaoDoTrecho(antes))
    if (Math.abs(pulou - (depois.at - fim(antes))) > 0.03) continue
    saida.push({ antes, depois, de: fim(antes), ate: depois.at })
  }
  return saida
}

/** Fecha o silencio que esta em `t`: os dois pedacos voltam a ser um. */
export function voltarMusica<T extends Trilha>(trilhas: readonly T[], t: number): readonly T[] {
  const vaos = vaosEm(trilhas, t)
  if (vaos.length === 0) return trilhas
  const fora = new Set(vaos.map((v) => v.depois.id))
  const inteira = new Map(vaos.map((v) => [v.antes.id, { ...v.antes, usarSec: fim(v.depois) - v.antes.at, fadeOutSec: v.depois.fadeOutSec }]))
  return trilhas.filter((x) => !fora.has(x.id)).map((x) => inteira.get(x.id) ?? x)
}

/**
 * DE ONDE ATE ONDE: do comeco da palavra que esta na agulha ate o comeco da
 * frase seguinte. Sem fala ali, um segundo e meio a partir da agulha.
 */
export function silencioDaFala(palavras: readonly { text: string; start: number; end: number }[], agulha: number, duracao: number): { de: number; ate: number } {
  const perto = palavras.find((p) => Math.abs(p.start - agulha) <= 0.25) ?? palavras.find((p) => p.start <= agulha && p.end > agulha)
  const de = perto ? Math.max(0, perto.start - 0.03) : agulha
  let i = palavras.findIndex((p) => p.end > de + 0.05)
  if (i < 0) return { de, ate: Math.min(duracao, de + 1.5) }
  while (i < palavras.length - 1 && !/[.!?…]["'”’)]*$/.test(palavras[i]!.text)) i++
  const seguinte = palavras[i + 1]?.start
  return { de, ate: Math.min(duracao, Math.max(de + 0.6, seguinte ?? palavras[i]!.end + 0.4)) }
}

/** Quanto a musica desce quando continua por baixo da cena que fala. */
export const BAIXA_DB = -12
const PASSA_SEC = 0.25

/**
 * A MUSICA NA PAUSA, depois de `cortarNoPonto` e do mapa: ela acaba em `em` e
 * recomeca em `em + duracao`. 'para' = silencio, com a ponta suave dos dois
 * lados. 'baixa' = um pedaco dela, mais baixo, liga as duas pontas numa faixa
 * livre (e a volta continua dali, sem repetir). Musica que nao tem mais arquivo
 * para isso para, como na outra.
 *
 * `fecha` = a cena que fala acaba o video, neste segundo: a musica nao volta
 * depois dela; baixinha, vai ate o fim.
 */
export function musicaNaPausa<T extends Trilha & { gainDb: number }>(trilhas: readonly T[], em: number, duracao: number, jeito: 'para' | 'baixa', fecha: number | null = null): T[] {
  const saida: T[] = []
  const pontes: T[] = []
  for (const t of trilhas) {
    if (!t.presoA && Math.abs(fim(t) - em) < 2e-3 && trilhas.some((x) => x.id === `${t.id}+pausa${Math.round(em * 1000)}`)) {
      saida.push({ ...t, fadeOutSec: Math.min(PASSA_SEC, duracaoDoTrecho(t) / 2) })
      continue
    }
    if (!t.id.endsWith(`+pausa${Math.round(em * 1000)}`)) {
      saida.push(t)
      continue
    }
    const toca = duracaoDoTrecho(t)
    const volta = { ...t, fadeInSec: Math.min(jeito === 'baixa' ? PASSA_SEC : VOLTA_SEC, toca / 2) }
    const cabe = jeito === 'baixa' && t.inicioSec >= PASSA_SEC && t.inicioSec + duracao + toca <= t.durationSec + 1e-3
    if (fecha !== null) {
      const de = t.inicioSec - PASSA_SEC
      const usar = Math.min(fecha - em + PASSA_SEC, t.durationSec - de)
      if (jeito === 'baixa' && de >= 0 && usar > 1) pontes.push({ ...t, id: `${t.id}-ponte`, at: em - PASSA_SEC, inicioSec: de, usarSec: usar, gainDb: Math.max(-40, t.gainDb + BAIXA_DB), fadeInSec: PASSA_SEC, fadeOutSec: Math.min(0.6, usar / 2) })
      continue
    }
    if (!cabe) {
      saida.push(volta)
      continue
    }
    saida.push({ ...volta, inicioSec: t.inicioSec + duracao, usarSec: toca })
    pontes.push({ ...t, id: `${t.id}-ponte`, at: em - PASSA_SEC, inicioSec: t.inicioSec - PASSA_SEC, usarSec: duracao + 2 * PASSA_SEC, gainDb: Math.max(-40, t.gainDb + BAIXA_DB), fadeInSec: PASSA_SEC, fadeOutSec: PASSA_SEC })
  }
  for (const p of pontes) saida.push({ ...p, faixa: faixaLivre(saida, p.at, duracaoDoTrecho(p)) })
  return saida
}

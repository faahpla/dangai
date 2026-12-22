import { LUFS_DA_NARRACAO } from './loudness'

/**
 * O SOM QUE ENCAIXA SOZINHO (2.30): o ESTALO do som (onde ele bate) cai em cima
 * do corte, e nenhum efeito fica mais alto que a voz.
 *
 * Medido nos sons que ele deixou nos projetos: o estalo fica a menos de 0,06 s do
 * corte em tres de cada quatro -- era o que se acertava na mao, som por som.
 */

/** Mais longo que isto e musica, meme ou ambiente: nao se encaixa em corte. */
export const EFEITO_ATE_SEC = 8
/** Ate onde o som soltado e puxado para o corte. */
export const PUXA_ATE_SEC = 0.4
/** Som que cresce por mais tempo que isto (riser) nao vem para o corte pelo comeco dele. */
const CRESCE_SEC = 0.6

export interface MedidaParaEncaixar {
  ataqueSec?: number
  lufsMomentaneoMax: number | null
}

/** Onde o som bate, contado do comeco do TRECHO. undefined = som longo, sem medida, ou o pedaco nao tem o estalo. */
export function estaloDoTrecho(t: { durationSec: number; inicioSec: number; usarSec: number | null }, ataqueSec: number | undefined): number | undefined {
  const toca = t.usarSec ?? t.durationSec - t.inicioSec
  if (ataqueSec === undefined || toca > EFEITO_ATE_SEC) return undefined
  const dentro = ataqueSec - t.inicioSec
  return dentro < -0.01 || dentro > toca ? undefined : Math.max(0, dentro)
}

/**
 * Onde o som comeca para o estalo cair no corte. O corte e o mais perto de onde
 * ele soltou (o comeco do som, ou o proprio estalo). null = nenhum corte perto.
 */
export function encaixarNoCorte(
  som: { at: number; durationSec: number; inicioSec: number; usarSec: number | null },
  ataqueSec: number | undefined,
  cortes: readonly number[],
  puxa = PUXA_ATE_SEC,
): { at: number; corte: number } | null {
  const estalo = estaloDoTrecho(som, ataqueSec)
  if (estalo === undefined) return null
  let melhor: { corte: number; d: number } | null = null
  for (const corte of cortes) {
    const d = Math.min(Math.abs(corte - (som.at + estalo)), estalo <= CRESCE_SEC ? Math.abs(corte - som.at) : Infinity)
    if (d <= puxa && corte - estalo >= -1e-6 && (!melhor || d < melhor.d)) melhor = { corte, d }
  }
  return melhor ? { at: Math.max(0, melhor.corte - estalo), corte: melhor.corte } : null
}

/** Quanto o som fica acima (+) ou abaixo (-) da voz no video pronto, em dB. */
export function acimaDaVoz(lufsMomentaneoMax: number | null, gainDb: number): number | null {
  return lufsMomentaneoMax === null ? null : lufsMomentaneoMax + gainDb - LUFS_DA_NARRACAO
}

/** O volume para um efeito que entrou MAIS ALTO que a voz (4 dB abaixo dela); null = deixa como esta. */
export function volumeQueNaoCobreAVoz(lufsMomentaneoMax: number | null, gainDb: number): number | null {
  const a = acimaDaVoz(lufsMomentaneoMax, gainDb)
  return a === null || a <= 0 ? null : Math.max(-40, Math.round(gainDb - a - 4))
}

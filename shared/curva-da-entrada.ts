import { alcasDaEntrada, type CurvaDaEntrada } from './contract'

/**
 * AS CONTAS DO EDITOR DE CURVA (2.30): por um ponto SEM mudar o desenho, e a
 * forma de cada ponto. A curva em si (escalaDaEntrada) mora no contract, porque o
 * video tambem a usa.
 */

const arred = (v: number): number => Math.round(v * 10000) / 10000

/** Quantos pontos cabem (o mesmo teto do schema). */
export const PONTOS_MAX = 10

/**
 * Um ponto novo EM CIMA da linha: a curva continua identica, e so ganha um lugar
 * para puxar (e assim no After Effects e no CapCut). Parte a bezier do trecho em
 * duas (de Casteljau), e os vizinhos ficam com as alcas que ja tinham, agora
 * escritas -- senao o automatico deles mudaria o desenho.
 *
 * Devolve a curva e o lugar do ponto novo; null quando nao cabe.
 */
export function porPontoNaLinha(curva: CurvaDaEntrada, t: number): { curva: CurvaDaEntrada; indice: number } | null {
  if (curva.length >= PONTOS_MAX) return null
  const pts = [...curva].sort((a, b) => a.t - b.t)
  if (t <= pts[0]!.t + 0.015 || t >= pts.at(-1)!.t - 0.015) return null
  const alcas = alcasDaEntrada(pts)
  let i = 0
  while (t > pts[i + 1]!.t) i++
  const a = pts[i]!
  const b = pts[i + 1]!
  if (t - a.t < 0.015 || b.t - t < 0.015) return null

  type P = { t: number; v: number }
  const p0: P = { t: a.t, v: a.v }
  const p1: P = { t: a.t + alcas[i]!.sai.dt, v: a.v + alcas[i]!.sai.dv }
  const p2: P = { t: b.t + alcas[i + 1]!.ent.dt, v: b.v + alcas[i + 1]!.ent.dv }
  const p3: P = { t: b.t, v: b.v }
  const meio = (x: P, y: P, s: number): P => ({ t: x.t + (y.t - x.t) * s, v: x.v + (y.v - x.v) * s })
  const partir = (s: number): { q0: P; q2: P; r0: P; r1: P; m: P } => {
    const q0 = meio(p0, p1, s)
    const q1 = meio(p1, p2, s)
    const q2 = meio(p2, p3, s)
    const r0 = meio(q0, q1, s)
    const r1 = meio(q1, q2, s)
    return { q0, q2, r0, r1, m: meio(r0, r1, s) }
  }
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const s = (lo + hi) / 2
    if (partir(s).m.t < t) lo = s
    else hi = s
  }
  const { q0, q2, r0, r1, m } = partir((lo + hi) / 2)
  const alca = (de: P, ate: P): { dt: number; dv: number } => ({ dt: arred(ate.t - de.t), dv: arred(ate.v - de.v) })
  const inteira = (k: number): CurvaDaEntrada[number] => ({
    ...pts[k]!,
    ...(k > 0 ? { ent: { dt: arred(alcas[k]!.ent.dt), dv: arred(alcas[k]!.ent.dv) } } : {}),
    ...(k < pts.length - 1 ? { sai: { dt: arred(alcas[k]!.sai.dt), dv: arred(alcas[k]!.sai.dv) } } : {}),
  })
  // O automatico de um vizinho olha os vizinhos dele: escritos, os de perto nao mudam.
  const novos = pts.map((p, k) => (k >= i - 1 && k <= i + 2 ? inteira(k) : p))
  novos[i] = { ...novos[i]!, sai: alca(p0, q0) }
  novos[i + 1] = { ...novos[i + 1]!, ent: alca(p3, q2) }
  novos.splice(i + 1, 0, { t: arred(m.t), v: arred(m.v), ent: alca(m, r0), sai: alca(m, r1) })
  return { curva: novos, indice: i + 1 }
}

/** O ima do grafico: perto do tamanho normal (100%) o ponto gruda nele. */
export const IMA_DO_NORMAL = 0.025
export const comIma = (v: number): number => (Math.abs(v - 1) <= IMA_DO_NORMAL ? 1 : v)

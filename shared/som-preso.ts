import { duracaoDoTrecho, type TrechoDeAudioSalvo } from './contract'

/**
 * (2.31) O SOM PRESO NO TEXTO: o texto na palavra ja nasce com o som, e os dois
 * sao uma coisa so. Mover o texto leva o som, apagar o texto apaga o som. Conta
 * pura; quem observa o projeto e src/store/texto-na-palavra.ts.
 */
type Trilha = Pick<TrechoDeAudioSalvo, 'id' | 'at' | 'faixa' | 'durationSec' | 'inicioSec' | 'usarSec' | 'presoA'>

/** A primeira faixa sem nada naquele pedaco (e que nao esteja muda nem trancada). */
export function faixaLivre(trilhas: readonly Trilha[], at: number, toca: number, fora: readonly number[] = [], menosEste?: string, comeca = 0): number {
  const livre = (f: number): boolean => !fora.includes(f) && !trilhas.some((t) => t.id !== menosEste && t.faixa === f && at < t.at + duracaoDoTrecho(t) - 1e-3 && at + toca > t.at + 1e-3)
  if (livre(comeca)) return comeca
  let f = 0
  while (!livre(f)) f++
  return f
}

/** Os sons presos, levados para onde os textos deles estao. A mesma lista de volta quando nada muda. */
export function seguirTextos<T extends Trilha>(trilhas: readonly T[], textos: readonly { id: string; at: number }[], fora: readonly number[] = []): readonly T[] {
  const onde = new Map(textos.map((o) => [o.id, o.at]))
  let mudou = false
  let lista = [...trilhas]
  for (const t of trilhas) {
    if (!t.presoA) continue
    const doTexto = onde.get(t.presoA.id)
    if (doTexto === undefined) {
      lista = lista.filter((x) => x.id !== t.id)
      mudou = true
      continue
    }
    const at = Math.max(0, doTexto + t.presoA.depois)
    if (Math.abs(at - t.at) < 1e-4) continue
    const faixa = faixaLivre(lista, at, duracaoDoTrecho(t), fora, t.id, t.faixa)
    lista = lista.map((x) => (x.id === t.id ? { ...x, at, faixa } : x))
    mudou = true
  }
  return mudou ? lista : trilhas
}

/** Ele moveu o SOM: a distancia nova ate o texto passa a valer. */
export function novaDistancia<T extends Trilha>(trilhas: readonly T[], textos: readonly { id: string; at: number }[]): readonly T[] {
  const onde = new Map(textos.map((o) => [o.id, o.at]))
  let mudou = false
  const lista = trilhas.map((t) => {
    const doTexto = t.presoA ? onde.get(t.presoA.id) : undefined
    if (!t.presoA || doTexto === undefined || Math.abs(t.at - doTexto - t.presoA.depois) < 1e-4) return t
    mudou = true
    return { ...t, presoA: { ...t.presoA, depois: t.at - doTexto } }
  })
  return mudou ? lista : trilhas
}

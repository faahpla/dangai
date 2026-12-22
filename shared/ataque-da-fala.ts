/**
 * ONDE A PALAVRA COMECA DE VERDADE (2.30).
 *
 * "Com base na waveform tu consegue ver onde ta o pico do audio, o bloco deveria
 * comecar no mesmo lugar, e a legenda tambem." O sincronizador (wav2vec2) marca a
 * palavra em passos de 20 ms e costuma marcar DEPOIS de a voz subir: no exemplo
 * dele, o som em 18,655, a legenda em 18,685 e o bloco em 18,704. Tres pontos.
 *
 * Aqui o comeco da palavra encosta na SUBIDA do som ali perto. So quando ha uma
 * subida clara: no meio de uma frase corrida, sem vale nenhum entre as palavras,
 * a onda tambem nao mostra comeco, e fica o tempo do sincronizador.
 */

import { VIDEO_FPS, type Scene } from './contract'

/** De quanto em quanto tempo o volume e medido. */
export const PASSO_DO_VOLUME = 0.005

/** O volume (dB) a cada 5 ms, com janela de 10. */
export function volumeDaVoz(x: Float32Array, taxa: number): Float32Array {
  const passo = Math.round(taxa * PASSO_DO_VOLUME)
  const n = Math.max(0, Math.floor(x.length / passo) - 1)
  const db = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = i * passo; k < (i + 2) * passo; k++) s += x[k]! * x[k]!
    db[i] = 10 * Math.log10(s / (2 * passo) + 1e-10)
  }
  return db
}

/** Quanto antes e quanto depois da marca do sincronizador vale procurar. */
const ANTES = 0.12
const DEPOIS = 0.08
/** O som tem de subir isto (dB) em 15 ms para ser um comeco. */
const SUBIDA_MIN = 9

/** A subida mais clara perto de `t`, em segundos. null = nao ha uma. */
export function ataquePerto(db: Float32Array, t: number, de: number): number | null {
  const p = PASSO_DO_VOLUME
  const alvo = Math.round(t / p)
  const a = Math.max(6, Math.ceil(Math.max(de, t - ANTES) / p))
  const b = Math.min(db.length - 6, Math.floor((t + DEPOIS) / p))
  let melhor = -1
  let nota = SUBIDA_MIN
  for (let c = a; c <= b; c++) {
    const antes = (db[c - 1]! + db[c - 2]! + db[c - 3]!) / 3
    const depois = (db[c + 1]! + db[c + 2]! + db[c + 3]!) / 3
    // Perto da marca vale mais: a subida a 100 ms precisa ser bem mais forte.
    const n = depois - antes - Math.abs(c - alvo) * 0.35
    if (n > nota) {
      nota = n
      melhor = c
    }
  }
  if (melhor < 0) return null
  // Do meio da subida para o pe dela: o primeiro ponto que APARECE na onda. O
  // sopro antes da voz (20 dB abaixo) nao se ve, e nao e o comeco.
  let pico = -Infinity
  for (let c = melhor; c < Math.min(db.length, melhor + 10); c++) pico = Math.max(pico, db[c]!)
  let c = melhor
  while (c < melhor + 8 && c < db.length - 1 && db[c]! < pico - 14) c++
  // Descendo a ladeira, e so ela: sem silencio antes, para no vale entre as duas.
  while (c > a && db[c - 1]! >= pico - 14 && db[c - 1]! <= db[c]! + 1) c--
  return Math.max(c * p, de)
}

/**
 * As palavras com o comeco encostado no som. A ordem nunca muda, e o fim da
 * palavra de tras recua junto quando a seguinte comeca mais cedo.
 */
export function encostarNoSom<T extends { start: number; end: number }>(palavras: readonly T[], db: Float32Array): T[] {
  const saida = palavras.map((w) => ({ ...w }))
  for (let i = 0; i < saida.length; i++) {
    const w = saida[i]!
    const anterior = saida[i - 1]
    // Antes do fim da palavra de tras a subida e DELA: o "t" de "bonito" fecha a
    // boca e abre de novo, e parecia o comeco da palavra seguinte.
    const limite = anterior ? Math.max(anterior.end - 0.01, 0) : 0
    const t = ataquePerto(db, w.start, limite)
    if (t === null) continue
    const novo = Math.min(t, Math.max(w.end - 0.02, w.start))
    w.start = novo
    if (w.end < novo) w.end = novo
    if (anterior && anterior.end > novo) anterior.end = novo
  }
  return saida
}

/** O instante no quadro em que ele aparece: bloco e legenda na mesma linha. */
export const noQuadro = (t: number): number => Math.round(t * VIDEO_FPS) / VIDEO_FPS

/** Os cortes em cima dos quadros. Nenhum bloco fica com menos de um quadro. */
export function cenasNoQuadro(scenes: readonly Scene[]): Scene[] {
  const comeco = scenes.map((s, i) => (i === 0 ? s.start : noQuadro(s.start)))
  for (let i = 1; i < comeco.length; i++) comeco[i] = Math.max(comeco[i]!, comeco[i - 1]! + 1 / VIDEO_FPS)
  return scenes.map((s, i) => ({ ...s, start: comeco[i]!, end: i === scenes.length - 1 ? s.end : comeco[i + 1]! }))
}

/**
 * De um tempo velho para o novo, pelas palavras: quem estava em cima de uma
 * palavra continua em cima dela, e o que estava entre duas fica entre as duas.
 */
export function mapaDasPalavras(
  velhas: readonly { start: number }[],
  novas: readonly { start: number }[],
): (t: number) => number {
  const de: number[] = []
  const para: number[] = []
  for (let i = 0; i < Math.min(velhas.length, novas.length); i++) {
    const v = velhas[i]!.start
    const n = novas[i]!.start
    if (de.length > 0 && (v <= de.at(-1)! || n < para.at(-1)!)) continue
    de.push(v)
    para.push(n)
  }
  return (t) => {
    if (de.length === 0) return t
    if (t <= de[0]!) return Math.max(0, Math.min(t, para[0]!))
    let i = de.length - 1
    while (i > 0 && de[i]! > t) i--
    if (i === de.length - 1) return t + para[i]! - de[i]!
    return para[i]! + ((t - de[i]!) * (para[i + 1]! - para[i]!)) / (de[i + 1]! - de[i]!)
  }
}

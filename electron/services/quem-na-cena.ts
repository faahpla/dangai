import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { bancoDoAncut } from './mesclar'
import { nomesCanonicos } from './library'
import { abrirNpz, lerNpy, numeros, textoDoNpy } from './npz'

/**
 * QUEM E QUEM NO QUADRO (2.30): com dois personagens na cena, o enquadramento
 * segue o que a FRASE cita, e nao o de rosto maior.
 *
 * Nenhuma IA roda aqui: o motor de cortes ja deixou, por episodio, onde esta
 * cada rosto e a "assinatura" dele (metadata/face_cache.npz), e a de cada
 * personagem batizado (index.db). Comparar e uma conta. So leitura.
 *
 * Episodio so cortado (sem reconhecer) nao tem nada disso: sai vazio, e o
 * enquadramento fica com quem aparece mais.
 */

/** O centro (0..1) do rosto do citado em cada um dos tres instantes da cena. */
export type OndeEsta = ({ x: number; y: number } | null)[]

/** Medido em cenas de dois personagens: abaixo disto a assinatura erra de pessoa. */
const PARECE = 0.85
const DIFERENCA = 0.025

interface Episodio {
  caixas(cena: string): { x: number; y: number; w: number; h: number; v: Float32Array }[][]
  personagens: { nome: string; v: Float32Array }[]
}

const abertos = new Map<string, Episodio | null>()

const unitario = (v: Float32Array): Float32Array => {
  let s = 0
  for (const x of v) s += x * x
  const n = Math.sqrt(s) || 1
  return v.map((x) => x / n)
}
const igual = (a: Float32Array, b: Float32Array): number => {
  let s = 0
  for (let i = 0; i < a.length && i < b.length; i++) s += a[i]! * b[i]!
  return s
}
const chave = (n: string): string => n.normalize('NFC').trim().toLowerCase()

function personagensDoAnime(titulo: string): { nome: string; v: Float32Array }[] {
  const banco = bancoDoAncut()
  if (!banco || !titulo) return []
  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(banco, { readOnly: true })
    const linhas = db
      .prepare('SELECT c.name AS nome, c.embedding AS e FROM character c JOIN anime a ON a.id = c.anime_id WHERE a.title = ? AND c.embedding IS NOT NULL')
      .all(titulo) as { nome: string; e: Uint8Array }[]
    return linhas.flatMap((l) => {
      try {
        return [{ nome: l.nome, v: unitario(numeros(lerNpy(Buffer.from(l.e)))) }]
      } catch {
        return []
      }
    })
  } catch {
    return []
  } finally {
    db?.close()
  }
}

function abrirEpisodio(dir: string): Episodio | null {
  const ja = abertos.get(dir)
  if (ja !== undefined) return ja
  let ep: Episodio | null = null
  try {
    const cache = join(dir, 'metadata', 'face_cache.npz')
    if (existsSync(cache)) {
      const z = abrirNpz(readFileSync(cache))
      const meta = z.ler('__meta__')
      const indice = meta ? ((JSON.parse(textoDoNpy(meta)) as { index?: Record<string, { id: number }> }).index ?? {}) : {}
      const porQuadro = new Map(Object.entries(indice).map(([k, v]) => [basename(k.replace(/\\/g, '/')).toLowerCase(), v.id]))
      const cenas = JSON.parse(readFileSync(join(dir, 'metadata', 'shots.json'), 'utf8')) as { anime?: string }[]
      const canonico = nomesCanonicos(dir)
      ep = {
        personagens: personagensDoAnime(String(cenas.find((c) => c.anime)?.anime ?? '')).map((p) => ({ ...p, nome: canonico.get(p.nome) ?? p.nome })),
        caixas: (cena) =>
          [0, 1, 2].map((k) => {
            const id = porQuadro.get(`${cena}_${k}.jpg`.toLowerCase())
            const b = id === undefined ? null : z.ler(`a${id}:boxes`)
            const e = id === undefined ? null : z.ler(`a${id}:embs`)
            if (!b || !e || !(b.forma[0]! > 0)) return []
            const cx = numeros(b)
            const vs = numeros(e)
            const lado = e.forma[1] ?? 768
            return Array.from({ length: b.forma[0]! }, (_, i) => ({
              // Os keyframes do motor saem sempre em 1920x1080.
              x: cx[i * 4]! / 1920,
              y: cx[i * 4 + 1]! / 1080,
              w: cx[i * 4 + 2]! / 1920,
              h: cx[i * 4 + 3]! / 1080,
              v: unitario(vs.slice(i * lado, (i + 1) * lado)),
            }))
          }),
      }
    }
  } catch (e) {
    console.error('[quem-na-cena]', dir, e)
  }
  // Um video usa poucos episodios de cada vez: os ultimos ficam abertos (~4 MB cada).
  if (abertos.size >= 6) abertos.delete(abertos.keys().next().value!)
  abertos.set(dir, ep)
  return ep
}

/** Onde o citado esta na cena (clipe da Biblioteca). null = nao da para saber. */
export function ondeEstaOCitado(clipe: string, citados: readonly string[]): OndeEsta | null {
  if (citados.length === 0) return null
  const dir = dirname(dirname(clipe))
  if (basename(dirname(clipe)).toLowerCase() !== 'shots') return null
  const ep = abrirEpisodio(dir)
  if (!ep || ep.personagens.length === 0) return null
  const quer = new Set(citados.map(chave))
  if (!ep.personagens.some((p) => quer.has(chave(p.nome)))) return null
  let algum = false
  const onde = ep.caixas(basename(clipe).replace(/\.[^.]+$/, '')).map((caixas) => {
    let melhor: { x: number; y: number; n: number } | null = null
    for (const c of caixas) {
      let dele = 0
      let doOutro = 0
      for (const p of ep.personagens) {
        const n = igual(p.v, c.v)
        if (quer.has(chave(p.nome))) dele = Math.max(dele, n)
        else doOutro = Math.max(doOutro, n)
      }
      if (dele >= PARECE && dele - doOutro >= DIFERENCA && (!melhor || dele > melhor.n)) melhor = { x: c.x + c.w / 2, y: c.y + c.h / 2, n: dele }
    }
    if (melhor) algum = true
    return melhor ? { x: melhor.x, y: melhor.y } : null
  })
  return algum ? onde : null
}

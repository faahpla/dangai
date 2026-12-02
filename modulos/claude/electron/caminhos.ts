import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'

/**
 * (01/12) A volta dos caminhos curtos: as respostas dao `pasta` + o relativo
 * (`S01E05/shots/0058.mp4`); o Claude pode mandar esse relativo de volta (clipe,
 * arquivo, caminho...). Aqui ele vira o caminho inteiro: tenta as pastas que ja
 * foram ditas (guardadas em disco, sobrevivem a reabrir o Dangai) e as pastas dos
 * clipes do projeto aberto (e 2 acima). Achou em mais de um lugar = erro (nunca chuta).
 */

const MAXIMO = 60
let arquivo: string | null = null
let pastas: string[] = []

export function carregarPastas(pastaDeDados: string): void {
  arquivo = join(pastaDeDados, 'pastas-ditas.json')
  try {
    const v = JSON.parse(readFileSync(arquivo, 'utf8')) as unknown
    pastas = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    pastas = []
  }
}

/** Uma pasta que uma resposta acabou de usar (a mais recente vem primeiro). */
export function lembrarPasta(pasta: string | null): void {
  if (!pasta) return
  const chave = pasta.toLowerCase()
  pastas = [pasta, ...pastas.filter((p) => p.toLowerCase() !== chave)].slice(0, MAXIMO)
  if (arquivo) {
    try {
      writeFileSync(arquivo, JSON.stringify(pastas))
    } catch {
      // so um atalho: sem gravar, vale ate fechar o Dangai
    }
  }
}

/** As pastas onde um relativo pode morar: as ditas + as dos clipes do projeto (e 1-2 acima). */
export function pastasDoProjeto(caminhos: readonly string[]): string[] {
  const s = new Set<string>()
  for (const c of caminhos) {
    if (!c) continue
    let d = dirname(c)
    for (let k = 0; k < 3 && d && d !== dirname(d); k++) {
      s.add(d)
      d = dirname(d)
    }
  }
  return [...s]
}

/** O caminho inteiro de um relativo (ou o proprio, se ja e absoluto). */
export function resolverCaminho(c: string, doProjeto: readonly string[] = []): string {
  if (!c || isAbsolute(c) || /^[A-Za-z]:/.test(c)) return c
  const rel = c.replace(/\//g, '\\').replace(/^\\+/, '')
  const achados = new Map<string, string>()
  for (const p of [...pastas, ...doProjeto]) {
    const inteiro = join(p, rel)
    if (existsSync(inteiro)) achados.set(inteiro.toLowerCase(), inteiro)
  }
  if (achados.size === 1) return [...achados.values()][0]!
  if (achados.size > 1) {
    const l = [...achados.values()]
    throw new Error(`"${c}" existe em ${l.length} pastas (${l.slice(0, 3).join(' | ')}): mande mais do caminho (ex.: S01E05/shots/0058.mp4) ou ele inteiro.`)
  }
  throw new Error(`Nao achei "${c}" nas pastas ja ditas: mande o caminho inteiro (pasta + relativo).`)
}

const CHAVES_DE_CAMINHO = new Set(['clipe', 'arquivo', 'caminho', 'caminhos', 'arquivos', 'pasta'])

/** Os argumentos com todo caminho relativo trocado pelo inteiro (clipe, arquivo, caminho(s), arquivos). */
export function resolverArgumentos<T>(v: T, doProjeto: readonly string[], chave: string | null = null): T {
  if (typeof v === 'string') return (chave && CHAVES_DE_CAMINHO.has(chave) && chave !== 'pasta' ? resolverCaminho(v, doProjeto) : v) as T
  if (Array.isArray(v)) return v.map((x) => resolverArgumentos(x, doProjeto, chave)) as T
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, resolverArgumentos(x, doProjeto, k)])) as T
  }
  return v
}

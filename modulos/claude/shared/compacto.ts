/**
 * (01/12) RESPOSTAS ENXUTAS: o Levi viu o MCP "comendo token". Medido nas sessoes:
 * o que pesa e o caminho inteiro do clipe repetido em cada linha
 * (`G:\App Corte Cenas\Output\Fool Night\S01E05\shots\0058.mp4` ~ 25 tokens), o JSON
 * com recuo e o conselho do conferir repetido em cada cena. Nada de informacao sai:
 * - os caminhos viram relativos a UMA `pasta` (dita uma vez); a entrada aceita o
 *   relativo de volta (electron/caminhos.ts resolve);
 * - o conferir vira texto agrupado por tipo, com o conselho comum dito uma vez.
 */

const ABSOLUTO = /^(?:[A-Za-z]:[\\/]|\\\\)/
const ARQUIVO = /\.[A-Za-z0-9]{2,5}$/

const partes = (c: string): string[] => c.split(/[\\/]+/).filter(Boolean)

/** Os caminhos absolutos de arquivo dentro de um valor (strings em qualquer profundidade). */
function caminhosEm(v: unknown, saida: string[] = []): string[] {
  if (typeof v === 'string') {
    if (ABSOLUTO.test(v) && ARQUIVO.test(v)) saida.push(v)
  } else if (Array.isArray(v)) for (const x of v) caminhosEm(x, saida)
  else if (v && typeof v === 'object') for (const x of Object.values(v)) caminhosEm(x, saida)
  return saida
}

/**
 * A pasta comum dos caminhos, deixando `pais` pastas no relativo (`S01E05/shots/0058.mp4`
 * com 2): o nome solto `0058.mp4` existe em todo episodio e seria ambiguo. Null quando
 * nao vale a pena (menos de 2 caminhos, ou a pasta comum e so a raiz do disco).
 */
export function pastaComum(caminhos: readonly string[], pais = 2): string | null {
  if (caminhos.length < 2) return null
  const ps = caminhos.map(partes)
  let n = 0
  const primeira = ps[0]!
  while (n < primeira.length - 1 && ps.every((p) => n < p.length - 1 && p[n]!.toLowerCase() === primeira[n]!.toLowerCase())) n++
  // Deixa `pais` pastas (no minimo) em cada relativo.
  const menor = Math.min(...ps.map((p) => p.length - 1))
  n = Math.min(n, Math.max(0, menor - pais))
  if (n < 2) return null
  return primeira.slice(0, n).join('\\')
}

/** O relativo (com /, que no JSON nao vira \\) de um caminho dentro da pasta, ou o proprio caminho. */
export function relativo(caminho: string, pasta: string): string {
  const p = partes(caminho)
  const q = partes(pasta)
  if (q.length >= p.length || !q.every((x, i) => x.toLowerCase() === p[i]!.toLowerCase())) return caminho
  return p.slice(q.length).join('/')
}

function trocar(v: unknown, pasta: string): unknown {
  if (typeof v === 'string') return ABSOLUTO.test(v) && ARQUIVO.test(v) ? relativo(v, pasta) : v
  if (Array.isArray(v)) return v.map((x) => trocar(x, pasta))
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trocar(x, pasta)]))
  return v
}

/**
 * O valor com os caminhos relativos a uma pasta so (`pasta` no comeco do objeto).
 * Lista vira `{pasta, [chave]: lista}`. Sem pasta que valha: o valor como veio.
 */
export function comPasta(valor: unknown, chave = 'itens'): { valor: unknown; pasta: string | null } {
  const pasta = pastaComum(caminhosEm(valor))
  if (!pasta) return { valor, pasta: null }
  const trocado = trocar(valor, pasta)
  const corpo = Array.isArray(trocado) ? { [chave]: trocado } : (trocado as Record<string, unknown>)
  return { valor: { pasta, ...corpo }, pasta }
}

/** Tira do objeto os campos vazios ou no padrao (null, undefined, false, [], ou igual ao `padrao`). */
export function semPadrao<T extends Record<string, unknown>>(o: T, padrao: Record<string, unknown> = {}): Partial<T> {
  const saida: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === null || v === undefined || v === false) continue
    if (Array.isArray(v) && v.length === 0) continue
    if (k in padrao && JSON.stringify(padrao[k]) === JSON.stringify(v)) continue
    saida[k] = v
  }
  return saida as Partial<T>
}

/** listar_cenas enxuto: o que e igual em quase todas as cenas vai no "padrao", uma vez. */
export function cenasEnxutas(cenas: Record<string, unknown>[]): { padrao: Record<string, unknown>; cenas: Record<string, unknown>[] } {
  const maisComum = (k: string): unknown => {
    const n = new Map<string, number>()
    for (const c of cenas) if (c[k] !== undefined) n.set(JSON.stringify(c[k]), (n.get(JSON.stringify(c[k])) ?? 0) + 1)
    const [v] = [...n.entries()].sort((a, b) => b[1] - a[1])[0] ?? []
    return v === undefined ? undefined : JSON.parse(v)
  }
  const padrao: Record<string, unknown> = { entrada: 0, focoAutomatico: false }
  for (const k of ['efeito', 'intensidade', 'curva']) {
    const v = maisComum(k)
    if (v !== undefined) padrao[k] = v
  }
  return {
    padrao,
    cenas: cenas.map((c) => {
      const { fim: _fim, ...resto } = c
      return semPadrao(resto, padrao)
    }),
  }
}

// ------------------------------------------------------------- o conferir

export interface ProblemaParaTexto {
  cena?: number
  tipo: string
  nivel: 'erro' | 'aviso'
  msg: string
}

/**
 * Os problemas em texto: ERROS primeiro, depois avisos, agrupados por tipo. Quando
 * 2+ mensagens do mesmo tipo terminam com o MESMO conselho (o que vem depois do
 * ultimo ": "), ele e dito uma vez no titulo do grupo e cada cena fica so com a medida.
 */
export function problemasEmTexto(problemas: readonly ProblemaParaTexto[]): string[] {
  const linhas: string[] = []
  for (const nivel of ['erro', 'aviso'] as const) {
    const doNivel = problemas.filter((p) => p.nivel === nivel)
    if (!doNivel.length) continue
    linhas.push(nivel === 'erro' ? `ERROS (${doNivel.length}):` : `avisos (${doNivel.length}):`)
    const tipos = [...new Set(doNivel.map((p) => p.tipo))]
    for (const tipo of tipos) {
      const doTipo = doNivel.filter((p) => p.tipo === tipo).sort((a, b) => (a.cena ?? 0) - (b.cena ?? 0))
      // O conselho de cada mensagem: depois do ultimo ": " (fora de parenteses).
      const corte = (m: string): number => {
        let fundo = 0
        let ultimo = -1
        for (let i = 0; i < m.length - 1; i++) {
          const c = m[i]
          if (c === '(') fundo++
          else if (c === ')') fundo = Math.max(0, fundo - 1)
          else if (c === ':' && m[i + 1] === ' ' && fundo === 0) ultimo = i
        }
        return ultimo
      }
      const conselhos = new Map<string, number>()
      for (const p of doTipo) {
        const i = corte(p.msg)
        if (i > 0) {
          const c = p.msg.slice(i + 2)
          conselhos.set(c, (conselhos.get(c) ?? 0) + 1)
        }
      }
      const comum = [...conselhos.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
      const itens = doTipo.map((p) => {
        const i = corte(p.msg)
        const m = comum && i > 0 && p.msg.slice(i + 2) === comum ? p.msg.slice(0, i) : p.msg
        return p.cena ? `#${p.cena} ${m}` : m
      })
      if (comum) linhas.push(`- ${tipo} (${comum.replace(/\.$/, '')}):`, ...itens.map((x) => `  ${x}`))
      else linhas.push(...itens.map((x) => `- ${tipo}: ${x}`))
    }
  }
  return linhas
}

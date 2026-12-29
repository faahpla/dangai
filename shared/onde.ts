/**
 * (2.33) UM PONTO DO VIDEO, dito em segundos OU pelo que ele fala ali. Uma conta
 * so para todo pedido que chega de fora da tela (a mescla, os passos, o "editar"):
 *
 *   12.5                 segundos
 *   "o motivo dele"      o comeco dessas palavras (a 1a vez que ele diz)
 *   "espada#2"           a 2a vez
 *   "espada@30"          a 1a vez de 30 s em diante
 *   "fim:espada"         onde a palavra acaba
 *   "cena:5"             o comeco da cena 5 (contando de 1); "cena:5:fim", o fim dela
 *   "video:fim"          o fim do video
 *   "espada-0.24"        qualquer um deles, com segundos a mais ou a menos
 */
export type Onde = number | string

export interface PalavraNoTempo {
  text: string
  start: number
  end?: number
}

/** O que da para apontar: as palavras, as cenas e o tamanho do video. */
export interface Regua {
  palavras: readonly PalavraNoTempo[]
  cenas?: readonly { start: number; end: number }[]
  duracao: number
}

const limpa = (s: string): string[] =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter(Boolean)

/** As palavras (da primeira a ultima) que dizem isto, na `vez`-esima vez a partir de `desde`. null = nao diz. */
export function acharNaFala(oQue: string, palavras: readonly PalavraNoTempo[], vez = 1, desde = 0): { de: number; ate: number } | null {
  const alvo = limpa(oQue)
  if (alvo.length === 0) return null
  // "guarda-chuva" e uma palavra na transcricao e duas aqui: cada pedaco lembra de qual veio.
  const fala = palavras.flatMap((p, i) => limpa(p.text).map((t) => ({ t, i })))
  let falta = Math.max(1, Math.round(vez))
  for (let k = 0; k + alvo.length <= fala.length; k++) {
    if (palavras[fala[k]!.i]!.start < desde - 0.01) continue
    if (!alvo.every((a, n) => fala[k + n]!.t === a)) continue
    if (--falta === 0) return { de: fala[k]!.i, ate: fala[k + alvo.length - 1]!.i }
  }
  return null
}

/** Onde ele diz estas palavras (a `vez`-esima vez, contando de 1). null = nao diz. */
export function ondeDiz(oQue: string, palavras: readonly PalavraNoTempo[], vez = 1): number | null {
  const a = acharNaFala(oQue, palavras, vez)
  return a && palavras[a.de]!.start
}

const s2 = (v: number): string => `${v.toFixed(2)} s`

/** "espada#2", "espada@30": as palavras, a vez e a partir de quando. */
export function lerFala(texto: string, vez = 1): { texto: string; vez: number; desde: number } {
  const m = /^(.*?)\s*(?:#\s*(\d+)|@\s*(\d+(?:[.,]\d+)?))\s*$/.exec(texto)
  if (!m || !m[1]) return { texto, vez, desde: 0 }
  return { texto: m[1], vez: m[2] ? Number(m[2]) : vez, desde: m[3] ? Number(m[3].replace(',', '.')) : 0 }
}

/** As palavras de um pedido ("espada#2"), com o erro dito em portugues. */
export function palavrasDe(oQue: string, r: Pick<Regua, 'palavras'>, vez = 1): { de: number; ate: number } {
  const p = lerFala(oQue, vez)
  const a = acharNaFala(p.texto, r.palavras, p.vez, p.desde)
  if (a) return a
  const vezes = p.vez > 1 && acharNaFala(p.texto, r.palavras, 1, p.desde)
  throw new Error(`Não achei "${p.texto}"${p.vez > 1 ? ` pela ${p.vez}ª vez` : ''}${p.desde > 0 ? ` de ${s2(p.desde)} em diante` : ''} na narração${vezes ? ' (a fala tem isso menos vezes)' : ''}.`)
}

function semSoma(texto: string, r: Regua, vez: number): number {
  const cena = /^cena\s*:\s*(\d+)(?:\s*:\s*(fim|comeco))?$/i.exec(texto)
  if (cena) {
    const c = r.cenas?.[Number(cena[1]) - 1]
    if (!c) throw new Error(`Não existe a cena ${cena[1]} (o vídeo tem ${r.cenas?.length ?? 0}).`)
    return /fim/i.test(cena[2] ?? '') ? c.end : c.start
  }
  if (/^video\s*:\s*fim$/i.test(texto)) return r.duracao
  if (/^video\s*:\s*comeco$/i.test(texto)) return 0
  const fim = /^fim\s*:\s*(.+)$/i.exec(texto)
  if (fim) {
    const w = r.palavras[palavrasDe(fim[1]!, r, vez).ate]!
    return w.end ?? w.start
  }
  return r.palavras[palavrasDe(texto, r, vez).de]!.start
}

/** O instante de um ponto, em segundos do video. Erro claro se nao existe ou cai fora. */
export function instanteDe(onde: Onde, r: Regua, vez = 1): number {
  const dentro = (t: number, dito: string): number => {
    if (!Number.isFinite(t) || t < -0.05 || t > r.duracao + 0.05) throw new Error(`${dito} fica fora do vídeo (${s2(r.duracao)}).`)
    return Math.min(Math.max(t, 0), r.duracao)
  }
  if (typeof onde === 'number') return dentro(onde, `${onde} s`)
  const texto = String(onde).trim()
  if (texto === '') throw new Error('Diga o ponto: segundos, ou as palavras que ele fala ali.')
  try {
    return dentro(semSoma(texto, r, vez), `"${texto}"`)
  } catch (e) {
    // So depois de nao achar do jeito que veio: "sub-17" pode ser a propria palavra.
    const soma = /^(.+?)\s*([+-])\s*(\d+(?:[.,]\d+)?)\s*s?$/.exec(texto)
    if (soma) return dentro(semSoma(soma[1]!.trim(), r, vez) + (soma[2] === '-' ? -1 : 1) * Number(soma[3]!.replace(',', '.')), `"${texto}"`)
    if (/^\d+(?:[.,]\d+)?$/.test(texto)) return dentro(Number(texto.replace(',', '.')), `${texto} s`)
    throw e
  }
}

/**
 * Troca por segundos as palavras de um pedido antigo, que so entendia numero (o
 * "editar" do MCP): os campos de `campos` que vierem como texto, em qualquer fundura.
 */
export function ondesEmSegundos<T>(pedido: T, campos: ReadonlySet<string>, r: Regua): T {
  const ir = (v: unknown, chave: string | null): unknown => {
    if (typeof v === 'string' && chave !== null && campos.has(chave)) return instanteDe(v, r)
    if (Array.isArray(v)) return v.map((x) => ir(x, null))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ir(x, k)]))
    return v
  }
  return ir(pedido, null) as T
}

/**
 * (2.31) DEIXAR A CENA FALAR: a narracao espera e o anime toca com o som dele.
 * As contas, sem disco e sem tela: o que continua depois da cena do bloco, o que
 * eles dizem ali (a legenda do proprio episodio) e onde a fala acaba.
 */

export interface CenaQueContinua {
  path: string
  url: string
  nome: string
  durationSec: number
  /** Miniatura pequena (data URL). */
  thumb: string
}

export interface FalaDaCena {
  /** Em segundos, contados do comeco da primeira cena da lista. */
  inicio: number
  fim: number
  quem: string
  texto: string
}

export interface ContinuacaoDaCena {
  /** A cena do bloco e as seguintes do mesmo episodio, sem buraco entre elas. */
  cenas: CenaQueContinua[]
  falas: FalaDaCena[]
  /** A lingua da legenda achada. 'outra' = so havia em outra lingua. */
  idioma: 'pt' | 'outra' | null
}

/** Um pedaco de uma cena: o arquivo, e de onde ate onde. */
export interface PedacoDaCena {
  path: string
  de: number
  ate: number
}

/** Ate onde a lista vai. Mais que isto e assistir ao episodio, e nao um respiro no video. */
export const CONTINUA_ATE_SEC = 45
export const CONTINUA_ATE_CENAS = 16
/** A menor cena que fala. */
export const MENOR_FALA_SEC = 0.6

export const totalDas = (cenas: readonly { durationSec: number }[]): number => cenas.reduce((a, c) => a + c.durationSec, 0)

/** O trecho escolhido, cena por cena. Lasca de menos de dois quadros nao entra: seria um pisco. */
export function pedacosDe(cenas: readonly { path: string; durationSec: number }[], inicio: number, fim: number): PedacoDaCena[] {
  const saida: PedacoDaCena[] = []
  let em = 0
  for (const c of cenas) {
    const de = Math.max(0, inicio - em)
    const ate = Math.min(c.durationSec, fim - em)
    if (ate - de > 0.085) saida.push({ path: c.path, de, ate })
    em += c.durationSec
  }
  return saida
}

/** Onde a cena costuma dever parar: no fim dela, ou no fim da frase que estava no meio. */
export function fimSugerido(cenas: readonly { durationSec: number }[], falas: readonly FalaDaCena[], inicio: number): number {
  const total = totalDas(cenas)
  let em = 0
  let fim = total
  for (const c of cenas) {
    em += c.durationSec
    if (em - inicio >= 1.2) {
      fim = em
      break
    }
  }
  // Ninguem fala na primeira cena e a fala vem logo: vai ate ela.
  const aberta = falas.find((f) => f.inicio < fim - 0.05 && f.fim > fim + 0.05)
  if (aberta) fim = aberta.fim + 0.2
  return Math.min(total, Math.max(fim, inicio + MENOR_FALA_SEC), inicio + 12)
}

/** De onde ate onde a cena fala, sem ele mexer: do ponto em que o clipe parou no bloco ate o fim da fala. */
export function trechoSugerido(c: Pick<ContinuacaoDaCena, 'falas'> & { cenas: readonly { durationSec: number }[] }, inicioDoClipe: number): { de: number; ate: number } {
  // O clipe quase acabou no bloco: comeca na cena seguinte. Sem seguinte, do comeco dela.
  const primeira = c.cenas[0]?.durationSec ?? 0
  const de = primeira - inicioDoClipe < 0.35 ? (c.cenas.length > 1 ? primeira : 0) : inicioDoClipe
  return { de, ate: Math.min(totalDas(c.cenas), fimSugerido(c.cenas, c.falas, de)) }
}

/** Para onde a alca gruda: as trocas de cena e as pontas das falas. */
export function ancorasDa(cenas: readonly { durationSec: number }[], falas: readonly FalaDaCena[]): number[] {
  const a = [0]
  for (const c of cenas) a.push(a.at(-1)! + c.durationSec)
  for (const f of falas) a.push(f.inicio, f.fim)
  return a
}

// ------------------------------------------------------- a legenda do episodio

const segundos = (t: string): number => {
  const m = /(\d+):(\d+):(\d+)[.,](\d+)/.exec(t)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 10 ** m[4]!.length : -1
}

/** Tira os comandos de estilo e junta as linhas: aqui a fala vira um texto do video. */
const limpar = (t: string): string =>
  t
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\[Nnh]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Placa, letreiro e letra de musica nao sao fala. */
const NAO_E_FALA = /sign|placa|title|titulo|song|karaok|opening|ending|\bop\b|\bed\b|lyric|note|staff|credit/i

/** Le uma legenda ASS ou SRT. As falas saem na ordem, com quem fala (quando o arquivo diz). */
export function lerLegenda(bruto: string): FalaDaCena[] {
  const texto = bruto.replace(/^\uFEFF/, '').replace(/\r/g, '')
  const falas: FalaDaCena[] = []
  if (/^\[Events\]/m.test(texto) || /^Dialogue:/m.test(texto)) {
    const eventos = texto.slice(Math.max(0, texto.indexOf('[Events]')))
    const cols = (/^Format:\s*(.+)$/m.exec(eventos)?.[1] ?? 'Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text').split(',').map((c) => c.trim().toLowerCase())
    for (const linha of eventos.split('\n')) {
      if (!linha.startsWith('Dialogue:')) continue
      const partes = linha.slice(9).split(',')
      const campo = (nome: string): string => (partes[cols.indexOf(nome)] ?? '').trim()
      const dito = limpar(partes.slice(cols.length - 1).join(','))
      const quem = campo('name') || campo('actor')
      // Desenho vetorial (\p1) vira uma fila de numeros: nao e fala.
      if (!dito || NAO_E_FALA.test(campo('style')) || NAO_E_FALA.test(quem) || /\\p[1-9]/.test(linha)) continue
      falas.push({ inicio: segundos(campo('start')), fim: segundos(campo('end')), quem, texto: dito })
    }
  } else {
    for (const bloco of texto.split(/\n\s*\n/)) {
      const m = /([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/.exec(bloco)
      if (!m) continue
      const dito = limpar(m[3]!.replace(/\n/g, ' '))
      if (dito) falas.push({ inicio: segundos(m[1]!), fim: segundos(m[2]!), quem: '', texto: dito })
    }
  }
  return falas.filter((f) => f.inicio >= 0 && f.fim > f.inicio).sort((a, b) => a.inicio - b.inicio)
}

/** Qual das legendas do arquivo usar: a brasileira, qualquer portuguesa, ou a inglesa. `n` = a ordem dela entre as legendas. */
export function escolherLegenda(faixas: readonly { idioma: string; titulo: string; codec: string }[]): { n: number; idioma: 'pt' | 'outra' } | null {
  const texto = faixas.map((f, n) => ({ ...f, n })).filter((f) => /ass|ssa|subrip|srt|mov_text|webvtt|text/i.test(f.codec))
  const pt = texto.filter((f) => /^(por|pt|pob|ptb)/i.test(f.idioma) || /portug/i.test(f.titulo))
  const br = pt.find((f) => /braz|bras|pt-?br|\bbr\b/i.test(f.titulo))
  const escolhida = br ?? pt[0]
  if (escolhida) return { n: escolhida.n, idioma: 'pt' }
  const outra = texto.find((f) => /^en/i.test(f.idioma)) ?? texto[0]
  return outra ? { n: outra.n, idioma: 'outra' } : null
}

/** As falas que tocam no trecho [inicio, fim], cortadas nele e contadas do comeco dele. Fala repetida (duas camadas) fica uma vez. */
export function falasNoTrecho(falas: readonly FalaDaCena[], inicio: number, fim: number): FalaDaCena[] {
  const saida: FalaDaCena[] = []
  for (const f of falas) {
    const a = Math.max(f.inicio, inicio) - inicio
    const b = Math.min(f.fim, fim) - inicio
    if (b - a < 0.25) continue
    const ultima = saida.at(-1)
    if (ultima && ultima.texto === f.texto && a - ultima.fim < 0.1) {
      ultima.fim = Math.max(ultima.fim, b)
      continue
    }
    saida.push({ ...f, inicio: a, fim: b })
  }
  // Uma por vez na tela: a de tras termina quando a seguinte comeca.
  return saida.map((f, i) => ({ ...f, fim: Math.max(f.inicio + 0.25, Math.min(f.fim, saida[i + 1]?.inicio ?? Infinity)) }))
}

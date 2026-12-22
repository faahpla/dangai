import type { TextoDoClipe } from './contract'
import { temposDaFala, type PalavraDita } from './estilo-do-motion'

/**
 * (2.21) A ENTRADA do texto livre, em conta pura (sem fonte, sem React): o
 * Remotion desenha com ela e o teste a confere.
 */

/** Uma letra a cada tanto, no "digitar". */
export const SEG_POR_LETRA = 0.035
/** Uma palavra a cada tanto, no "palavras". */
export const SEG_POR_PALAVRA = 0.22

/** Quanto do texto ja apareceu (a animacao de entrada dele), em caracteres. */
export function letrasVisiveis(t: Pick<TextoDoClipe, 'animacao' | 'conteudo'>, segundos: number): number {
  const total = t.conteudo.length
  if (t.animacao === 'digitar') return Math.min(total, Math.floor(segundos / SEG_POR_LETRA) + 1)
  if (t.animacao === 'palavras') {
    const palavras = Math.floor(segundos / SEG_POR_PALAVRA) + 1
    // Ate o fim da N-esima palavra (os espacos e quebras contam como separador).
    const re = /\S+/g
    let achadas = 0
    let fim = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(t.conteudo)) !== null) {
      achadas += 1
      fim = m.index + m[0].length
      if (achadas >= palavras) return fim
    }
    return total
  }
  return total
}

// ------------------------------------------------- (2.31) o texto na palavra

export interface PalavraDoTexto {
  texto: string
  /** Entre *asteriscos*: sai na cor de destaque. */
  destaque: boolean
  /** Onde ela esta no texto limpo. */
  inicio: number
  fim: number
}

/**
 * O texto sem os asteriscos, e onde cada palavra dele esta. Sem cor de destaque
 * o asterisco e so um asterisco: texto de projeto antigo sai como sempre saiu.
 */
export function partesDoTexto(t: Pick<TextoDoClipe, 'conteudo' | 'corDoDestaque'>): { limpo: string; palavras: PalavraDoTexto[] } {
  let limpo = ''
  const aceso: boolean[] = []
  let dentro = false
  for (const c of t.conteudo) {
    if (c === '*' && t.corDoDestaque) {
      dentro = !dentro
      continue
    }
    limpo += c
    for (let i = 0; i < c.length; i++) aceso.push(dentro)
  }
  const palavras = [...limpo.matchAll(/\S+/g)].map((m) => ({ texto: m[0], destaque: aceso[m.index] === true, inicio: m.index, fim: m.index + m[0].length }))
  return { limpo, palavras }
}

export const seguePalavra = (a: TextoDoClipe['animacao']): boolean => a === 'fala' || a === 'uma'

/** A hora em que ele diz cada palavra deste texto, em segundos do clipe. null = nao segue a fala, ou nao e o que ele diz ali. */
export function falaDoTexto(t: TextoDoClipe, at: number, dur: number, palavras: readonly PalavraDita[]): number[] | null {
  if (!seguePalavra(t.animacao) || palavras.length === 0) return null
  return temposDaFala(partesDoTexto(t).palavras.map((p) => p.texto), palavras, at, dur)
}

/** Quando cada palavra aparece: na hora da fala; sem fala, num passo certo. A primeira nunca deixa a tela vazia. */
export function horaDasPalavras(animacao: TextoDoClipe['animacao'], n: number, fala: readonly number[] | null, dur: number): number[] {
  if (n === 0) return []
  const passo = animacao === 'uma' ? dur / n : Math.min(SEG_POR_PALAVRA, (dur * 0.7) / n)
  const h = fala && fala.length === n ? [...fala] : Array.from({ length: n }, (_, i) => i * passo)
  if (animacao === 'uma') h[0] = 0
  // Duas palavras na mesma hora (a conta do que nao casou): a de tras espera.
  for (let i = 1; i < n; i++) h[i] = Math.max(h[i]!, h[i - 1]!)
  return h
}

/** A ultima palavra que ja entrou; -1 = nenhuma. */
export function palavraAcesa(horas: readonly number[], t: number): number {
  let i = -1
  while (i + 1 < horas.length && horas[i + 1]! <= t + 1e-6) i++
  return i
}

// ------------------------------------------------------- de onde sai o texto

export interface PedacoDaFala {
  texto: string
  at: number
  ate: number
}

const FIM_DE_FRASE = /[.!?…]["'”’)]*$/
const PAUSA_NA_FALA = /[,;:]["'”’)]*$/
const semPontuacao = (s: string): string => s.replace(/^["'“‘(¿¡]+|[.,;:!?…"'”’)]+$/g, '')

/** A palavra que esta sendo dita (ou a proxima, na pausa). */
function indiceEm(palavras: readonly { start: number; end: number }[], t: number): number {
  const i = palavras.findIndex((p) => p.end > t + 0.02)
  return i < 0 ? palavras.length - 1 : i
}

/** As pequenas nao valem um texto gigante: fica a proxima palavra de verdade. */
const MIUDAS = new Set('a o e as os um uma de da do das dos em na no nas nos por pelo pela para pra com sem que se ao aos à às ou é foi era já mas nem seu sua seus suas ele ela isso esse essa este esta num numa'.split(' '))

/** Numero pede companhia: "CINCO" sozinho na tela nao diz nada, "CINCO MINUTOS" diz. */
const NUMERO = /^(\d[\d.,]*%?|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta|quarenta|cinquenta|cem|cento|mil|milh[aã]o|milh[oõ]es|primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|sext[oa]|s[eé]tim[oa]|oitav[oa]|non[oa]|d[eé]cim[oa]|[uú]ltim[oa])$/i

/** SO UMA PALAVRA (ou o numero e o que ele conta): a que ele diz na agulha, na tela ate a frase respirar (1,2 s no maximo). */
export function palavraNaAgulha(palavras: readonly { text: string; start: number; end: number }[], t: number): PedacoDaFala | null {
  if (palavras.length === 0) return null
  let i = indiceEm(palavras, t)
  for (let j = i; j < Math.min(palavras.length, i + 4); j++) {
    if (!MIUDAS.has(semPontuacao(palavras[j]!.text).toLowerCase())) {
      i = j
      break
    }
    // Nao passa para a frase seguinte.
    if (FIM_DE_FRASE.test(palavras[j]!.text)) break
  }
  const p = palavras[i]!
  let j = i
  while (j < palavras.length - 1 && !FIM_DE_FRASE.test(palavras[j]!.text)) j++
  const fimDaFrase = palavras[j + 1]?.start ?? palavras[j]!.end + 0.6
  const par = palavras[i + 1]
  const junto = par && NUMERO.test(semPontuacao(p.text)) && !/[,;:.!?…]["”')]*$/.test(p.text) && !MIUDAS.has(semPontuacao(par.text).toLowerCase()) ? par : null
  // Com duas, o tempo de ler a segunda depois de ouvi-la.
  const max = junto ? Math.max(1.2, junto.end - p.start + 0.7) : 1.2
  return { texto: semPontuacao(junto ? `${p.text} ${junto.text}` : p.text), at: p.start, ate: Math.min(p.start + max, Math.max(p.start + 0.8, fimDaFrase)) }
}

/**
 * A FRASE que ele diz na agulha, de ponto a ponto. Comprida demais para ler de
 * uma vez (mais de `max` palavras), fica o pedaco entre as virgulas.
 */
export function fraseNaAgulha(palavras: readonly { text: string; start: number; end: number }[], t: number, max = 12): PedacoDaFala | null {
  if (palavras.length === 0) return null
  const i = indiceEm(palavras, t)
  const achar = (fecha: RegExp): [number, number] => {
    let a = i
    while (a > 0 && !fecha.test(palavras[a - 1]!.text)) a--
    let b = i
    while (b < palavras.length - 1 && !fecha.test(palavras[b]!.text)) b++
    return [a, b]
  }
  let [a, b] = achar(FIM_DE_FRASE)
  if (b - a + 1 > max) {
    const quebra = new RegExp(`${FIM_DE_FRASE.source}|${PAUSA_NA_FALA.source}`)
    ;[a, b] = achar(quebra)
  }
  // Sem virgula nenhuma: o que cabe, a partir da agulha.
  if (b - a + 1 > max) {
    a = Math.max(a, i)
    b = Math.min(b, a + max - 1)
  }
  const depois = palavras[b + 1]?.start ?? palavras[b]!.end + 0.6
  return {
    texto: palavras.slice(a, b + 1).map((p) => p.text).join(' ').replace(/[.,;:]$/, ''),
    at: palavras[a]!.start,
    ate: Math.max(palavras[b]!.end + 0.1, Math.min(depois, palavras[b]!.end + 0.6)),
  }
}

// ------------------------------------------------------------- os jeitos

export type IdDoJeito = 'gigante' | 'brilho' | 'preto' | 'maquina'
export type SomPronto = 'impacto' | 'passagem'
export interface JeitoDoTexto {
  id: IdDoJeito
  nome: string
  dica: string
  /** De onde sai o que esta escrito quando ele nasce na agulha. */
  pega: 'palavra' | 'frase'
  som: SomPronto | null
  patch: Partial<TextoDoClipe>
}

const LIMPO: Partial<TextoDoClipe> = { contorno: 0, fundo: false, alinhar: 'centro', italico: false }

/**
 * OS QUATRO JEITOS, e so quatro: um para o golpe, um para explicar, um para a
 * frase que pesa e um para o momento triste (a mescla que ele aprovou).
 */
export const JEITOS_DO_TEXTO: readonly JeitoDoTexto[] = [
  {
    id: 'gigante', nome: 'Gigante', dica: 'A palavra enche a tela na hora em que é dita', pega: 'palavra', som: 'impacto',
    patch: { ...LIMPO, letra: 'alta', altura: 0.62, largura: 0.86, cor: '#ffffff', corDoDestaque: '#ff2d3a', sombra: 0.6, brilho: 0, tela: 0.4, animacao: 'batida', maiusculas: true },
  },
  {
    id: 'brilho', nome: 'Brilho', dica: 'A frase acende palavra por palavra, com a voz', pega: 'frase', som: null,
    patch: { ...LIMPO, letra: 'limpa', negrito: true, tamanho: 104, largura: 0.78, entrelinha: 1.12, cor: '#ffffff', corDoDestaque: '#ffd400', sombra: 0.5, brilho: 0.7, tela: 0.5, animacao: 'fala', maiusculas: false },
  },
  {
    id: 'preto', nome: 'Frase no preto', dica: 'A tela apaga e fica só a frase', pega: 'frase', som: 'impacto',
    patch: { ...LIMPO, letra: 'limpa', negrito: true, tamanho: 92, largura: 0.7, entrelinha: 1.15, cor: '#ffffff', corDoDestaque: '#ffd400', sombra: 0, brilho: 0, tela: 1, animacao: 'fala', maiusculas: false },
  },
  {
    id: 'maquina', nome: 'Máquina', dica: 'Letra por letra no preto, para o momento triste', pega: 'frase', som: null,
    patch: { ...LIMPO, letra: 'fonte', fonte: 'pc:Courier New', negrito: true, tamanho: 74, largura: 0.7, entrelinha: 1.3, cor: '#ffffff', corDoDestaque: '#ffd400', sombra: 0, brilho: 0, tela: 1, animacao: 'digitar', maiusculas: false },
  },
]

import type { ModeloDeMotion } from './motion'
import { ALERTA_SEC } from './spoiler'

/**
 * (2.26) ONDE CABE: o roteiro ja diz onde um texto na tela ajuda -- a primeira
 * vez que um nome aparece, um numero, o capitulo de onde a informacao saiu.
 * Aqui saem as sugestoes; quem poe e ele, uma a uma, com o clique.
 *
 * De proposito sao poucas e sem inventar: so o que foi dito, no maximo uma a
 * cada poucos segundos. Uma lista longa de sugestoes seria a propria poluicao.
 */
export interface Palavra {
  text: string
  start: number
  end: number
}
export interface Sugestao {
  at: number
  dur: number
  modelo: ModeloDeMotion
  titulo: string
  apoio: string
  extra: string
  /** Por que ali, em meia duzia de palavras. */
  motivo: string
  /** O trecho falado, para ele se achar. */
  fala: string
}

const semPonta = (t: string): string => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '')
const chave = (t: string): string => semPonta(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const fimDeFrase = (t: string): boolean => /[.!?…]["'”’)\]]*$/.test(t.trim())
const maiuscula = (t: string): boolean => /^\p{Lu}/u.test(semPonta(t))

/** Escritos com inicial maiuscula que nao sao nome de ninguem. */
const NAO_E_NOME = new Set('deus japao brasil internet reddit twitter tiktok youtube instagram netflix anime manga cap capitulo episodio temporada volume arco autor segundo ia tv'.split(' '))
const LIGA = new Set(['de', 'da', 'do', 'dos', 'das', 'of', 'the', 'no'])
const POR_EXTENSO = new Set('tres quatro cinco seis sete oito nove dez onze doze treze quatorze quinze vinte trinta quarenta cinquenta cem cento duzentos trezentos quinhentos mil milhao milhoes bilhao bilhoes'.split(' '))
const ORDINAIS: Record<string, number> = { primeiro: 1, primeira: 1, segundo: 2, segunda: 2, terceiro: 3, terceira: 3, quarto: 4, quarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6, setimo: 7, setima: 7 }
const ITEM = new Set('motivo razao ponto detalhe lugar pista prova erro exemplo teoria opcao diferenca fator'.split(' '))
const FONTES: Record<string, string> = { capitulo: 'Capítulo', episodio: 'Episódio', volume: 'Volume' }

export function sugestoesDoRoteiro(palavras: readonly Palavra[], duracao: number, ignorar: readonly string[] = []): Sugestao[] {
  const w = palavras.filter((p) => semPonta(p.text) !== '')
  const k = w.map((p) => chave(p.text))
  const comeca = w.map((_, i) => i === 0 || fimDeFrase(w[i - 1]!.text))
  const fora = new Set(ignorar.flatMap((x) => x.split(/\s+/)).map(chave).filter((x) => x.length > 2))
  const falaEm = (i: number): string => {
    let a = i
    while (a > 0 && !comeca[a] && i - a < 5) a--
    return w.slice(a, i + 8).map((p) => p.text.trim()).join(' ')
  }
  const saida: Sugestao[] = []
  const por = (i: number, s: Partial<Sugestao> & Pick<Sugestao, 'modelo' | 'titulo' | 'motivo'>, dur: number): void => {
    const at = Math.max(0, w[i]!.start - 0.05)
    if (at > duracao - 0.8) return
    saida.push({ at, dur: Math.min(dur, duracao - at), apoio: '', extra: '', fala: falaEm(i), ...s })
  }

  // --- Os nomes: em maiuscula no meio de uma frase, pelo menos uma vez no roteiro.
  const noMeio = new Set(w.flatMap((p, i) => (!comeca[i] && maiuscula(p.text) ? [k[i]!] : [])))
  const ehNome = (i: number): boolean =>
    i < w.length && maiuscula(w[i]!.text) && noMeio.has(k[i]!) && !NAO_E_NOME.has(k[i]!) && !fora.has(k[i]!) && !/\d/.test(k[i]!) && k[i]!.length > 1 && ORDINAIS[k[i]!] === undefined
  const vistos = new Set<string>()
  for (let i = 0; i < w.length; i++) {
    if (!ehNome(i)) continue
    let j = i
    const acaba = (x: number): boolean => /[,.;:!?…]["'”’)\]]*$/.test(w[x]!.text.trim())
    while (!acaba(j) && (ehNome(j + 1) || (LIGA.has(k[j + 1] ?? '') && ehNome(j + 2) && !acaba(j + 1)))) j += ehNome(j + 1) ? 1 : 2
    const partes = w.slice(i, j + 1).map((p) => semPonta(p.text))
    const nova = !k.slice(i, j + 1).some((x) => vistos.has(x))
    k.slice(i, j + 1).forEach((x) => vistos.add(x))
    // No gancho nao: ali a imagem e a legenda ja trabalham, e o titulo do video ja disse de quem e.
    const sigla = partes.every((x) => x.length <= 3 && x === x.toUpperCase())
    if (nova && !sigla && w[i]!.start >= 4) por(i, { modelo: 'nome', titulo: partes.join(' '), motivo: 'primeira vez que o nome aparece' }, 2.4)
    i = j
  }

  for (let i = 0; i < w.length; i++) {
    const t = semPonta(w[i]!.text)
    const antes = k[i - 1] ?? ''
    const depois = semPonta(w[i + 1]?.text ?? '')
    const numero = /^\d[\d.,]*%?$/.test(t)
    // --- De onde saiu: "no capitulo 331".
    if (numero && FONTES[antes]) {
      por(i - 1, { modelo: 'fonte', titulo: `${FONTES[antes]} ${t}`, motivo: 'de onde saiu a informação' }, 2.6)
      continue
    }
    // --- O numero que impressiona: com algarismo, ou escrito e acima de dois.
    if ((numero && !/^(19|20)\d\d$/.test(t) && t !== '1' && t !== '2') || (POR_EXTENSO.has(k[i]!) && !POR_EXTENSO.has(antes))) {
      let j = i
      while (POR_EXTENSO.has(k[j + 1] ?? '') || (k[j + 1] === 'e' && POR_EXTENSO.has(k[j + 2] ?? ''))) j++
      const valor = w.slice(i, j + 1).map((p) => semPonta(p.text)).join(' ')
      const unidade = j === i ? depois : semPonta(w[j + 1]?.text ?? '')
      if (!fimDeFrase(w[j]!.text) && unidade.length > 2 && !maiuscula(unidade)) por(i, { modelo: 'dado', titulo: valor, apoio: unidade.toLowerCase(), motivo: 'um número' }, 2.2)
      i = j
      continue
    }
    // --- O item da lista: "o segundo motivo".
    if (ORDINAIS[k[i]!] && ITEM.has(k[i + 1] ?? '')) {
      const total = Math.max(...k.map((x, n) => (ORDINAIS[x] && ITEM.has(k[n + 1] ?? '') ? ORDINAIS[x]! : 0)))
      if (total > 1) por(i, { modelo: 'passo', titulo: `${t.toLowerCase()} ${depois.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()), extra: `${ORDINAIS[k[i]!]}/${total}`, motivo: 'um item da lista' }, 2.6)
    }
  }
  // --- O assunto passa do anime ("no manga", "spoiler"): o alerta, uma vez so, no comeco da frase.
  const doManga = k.findIndex((x) => /^(spoilers?|mangas?)$/.test(x))
  if (doManga >= 0) {
    let a = doManga
    while (a > 0 && !comeca[a] && doManga - a < 14) a--
    por(a, { modelo: 'spoiler', titulo: 'SPOILER', apoio: 'do mangá', motivo: 'o assunto passa do anime' }, ALERTA_SEC)
  }
  return respirar(saida.sort((a, b) => a.at - b.at), duracao)
}

/** Nunca duas em cima da outra, e no maximo uma letra pequena a cada seis segundos, em media. */
function respirar(todas: readonly Sugestao[], duracao: number): Sugestao[] {
  const valor = (s: Sugestao): number => ({ spoiler: 6, fonte: 5, passo: 4, dado: 3, nome: 2 })[s.modelo as string] ?? 1
  const leves: Sugestao[] = []
  // O mesmo respiro que o medidor cobra (shared/equilibrio.ts): a sugestao nunca cria o aviso.
  const respiro = duracao > 180 ? 6 : 4
  const teto = Math.max(3, Math.round(duracao / 10))
  for (const s of [...todas].sort((a, b) => valor(b) - valor(a) || a.at - b.at)) {
    if (leves.length >= teto) break
    if (leves.every((o) => s.at >= o.at + o.dur + respiro || s.at + s.dur + respiro <= o.at)) leves.push(s)
  }
  return leves.sort((a, b) => a.at - b.at)
}

import { z } from 'zod'
import { imagemDoAnimeSchema } from './anime'

/**
 * (2.31) O QUADRO DA LISTA: o video longo que e uma lista ("as 5 formas do
 * Asta"). Um quadro com todos os itens apagados volta a cada item e acende o da
 * vez; no fim ele cresce ate virar a cena. Os itens moram no PROJETO, uma vez
 * so; cada clipe diz so QUAL acende. O que ja acendeu sai da ordem dos clipes na
 * linha do tempo: mover, apagar ou por uma pausa no meio acerta tudo sozinho.
 */

/** Mais que isto, cada painel vira uma tirinha sem rosto. */
export const MAX_ITENS = 30

export const itemDoQuadroSchema = z.object({
  id: z.string(),
  nome: z.string().max(80),
  imagem: imagemDoAnimeSchema.nullable().default(null),
})
export type ItemDoQuadro = z.infer<typeof itemDoQuadroSchema>

export const quadroDaListaSchema = z.object({
  /** Aparece quando o quadro abre sem acender ninguem. */
  titulo: z.string().max(120).default(''),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffc400'),
  itens: z.array(itemDoQuadroSchema).max(MAX_ITENS).default([]),
})
export type QuadroDaLista = z.infer<typeof quadroDaListaSchema>

/** O que o clipe guarda: qual item acende (null = abre apagado), e quando, em segundos do clipe. */
export const clipeDoQuadroSchema = z.object({ item: z.string().nullable().default(null), em: z.number().min(0).max(60).default(0.6) })
export type ClipeDoQuadro = z.infer<typeof clipeDoQuadroSchema>

/** O quadro ja resolvido para UM clipe: e o que o video recebe. */
export const quadroNaTelaSchema = z.object({
  titulo: z.string(),
  cor: z.string(),
  itens: z.array(z.object({ nome: z.string(), aceso: z.boolean(), imagem: imagemDoAnimeSchema.nullable() })),
  /** Quem acende neste clipe. -1 = ninguem. */
  atual: z.number().int(),
  em: z.number(),
  /** Outro quadro colado antes ou depois: um segue no outro, sem fechar e abrir de novo. */
  entra: z.boolean(),
  sai: z.boolean(),
})
export type QuadroNaTela = z.infer<typeof quadroNaTelaSchema>

interface ClipeNoTempo {
  id: string
  at: number
  /** Segundos na tela. */
  dur?: number
  quadro?: ClipeDoQuadro | undefined
}

/** O quadro como ele esta NESTE clipe: aceso o que os clipes de antes ja acenderam. */
export function quadroNoClipe(quadro: QuadroDaLista, clipes: readonly ClipeNoTempo[], id: string): QuadroNaTela | null {
  const c = clipes.find((x) => x.id === id)
  if (!c?.quadro || quadro.itens.length === 0) return null
  const antes = new Set(clipes.filter((x) => x.quadro?.item && x.id !== id && x.at < c.at - 1e-6).map((x) => x.quadro!.item))
  const atual = quadro.itens.findIndex((i) => i.id === c.quadro!.item)
  return {
    titulo: quadro.titulo,
    cor: quadro.cor,
    itens: quadro.itens.map((i, n) => ({ nome: i.nome, imagem: i.imagem, aceso: n !== atual && antes.has(i.id) })),
    atual,
    em: c.quadro.em,
    entra: !clipes.some((x) => x.quadro && x.id !== id && x.at < c.at && Math.abs(x.at + (x.dur ?? 0) - c.at) < 0.03),
    sai: !clipes.some((x) => x.quadro && x.id !== id && Math.abs(x.at - c.at - (c.dur ?? 0)) < 0.03),
  }
}

// ------------------------------------------------------------- os paineis

export interface Caixa {
  x: number
  y: number
  w: number
  h: number
  /** A coluna dela: a entrada e a saida andam em leque. */
  coluna: number
  linha: number
}

/** Quantas fileiras. Em pe, as mesmas contas com os lados trocados. */
export const fileiras = (n: number): number => (n <= 8 ? 1 : n <= 18 ? 2 : 3)

/**
 * Onde cada painel fica. `abre` (0..1) da espaco para o da vez, `cobre` (0..1)
 * faz ele tomar o quadro inteiro, empurrando os outros para fora.
 */
export function caixasDoQuadro(n: number, W: number, H: number, atual: number, abre: number, cobre: number, vao: number): Caixa[] {
  if (H > W) return caixasDoQuadro(n, H, W, atual, abre, cobre, vao).map((c) => ({ x: c.y, y: c.x, w: c.h, h: c.w, coluna: c.coluna, linha: c.linha }))
  const f = fileiras(n)
  // As fileiras de cima levam a sobra: 11 itens = 6 + 5.
  const porFila = Array.from({ length: f }, (_, l) => Math.floor(n / f) + (l < n % f ? 1 : 0))
  let k = 0
  const linhaDo: { l: number; c: number }[] = []
  porFila.forEach((q, l) => {
    for (let c = 0; c < q; c++) linhaDo[k++] = { l, c }
  })
  const onde = linhaDo[atual]
  // O da vez fica com pouco menos da metade da fileira, e a fileira dele cresce um pouco.
  const peso = onde ? 1 + (Math.max(1.5, (0.46 / 0.54) * (porFila[onde.l]! - 1)) - 1) * abre : 1
  const pesoDaFila = onde && f > 1 ? 1 + 0.7 * abre : 1
  const alturas = porFila.map((_, l) => (l === onde?.l ? pesoDaFila : 1))
  const somaH = alturas.reduce((a, b) => a + b, 0)
  const caixas: Caixa[] = []
  let y = 0
  porFila.forEach((q, l) => {
    const h = ((H - vao * (f - 1)) * alturas[l]!) / somaH
    const soma = q - 1 + (l === onde?.l ? peso : 1)
    let x = 0
    for (let c = 0; c < q; c++) {
      const w = ((W - vao * (q - 1)) * (l === onde?.l && c === onde.c ? peso : 1)) / soma
      caixas.push({ x, y, w, h, coluna: c, linha: l })
      x += w + vao
    }
    y += h + vao
  })
  if (!onde || cobre <= 0) return caixas
  const a = caixas[atual]!
  const novo = { x: a.x * (1 - cobre), y: a.y * (1 - cobre), w: a.w + (W - a.w) * cobre, h: a.h + (H - a.h) * cobre }
  return caixas.map((c, i) => {
    if (i === atual) return { ...c, ...novo }
    let { x: cx, y: cy } = c
    if (c.linha === onde.l) cx += c.coluna < onde.c ? novo.x - a.x : novo.x + novo.w - (a.x + a.w)
    else cy += c.linha < onde.l ? novo.y - a.y : novo.y + novo.h - (a.y + a.h)
    return { ...c, x: cx, y: cy }
  })
}

/** Onde a foto fica dentro do painel: cobre tudo, com o rosto no meio. Com o painel do tamanho do quadro, e a cena inteira. */
export function fotoNoPainel(img: { largura: number; altura: number; rosto: { x: number; y: number } }, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const e = Math.max(w / img.largura, h / img.altura)
  const fw = img.largura * e
  const fh = img.altura * e
  const prende = (v: number, menor: number): number => Math.min(0, Math.max(menor, v))
  return { x: prende(w / 2 - img.rosto.x * fw, w - fw), y: prende(h * 0.42 - img.rosto.y * fh, h - fh), w: fw, h: fh }
}

// ------------------------------------------------------- achar na narracao

interface Palavra {
  text: string
  start: number
  end: number
}
const simples = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const MIUDAS = new Set(['a', 'o', 'as', 'os', 'e', 'de', 'do', 'da', 'dos', 'das', 'um', 'uma', 'em', 'no', 'na', 'com', 'para', 'por', 'the', 'of'])
const ORDINAIS = [
  ['primeira', 'primeiro'], ['segunda', 'segundo'], ['terceira', 'terceiro'], ['quarta', 'quarto'], ['quinta', 'quinto'],
  ['sexta', 'sexto'], ['setima', 'setimo'], ['oitava', 'oitavo'], ['nona', 'nono'], ['decima', 'decimo'],
]
/** De um item ao seguinte: nome dito antes disso e a abertura citando todos de uma vez. */
const RESPIRO_SEC = 4

export interface AchadoNaFala {
  /** Quando o nome comeca a ser dito. */
  at: number
  /** Onde comeca a frase dele. */
  frase: number
}

/**
 * Onde cada item e apresentado: o nome dele na fala (ou "a segunda...", na
 * ordem), sempre depois do anterior. null = ele nao diz: vai na mao.
 */
export function acharNaFala(nomes: readonly string[], palavras: readonly Palavra[]): (AchadoNaFala | null)[] {
  const ditas = palavras.map((p) => simples(p.text))
  const inicioDaFrase = palavras.map((_, i) => {
    let k = i
    while (k > 0 && !/[.!?…:]["”')]*$/.test(palavras[k - 1]!.text)) k--
    return k
  })
  const candidatos = nomes.map((nome, n) => {
    const quer = nome.split(/\s+/).map(simples).filter((t) => t && !MIUDAS.has(t))
    const lista: { i: number; nota: number }[] = []
    palavras.forEach((_, i) => {
      let nota = 0
      if (quer.length > 0 && quer.includes(ditas[i]!)) {
        // Quantas palavras do nome aparecem juntas, a partir daqui.
        const janela = ditas.slice(i, i + quer.length + 3)
        const parte = quer.filter((q) => janela.includes(q)).length / quer.length
        if (parte >= 0.6) nota = parte
      }
      if (nomes.length >= 2 && ORDINAIS[n]?.includes(ditas[i]!) && i - inicioDaFrase[i]! <= 3) nota = Math.max(nota, 0.7)
      if (nota === 0) return
      // Apresentar e dizer o nome no comeco da frase; no meio dela, pode ser so uma lembranca.
      lista.push({ i, nota: nota + (i - inicioDaFrase[i]! <= 6 ? 0.35 : 0) })
    })
    return lista
  })
  /*
   * A melhor corrente em ordem: cada item depois do anterior, com um respiro.
   * Empate fica com o que foi dito primeiro.
   */
  type Fim = { t: number; nota: number; escolha: (number | null)[] }
  let fins: Fim[] = [{ t: -Infinity, nota: 0, escolha: [] }]
  for (const lista of candidatos) {
    const novos: Fim[] = fins.map((f) => ({ ...f, escolha: [...f.escolha, null] }))
    for (const c of lista) {
      const t = palavras[c.i]!.start
      let melhor: Fim | null = null
      for (const f of fins) if (f.t + RESPIRO_SEC <= t && (!melhor || f.nota > melhor.nota)) melhor = f
      if (melhor) novos.push({ t, nota: melhor.nota + c.nota, escolha: [...melhor.escolha, c.i] })
    }
    // So interessa quem acaba antes OU soma mais.
    novos.sort((a, b) => a.t - b.t || b.nota - a.nota)
    fins = []
    let teto = -1
    for (const f of novos)
      if (f.nota > teto + 1e-9) {
        fins.push(f)
        teto = f.nota
      }
  }
  const escolha = fins.at(-1)?.escolha ?? nomes.map(() => null)
  return escolha.map((i) => (i === null ? null : { at: palavras[i]!.start, frase: palavras[inicioDaFrase[i]!]!.start }))
}

/** Do acender ate o fim do clipe: da para ler o nome e ver o painel virar a cena. */
const DEPOIS_SEC = 1.75
/** O menor tempo do quadro na tela antes de acender: o leque precisa assentar. */
export const ANTES_SEC = 0.6

/**
 * O clipe de um item: entra no comeco da frase (se for perto) e acende NO nome.
 * O fim vai para um corte que esteja perto, e o painel cresce ate a cena de la.
 */
export function clipeDoItem(a: AchadoNaFala, cortes: readonly number[], fimDoVideo: number): { at: number; em: number; dur: number } {
  const at = Math.max(0, a.at - a.frase >= ANTES_SEC && a.at - a.frase <= 2.2 ? a.frase : a.at - ANTES_SEC)
  let fim = a.at + DEPOIS_SEC
  const corte = cortes.filter((c) => c > a.at + 1.1 && c < a.at + 2.7).sort((x, y) => Math.abs(x - fim) - Math.abs(y - fim))[0]
  if (corte !== undefined) fim = corte
  fim = Math.min(fim, fimDoVideo)
  return { at, em: Math.max(0, a.at - at), dur: Math.max(0.5, fim - at) }
}

// ------------------------------------------------------------ os capitulos

export interface Capitulo {
  at: number
  nome: string
}
export const relogio = (t: number): string => {
  const s = Math.floor(t + 1e-6)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const d = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${d}` : `${m}:${d}`
}

/** Cada capitulo do YouTube tem de durar 10 s, sao pelo menos 3, e o primeiro e em 0:00. */
export const MENOR_CAPITULO_SEC = 10

/**
 * Os capitulos do video: os itens da lista, ou os marcadores com nome quando nao
 * ha lista. `falta` = por que o YouTube nao aceitaria.
 */
export function capitulosDo(quadro: QuadroDaLista | null, clipes: readonly ClipeNoTempo[], marcadores: readonly { at: number; nota?: string | undefined }[], duracao: number): { capitulos: Capitulo[]; falta: string | null } {
  const daLista = (quadro?.itens ?? [])
    .map((i) => ({ nome: i.nome, at: Math.min(...clipes.filter((c) => c.quadro?.item === i.id).map((c) => c.at)) }))
    .filter((c) => Number.isFinite(c.at))
  const brutos = (daLista.length > 0 ? daLista : marcadores.filter((m) => m.nota?.trim()).map((m) => ({ nome: m.nota!.trim(), at: m.at }))).sort((a, b) => a.at - b.at)
  if (brutos.length === 0) return { capitulos: [], falta: null }
  const capitulos = brutos[0]!.at < MENOR_CAPITULO_SEC ? [{ ...brutos[0]!, at: 0 }, ...brutos.slice(1)] : [{ at: 0, nome: 'Introdução' }, ...brutos]
  const curto = capitulos.find((c, i) => (capitulos[i + 1]?.at ?? duracao) - c.at < MENOR_CAPITULO_SEC)
  const falta = capitulos.length < 3 ? 'O YouTube só mostra capítulos com 3 ou mais.' : curto ? `“${curto.nome}” tem menos de 10 segundos, e o YouTube não aceita.` : null
  return { capitulos, falta }
}
export const textoDosCapitulos = (c: readonly Capitulo[]): string => c.map((x) => `${relogio(x.at)} ${x.nome}`).join('\n')

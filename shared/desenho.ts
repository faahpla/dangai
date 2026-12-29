import { z } from 'zod'
import { VIDEO_FPS } from './contract'
import { acharNaFala, lerFala, type PalavraNoTempo } from './onde'

/**
 * (2.33) O DESENHO ANIMADO: um codigo que desenha o quadro de um instante, gravado
 * como clipe comum. O clipe e o codigo ficam em "Imagens", na pasta do video:
 *
 *   Imagens/Capa 05.mp4                 o clipe (para ele, um clipe como outro)
 *   Imagens/Desenhos/Capa/desenho.json  a receita: codigo, imagens, momentos, clipes
 *
 * Nada entra no projeto: um Dangai antigo ve so o clipe. Abrir um projeto LE a
 * receita e nunca roda o codigo; quem roda e o Regravar (ou o Claude), isolado
 * (electron/services/gravador.ts).
 *
 * O RELOGIO e um so, o do video: o quadro N do video e sempre `t = N / 24`, em
 * qualquer clipe do mesmo desenho. Por isso dois clipes seguidos emendam sem pulo.
 *
 * OS MOMENTOS sao presos a PALAVRAS. Ao gravar guarda-se onde cada um caiu; se a
 * voz ou os tempos mudam, a palavra sai do lugar em que foi desenhada, e o clipe
 * esta desatualizado.
 */

export const PASTA_DOS_DESENHOS = 'Desenhos'
export const RECEITA = 'desenho.json'
/** Quadros a mais em cada ponta do clipe: a transicao come dali. */
export const FOLGA_DO_CLIPE = 14
/** Um clipe de desenho nao passa disto (s): e uma cena, nao um video. */
export const CLIPE_MAXIMO_SEC = 40
/** Quanto a palavra pode sair do lugar sem ninguem ver (s). */
export const TOLERANCIA_SEC = 0.06

/** Um nome de arquivo solto: nunca um caminho (a receita pode ter vindo no projeto de outra pessoa). */
const nomeDeArquivo = z.string().regex(/^(?!\.)[^\\/:*?"<>|\u0000-\u001f]{1,120}$/)
/** O nome que uma imagem ou um momento tem no codigo: `img.capa`, `em.espada`. */
export const NOME_NO_CODIGO = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/

export const clipeDoDesenhoSchema = z.object({
  /** O nome do arquivo, dentro de Imagens. */
  arquivo: nomeDeArquivo,
  /** O instante do VIDEO no primeiro quadro do arquivo, quando foi gravado. */
  de: z.number(),
  quadros: z.number().int().positive(),
  /** Onde cada momento estava, em segundos do video, quando foi gravado. */
  momentos: z.record(z.string(), z.number()),
})
export type ClipeDoDesenho = z.infer<typeof clipeDoDesenhoSchema>

export const desenhoSchema = z.object({
  versao: z.number().int(),
  nome: nomeDeArquivo,
  codigo: nomeDeArquivo,
  /** O apoio com que foi gravado: regravar daqui a um ano da o mesmo desenho. */
  apoio: nomeDeArquivo,
  /** nome no codigo -> arquivo na pasta do desenho. */
  imagens: z.record(z.string().regex(NOME_NO_CODIGO), nomeDeArquivo),
  /** nome no codigo -> a palavra ("espada", "fim:espada", "espada+0.2"). */
  momentos: z.record(z.string().regex(NOME_NO_CODIGO), z.string()),
  fundo: z.enum(['cheio', 'transparente']),
  largura: z.number().int().positive(),
  altura: z.number().int().positive(),
  clipes: z.array(clipeDoDesenhoSchema),
})
export type Desenho = z.infer<typeof desenhoSchema>
/** A receita lida do disco, com a pasta do video dela. */
export interface DesenhoNoDisco extends Desenho {
  /** A pasta "Imagens" em que estao os clipes. */
  pasta: string
  /** A pasta da receita: Imagens/Desenhos/<esta>. */
  receita: string
}

/** O que o gravador precisa para desenhar: a receita aberta, com os caminhos inteiros. */
export interface ReceitaAberta {
  codigo: string
  /** null = o apoio desta versao. */
  apoio: string | null
  imagens: Record<string, string>
  momentos: Record<string, string>
  fundo: Desenho['fundo']
}

export interface PedidoDeFotos {
  receita: ReceitaAberta
  momentos: Record<string, number>
  largura: number
  altura: number
  instantes: number[]
  /** O quadro do video em cada instante, para ver o desenho transparente no lugar. */
  fundos: Uint8Array[] | null
  escala: number
}
export interface FotosDoDesenho {
  fotos: Uint8Array[]
  /** O que a pagina reclamou (erros, console, tentativa de abrir a rede). */
  queixas: string[]
  /** O mesmo quadro saiu diferente fora de ordem: a emenda pularia. */
  mudaSozinho: boolean
}
export interface PedidoDeGravacao {
  /** A pasta do video (a da narracao). */
  pastaDoVideo: string
  nome: string
  receita: ReceitaAberta
  /** Regravar: a pasta da receita que ja existe, sem criar outra. */
  naReceita: string | null
  momentos: Record<string, number>
  largura: number
  altura: number
  clipes: { nome: string; deQuadro: number; quadros: number }[]
}
export interface DesenhoGravado {
  /** Os arquivos, na ordem pedida. */
  arquivos: string[]
  desenho: DesenhoNoDisco
  queixas: string[]
}
export interface ProgressoDoDesenho {
  nome: string
  feitos: number
  total: number
}

export interface PalavraDoMomento {
  texto: string
  fim: boolean
  soma: number
  /** Qual vez ele diz, so na primeira conta: depois vale a que estiver mais perto. */
  vez: number
  desde: number
}

/** "espada#2+0.2": as palavras, a ponta e a soma. Momento em segundos nao vale: nao anda com a voz. */
export function lerMomento(nome: string, dito: unknown, palavras: readonly PalavraNoTempo[]): PalavraDoMomento {
  const texto = typeof dito === 'string' ? dito.trim() : ''
  if (texto === '' || /^[\d.,]+\s*s?$/.test(texto) || /^(cena|video)\s*:/i.test(texto))
    throw new Error(`O momento "${nome}" tem de ser preso a uma palavra que ele fala: "espada", "fim:espada", "espada#2" ou "espada+0.2". Assim ele acompanha a voz.`)
  const ler = (t: string, soma: number): PalavraDoMomento => {
    const m = /^fim\s*:\s*(.+)$/i.exec(t)
    const f = lerFala(m ? m[1]! : t)
    return { texto: f.texto, fim: m !== null, soma, vez: f.vez, desde: f.desde }
  }
  const inteiro = ler(texto, 0)
  if (acharNaFala(inteiro.texto, palavras)) return inteiro
  const s = /^(.+?)\s*([+-])\s*(\d+(?:[.,]\d+)?)\s*s?$/.exec(texto)
  return s ? ler(s[1]!.trim(), (s[2] === '-' ? -1 : 1) * Number(s[3]!.replace(',', '.'))) : inteiro
}

/** Todos os instantes em que ele diz isto (ja com a soma). */
export function vezesDoMomento(p: PalavraDoMomento, palavras: readonly PalavraNoTempo[]): number[] {
  const saida: number[] = []
  for (let vez = 1; vez < 400; vez++) {
    const a = acharNaFala(p.texto, palavras, vez)
    if (!a) break
    const w = palavras[p.fim ? a.ate : a.de]!
    saida.push((p.fim ? (w.end ?? w.start) : w.start) + p.soma)
  }
  return saida
}

/** Os momentos do pedido, em segundos do video. */
export function momentosEmSegundos(momentos: Readonly<Record<string, unknown>>, palavras: readonly PalavraNoTempo[]): Record<string, number> {
  const saida: Record<string, number> = {}
  for (const [nome, dito] of Object.entries(momentos)) {
    const p = lerMomento(nome, dito, palavras)
    const w = acharNaFala(p.texto, palavras, p.vez, p.desde)
    if (!w) throw new Error(`O momento "${nome}": não achei "${p.texto}"${p.vez > 1 ? ` pela ${p.vez}ª vez` : ''} na narração.`)
    const q = palavras[p.fim ? w.ate : w.de]!
    saida[nome] = r3((p.fim ? (q.end ?? q.start) : q.start) + p.soma)
  }
  return saida
}
const r3 = (n: number): number => Math.round(n * 1000) / 1000

/** Um lugar do video em que um clipe do desenho toca: uma metade de cena, ou um clipe da faixa. */
export interface UsoDoClipe {
  arquivo: string
  /** De quando a quando ele aparece, em segundos do video. */
  de: number
  ate: number
  /** O ponto de entrada no arquivo, e a velocidade. */
  entrada: number
  velocidade: number
}

export interface EstadoDoUso {
  estado: 'em-dia' | 'desatualizado'
  /** Os momentos que sairam do lugar: quanto (s; positivo = a voz esta depois do desenho). null = ele nao diz mais. */
  fora: { momento: string; palavra: string; quanto: number | null }[]
  /** Quanto do fim fica sem desenho (s): o bloco cresceu mais que o clipe. */
  falta: number
}

/** Uma palavra a mais que isto do trecho (s) nao e atraso: o clipe foi posto em outra parte do video. */
const LONGE_SEC = 2.5

/** Onde cada momento foi desenhado (s do video de hoje) e onde a palavra dele esta agora. */
function comparar(d: Pick<Desenho, 'momentos' | 'clipes'>, u: UsoDoClipe, palavras: readonly PalavraNoTempo[]): { momento: string; palavra: string; desenhado: number; agora: number | null }[] {
  const c = d.clipes.find((x) => x.arquivo === u.arquivo)
  if (!c) return []
  return Object.entries(d.momentos).flatMap(([momento, dito]) => {
    const antes = c.momentos[momento]
    if (antes === undefined) return []
    const desenhado = u.de + (antes - c.de - u.entrada) / u.velocidade
    const p = lerMomento(momento, dito, palavras)
    return [{ momento, palavra: p.texto, desenhado, agora: maisPerto(vezesDoMomento(p, palavras), desenhado) }]
  })
}

/**
 * O clipe ainda esta na fala dele? O mesmo clipe posto na abertura, ou copiado para
 * longe, nao tem palavra nenhuma por perto: nao avisa, e o Regravar nao mexe nele.
 */
export function aindaEDaqui(d: Pick<Desenho, 'momentos' | 'clipes'>, u: UsoDoClipe, palavras: readonly PalavraNoTempo[]): boolean {
  const visiveis = comparar(d, u, palavras).filter((x) => x.desenhado >= u.de - 0.02 && x.desenhado <= u.ate + 0.02)
  const achados = visiveis.filter((x) => x.agora !== null)
  return achados.length === 0 || achados.some((x) => x.agora! >= u.de - LONGE_SEC && x.agora! <= u.ate + LONGE_SEC)
}

/**
 * O clipe ainda bate com a voz? Compara onde a palavra ESTA com onde ela foi
 * desenhada, no arquivo. A voz inteira andar (uma pausa la atras) nao desatualiza:
 * o bloco andou junto. Uma palavra que ele diz varias vezes vale pela mais perto.
 */
export function estadoDoUso(d: Pick<Desenho, 'momentos' | 'clipes'>, u: UsoDoClipe, palavras: readonly PalavraNoTempo[]): EstadoDoUso {
  const c = d.clipes.find((x) => x.arquivo === u.arquivo)
  const fora: EstadoDoUso['fora'] = []
  if (!c) return { estado: 'em-dia', fora, falta: 0 }
  const naTela = (t: number): boolean => t >= u.de - 0.02 && t <= u.ate + 0.02
  if (aindaEDaqui(d, u, palavras))
    for (const { momento, palavra, desenhado, agora } of comparar(d, u, palavras)) {
      if (agora === null) {
        if (naTela(desenhado)) fora.push({ momento, palavra, quanto: null })
        continue
      }
      if (!naTela(desenhado) && !naTela(agora)) continue
      if (Math.abs(agora - desenhado) > TOLERANCIA_SEC) fora.push({ momento, palavra, quanto: r3(agora - desenhado) })
    }
  const falta = Math.max(0, r3(u.de + (c.quadros / VIDEO_FPS - u.entrada) / u.velocidade < u.ate ? u.ate - u.de - (c.quadros / VIDEO_FPS - u.entrada) / u.velocidade : 0))
  return { estado: fora.length > 0 || falta > 0.05 ? 'desatualizado' : 'em-dia', fora, falta: falta > 0.05 ? falta : 0 }
}

export function maisPerto(vezes: readonly number[], de: number): number | null {
  let melhor: number | null = null
  for (const v of vezes) if (melhor === null || Math.abs(v - de) < Math.abs(melhor - de)) melhor = v
  return melhor
}

/** Dito para ele, numa linha. */
export function motivoDoAtraso(e: EstadoDoUso): string {
  const sumiu = e.fora.filter((f) => f.quanto === null)
  if (sumiu.length > 0) return `Você não diz mais ${sumiu.map((f) => `"${f.palavra}"`).join(', ')}: o desenho esperava por isso.`
  if (e.fora.length > 0) {
    const pior = [...e.fora].sort((a, b) => Math.abs(b.quanto!) - Math.abs(a.quanto!))[0]!
    return `A fala mudou: em "${pior.palavra}" o desenho está ${Math.abs(pior.quanto!).toFixed(2).replace('.', ',')} s ${pior.quanto! > 0 ? 'adiantado' : 'atrasado'}.`
  }
  return `O bloco cresceu: faltam ${e.falta.toFixed(1).replace('.', ',')} s de desenho no fim.`
}

/** Os momentos na hora de REGRAVAR: a vez da palavra que esta mais perto de onde ela aparece hoje. */
export function momentosDeAgora(d: Pick<Desenho, 'momentos' | 'clipes'>, usos: readonly UsoDoClipe[], palavras: readonly PalavraNoTempo[]): Record<string, number> {
  const saida: Record<string, number> = {}
  for (const [nome, dito] of Object.entries(d.momentos)) {
    const p = lerMomento(nome, dito, palavras)
    const vezes = vezesDoMomento(p, palavras)
    // O uso em que o momento foi desenhado mais perto do meio da tela manda.
    let melhor: { t: number; longe: number } | null = null
    for (const u of usos) {
      const c = d.clipes.find((x) => x.arquivo === u.arquivo)
      const antes = c?.momentos[nome]
      if (!c || antes === undefined) continue
      const desenhado = u.de + (antes - c.de - u.entrada) / u.velocidade
      const longe = desenhado < u.de ? u.de - desenhado : desenhado > u.ate ? desenhado - u.ate : 0
      const t = maisPerto(vezes, desenhado)
      if (t !== null && (melhor === null || longe < melhor.longe)) melhor = { t, longe }
    }
    if (!melhor) throw new Error(`Você não diz mais "${p.texto}", e o desenho espera por essa palavra ("${nome}"). Peça ao Claude para prender esse momento em outra.`)
    saida[nome] = r3(melhor.t)
  }
  return saida
}

/** Um arquivo a gravar: o primeiro quadro do VIDEO que ele mostra, quantos, e quem o usa. */
export interface GravacaoPlanejada<T> {
  deQuadro: number
  quadros: number
  usos: { quem: T; entrada: number }[]
}

/**
 * O que gravar para estes trechos do video, com a folga das transicoes. Trechos que
 * se encostam (o mesmo desenho cortado em dois blocos) viram um arquivo so.
 */
export function planejarGravacao<T>(trechos: readonly { quem: T; de: number; ate: number }[], duracao: number): GravacaoPlanejada<T>[] {
  const fim = Math.ceil(duracao * VIDEO_FPS)
  const lista = [...trechos].sort((a, b) => a.de - b.de).map((t) => ({ quem: t.quem, q0: Math.round(t.de * VIDEO_FPS), q1: Math.max(Math.round(t.de * VIDEO_FPS) + 1, Math.round(t.ate * VIDEO_FPS)) }))
  const grupos: (typeof lista)[] = []
  for (const t of lista) {
    const g = grupos.at(-1)
    if (g && t.q0 <= Math.max(...g.map((x) => x.q1)) + 1) g.push(t)
    else grupos.push([t])
  }
  return grupos.map((g) => {
    const deQuadro = Math.max(0, g[0]!.q0 - FOLGA_DO_CLIPE)
    const ate = Math.min(Math.max(fim, g[0]!.q0 + 1), Math.max(...g.map((x) => x.q1)) + FOLGA_DO_CLIPE)
    const quadros = ate - deQuadro
    if (quadros / VIDEO_FPS > CLIPE_MAXIMO_SEC) throw new Error(`Um clipe de desenho vai até ${CLIPE_MAXIMO_SEC} s (este teria ${Math.round(quadros / VIDEO_FPS)} s). Divida.`)
    return { deQuadro, quadros, usos: g.map((x) => ({ quem: x.quem, entrada: r3((x.q0 - deQuadro) / VIDEO_FPS) })) }
  })
}

/** O instante do video desenhado no quadro `k` de um arquivo. */
export const instanteDoQuadro = (deQuadro: number, k: number): number => (deQuadro + k) / VIDEO_FPS

/** O nome de arquivo que o pedido vira: sem o que o Windows nao aceita. */
export function nomeLimpo(nome: string): string {
  const s = nome
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/, '')
    .trim()
    .slice(0, 70)
  if (s === '') throw new Error('Dê um nome ao desenho.')
  return s
}

/** "Capa 05.mp4" ja existe: "Capa 05 (2).mp4". O de antes fica: o Ctrl+Z precisa dele. */
export function nomeLivre(base: string, ext: string, existe: (nome: string) => boolean): string {
  const limpo = base.replace(/ \(\d+\)$/, '')
  for (let n = 1; ; n++) {
    const nome = `${limpo}${n === 1 ? '' : ` (${n})`}${ext}`
    if (!existe(nome)) return nome
  }
}

import { z } from 'zod'
import { FONTE_PRINCIPAL, fatorDaVelocidade, fimDo, fonteDo, type EdicaoDeAudio, type VideoDaGravacao } from './edicao-de-audio'

/*
 * O ROSTO DELE NO VIDEO (15/12): "vou comecar a gravar o meu rosto junto dos
 * roteiros, e quero que a etapa audio funcione para a decupagem. Assim eu vou
 * poder mesclar entre o meu rosto e as cenas dos animes... na tela inteira, e em
 * tela dividida com a cena do anime em cima ou embaixo... ainda tendo a
 * possibilidade do anime cobrir a tela inteira."
 *
 * A gravacao de video entra na etapa de Audio e os cortes do som sao os cortes
 * da imagem. O "Pronto" grava, ao lado da narracao, UM video do rosto com os
 * mesmos cortes e a mesma velocidade (electron/services/rosto.ts): o segundo 12
 * dele e o segundo 12 da narracao, sempre. Dai a boca nunca sai do som, nao
 * importa o que se faca com as cenas.
 *
 * O que muda de bloco para bloco e so o LUGAR: onde fica o rosto e onde fica o
 * anime. Aqui mora a conta dos dois retangulos, quadro a quadro -- a mesma para
 * a camada do rosto e para a do anime, senao abriria uma fresta entre elas.
 * Este arquivo e so conta: sem disco, sem React.
 */

export const LUGARES_DO_ROSTO = ['nenhum', 'cheio', 'cima', 'baixo', 'esquerda', 'direita', 'janela'] as const
export type LugarDoRosto = (typeof LUGARES_DO_ROSTO)[number]
export const lugarDoRostoSchema = z.enum(LUGARES_DO_ROSTO)

export const NOMES_DOS_LUGARES: Record<LugarDoRosto, { nome: string; dica: string }> = {
  nenhum: { nome: 'Só anime', dica: 'A cena do anime cobre a tela; a sua voz continua' },
  cheio: { nome: 'Só eu', dica: 'Você na tela inteira' },
  cima: { nome: 'Eu em cima', dica: 'Tela dividida: você em cima, o anime embaixo' },
  baixo: { nome: 'Eu embaixo', dica: 'Tela dividida: o anime em cima, você embaixo' },
  esquerda: { nome: 'Eu à esquerda', dica: 'Tela dividida: você à esquerda, o anime à direita' },
  direita: { nome: 'Eu à direita', dica: 'Tela dividida: o anime à esquerda, você à direita' },
  janela: { nome: 'Janelinha', dica: 'O anime cobre a tela e você aparece num quadro pequeno' },
}

/** Dividido ao meio (os dois aparecem, um de cada lado da linha). */
export const ehDividido = (l: LugarDoRosto): boolean => l === 'cima' || l === 'baixo' || l === 'esquerda' || l === 'direita'

/** Como a imagem dele enche a caixa: quanto aproxima e que parte fica (0..1, como o foco das cenas). */
export const enquadramentoDoRostoSchema = z.object({
  zoom: z.number().min(1).max(4).default(1),
  x: z.number().min(0).max(1).default(0.5),
  y: z.number().min(0).max(1).default(0.5),
})
export type EnquadramentoDoRosto = z.infer<typeof enquadramentoDoRostoSchema>

export const CANTOS_DA_JANELA = ['cima-esquerda', 'cima-direita', 'baixo-esquerda', 'baixo-direita'] as const
export type CantoDaJanela = (typeof CANTOS_DA_JANELA)[number]

export const TROCAS_DO_ROSTO = ['desliza', 'corte'] as const

export const rostoDoProjetoSchema = z.object({
  /** O video do rosto ja cortado, do tamanho da narracao. */
  caminho: z.string(),
  /** Um quadro dele: a "cena" das frases em que so ele aparece. */
  capa: z.string(),
  largura: z.number().positive(),
  altura: z.number().positive(),
  duracao: z.number().nonnegative(),
  /** De que cortes ele saiu: o Pronto que so mexe no som nao o refaz. */
  assinatura: z.string().optional(),
  /** Onde a decupagem emendou dois pedacos, em segundos da narracao. */
  cortes: z.array(z.number().nonnegative()).default([]),
  /** Onde nao ha video dele (uma correcao so de audio): a imagem fica parada. */
  parado: z.array(z.tuple([z.number(), z.number()])).default([]),
  enquadramento: z
    .object({
      cheio: enquadramentoDoRostoSchema,
      dividido: enquadramentoDoRostoSchema,
      janela: enquadramentoDoRostoSchema,
    })
    .default({ cheio: { zoom: 1, x: 0.5, y: 0.5 }, dividido: { zoom: 1, x: 0.5, y: 0.5 }, janela: { zoom: 1, x: 0.5, y: 0.5 } }),
  /** Quanto da tela e dele na divisao. */
  divisao: z.number().min(0.3).max(0.7).default(0.5),
  janela: z
    .object({
      canto: z.enum(CANTOS_DA_JANELA).default('baixo-direita'),
      /** A largura, em fracao da largura do video. */
      tamanho: z.number().min(0.15).max(0.6).default(0.36),
      redonda: z.boolean().default(false),
    })
    .default({ canto: 'baixo-direita', tamanho: 0.36, redonda: false }),
  /** Como um jeito vira o outro quando ha tela dividida ou janelinha no meio. */
  troca: z.enum(TROCAS_DO_ROSTO).default('desliza'),
  /** O zoom que alterna a cada emenda da decupagem: disfarca o pulo. 0 desliga. */
  zoomNosCortes: z.number().min(0).max(0.3).default(0.1),
  /** A linha entre as duas metades, em px. 0 = sem. */
  linha: z.number().min(0).max(24).default(0),
  corDaLinha: z.string().default('#ffffff'),
  espelhar: z.boolean().default(false),
  /** A legenda sai de cima do rosto: no pe quando so ele aparece, na emenda quando divide. */
  legendaDesvia: z.boolean().default(true),
})
export type RostoDoProjeto = z.infer<typeof rostoDoProjetoSchema>

/** Esta imagem do projeto e a capa do rosto (o bloco em que so ele aparece)? */
export function ehCapaDoRosto(caminho: string | undefined, rosto: Pick<RostoDoProjeto, 'capa'> | null | undefined): boolean {
  if (!caminho || !rosto) return false
  const limpo = (c: string): string => c.replace(/\\/g, '/').toLowerCase()
  const a = limpo(caminho)
  const b = limpo(rosto.capa)
  // Projeto levado para outra pasta: o caminho muda, o nome do arquivo nao.
  return a === b || a.slice(a.lastIndexOf('/') + 1) === b.slice(b.lastIndexOf('/') + 1)
}

/** O lugar do rosto num bloco: a capa no lugar da cena quer dizer "so eu", sempre. */
export function lugarDoBloco(
  cena: { rosto?: LugarDoRosto | undefined },
  caminhoDaImagem: string | undefined,
  rosto: Pick<RostoDoProjeto, 'capa'> | null | undefined,
): LugarDoRosto {
  if (!rosto) return 'nenhum'
  if (ehCapaDoRosto(caminhoDaImagem, rosto)) return 'cheio'
  return cena.rosto ?? 'nenhum'
}

// ------------------------------------------------------------- os retangulos

/** Um retangulo na tela, em fracao dela (pode estar fora: e de onde ele entra). */
export interface Caixa {
  x: number
  y: number
  w: number
  h: number
  /** Cantos arredondados, em fracao da menor medida da caixa (0,5 = circulo). */
  raio: number
  opacidade: number
}

const caixa = (x: number, y: number, w: number, h: number, raio = 0, opacidade = 1): Caixa => ({ x, y, w, h, raio, opacidade })
const TELA = caixa(0, 0, 1, 1)

/** A margem da janelinha ate a borda, em fracao da largura. */
const MARGEM_DA_JANELA = 0.045

function caixaDaJanela(rosto: Pick<RostoDoProjeto, 'janela'>, aspecto: number): Caixa {
  const { canto, tamanho, redonda } = rosto.janela
  const w = tamanho
  // Redonda: um circulo. Senao, um retrato 4:5 no horizontal e no vertical.
  const h = Math.min((redonda ? w : w * 1.25) * aspecto, 0.8)
  const mx = aspecto >= 1 ? MARGEM_DA_JANELA * 0.6 : MARGEM_DA_JANELA
  const my = mx * aspecto
  // No vertical, os cantos de baixo sobem: o pe da tela e dos botoes do aplicativo.
  const pe = aspecto < 1 ? 0.2 : my
  const topo = aspecto < 1 ? 0.09 : my
  return caixa(canto.endsWith('esquerda') ? mx : 1 - mx - w, canto.startsWith('cima') ? topo : 1 - pe - h, w, h, redonda ? 0.5 : 0.1)
}

/** Onde o ROSTO fica neste lugar. Sem rosto, de onde ele entra (ou para onde sai), pelo vizinho. */
export function caixaDoRosto(
  lugar: LugarDoRosto,
  vizinho: LugarDoRosto,
  rosto: Pick<RostoDoProjeto, 'divisao' | 'janela'>,
  aspecto: number,
): Caixa {
  const p = rosto.divisao
  switch (lugar) {
    case 'cheio':
      return TELA
    case 'cima':
      return caixa(0, 0, 1, p)
    case 'baixo':
      return caixa(0, 1 - p, 1, p)
    case 'esquerda':
      return caixa(0, 0, p, 1)
    case 'direita':
      return caixa(1 - p, 0, p, 1)
    case 'janela':
      return caixaDaJanela(rosto, aspecto)
    case 'nenhum':
      switch (vizinho) {
        case 'cima':
          return caixa(0, -p, 1, p)
        case 'baixo':
          return caixa(0, 1, 1, p)
        case 'esquerda':
          return caixa(-p, 0, p, 1)
        case 'direita':
          return caixa(1, 0, p, 1)
        case 'janela': {
          const j = caixaDaJanela(rosto, aspecto)
          // Cresce do proprio centro: nasce com 70% do tamanho.
          return { ...j, x: j.x + j.w * 0.15, y: j.y + j.h * 0.15, w: j.w * 0.7, h: j.h * 0.7, opacidade: 0 }
        }
        default:
          return { ...TELA, opacidade: 0 }
      }
  }
}

/** Onde o ANIME fica. Com o rosto na tela inteira, para onde ele sai, pelo vizinho. */
export function caixaDoAnime(lugar: LugarDoRosto, vizinho: LugarDoRosto, rosto: Pick<RostoDoProjeto, 'divisao'>): Caixa {
  const p = rosto.divisao
  switch (lugar) {
    case 'cima':
      return caixa(0, p, 1, 1 - p)
    case 'baixo':
      return caixa(0, 0, 1, 1 - p)
    case 'esquerda':
      return caixa(p, 0, 1 - p, 1)
    case 'direita':
      return caixa(0, 0, 1 - p, 1)
    case 'nenhum':
    case 'janela':
      return TELA
    case 'cheio':
      switch (vizinho) {
        case 'cima':
          return caixa(0, 1, 1, 1 - p)
        case 'baixo':
          return caixa(0, -(1 - p), 1, 1 - p)
        case 'esquerda':
          return caixa(1, 0, 1 - p, 1)
        case 'direita':
          return caixa(-(1 - p), 0, 1 - p, 1)
        default:
          return TELA
      }
  }
}

/** Que fracao da tela a cena do anime ocupa neste lugar: tudo, ou o que o rosto dele deixa. */
export function parteDaCena(lugar: LugarDoRosto, rosto: Pick<RostoDoProjeto, 'divisao'> | null): { w: number; h: number } {
  if (!rosto || !ehDividido(lugar)) return PARTE_TODA
  const p = 1 - rosto.divisao
  return lugar === 'cima' || lugar === 'baixo' ? { w: 1, h: p } : { w: p, h: 1 }
}
const PARTE_TODA = { w: 1, h: 1 }

/** Quantos quadros dura a troca de um jeito para o outro (~0,4 s). */
export const QUADROS_DA_TROCA = 10

/** Um pedaco do video com o rosto no mesmo lugar. */
export interface TrechoDoRosto {
  de: number
  /** Exclusivo. */
  ate: number
  lugar: LugarDoRosto
}

/**
 * Esta troca se mexe? So quando ha divisao ou janelinha de um dos lados: de "so
 * anime" para "so eu" e vice-versa e corte seco, como em todo video de gente
 * falando -- o corte cai junto com a fala.
 */
export function trocaSeMexe(de: LugarDoRosto, para: LugarDoRosto, troca: RostoDoProjeto['troca']): boolean {
  if (troca === 'corte' || de === para) return false
  const parado = (l: LugarDoRosto): boolean => l === 'nenhum' || l === 'cheio'
  return !(parado(de) && parado(para))
}

/** Os blocos seguidos com o mesmo lugar viram um trecho so. */
export function trechosDoRosto(blocos: readonly { de: number; ate: number; lugar: LugarDoRosto }[]): TrechoDoRosto[] {
  const saida: TrechoDoRosto[] = []
  for (const b of blocos) {
    const ultimo = saida.at(-1)
    if (ultimo && ultimo.lugar === b.lugar) ultimo.ate = b.ate
    else saida.push({ ...b })
  }
  return saida
}

/** Sai rapido e assenta: 1 - (1-t)^4. */
const assenta = (t: number): number => 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 4

const misturar = (a: Caixa, b: Caixa, t: number): Caixa => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
  raio: a.raio + (b.raio - a.raio) * t,
  opacidade: a.opacidade + (b.opacidade - a.opacidade) * t,
})

export interface LugaresNoQuadro {
  lugar: LugarDoRosto
  /** De onde esta vindo, durante a troca. Igual a `lugar` fora dela. */
  anterior: LugarDoRosto
  /** 1 = a troca acabou. */
  avanco: number
  rosto: Caixa
  anime: Caixa
}

/**
 * OS DOIS RETANGULOS NUM QUADRO. A troca comeca no corte e acaba em
 * QUADROS_DA_TROCA (ou na metade do trecho, o que vier antes). Fora do video,
 * vale a ponta mais perto.
 */
export function lugaresNoQuadro(
  quadro: number,
  trechos: readonly TrechoDoRosto[],
  rosto: Pick<RostoDoProjeto, 'divisao' | 'janela' | 'troca'>,
  aspecto: number,
): LugaresNoQuadro {
  let i = trechos.findIndex((t) => quadro < t.ate)
  if (i < 0) i = trechos.length - 1
  const atual = trechos[i]
  if (!atual) {
    return { lugar: 'nenhum', anterior: 'nenhum', avanco: 1, rosto: caixaDoRosto('nenhum', 'nenhum', rosto, aspecto), anime: TELA }
  }
  const lugar = atual.lugar
  const antes = trechos[i - 1]
  const dura = quadrosDaTroca(antes, atual, rosto.troca)
  const passo = quadro - atual.de + 1
  if (!antes || dura === 0 || passo >= dura) {
    // Parado: o vizinho so diz onde a camada escondida espera.
    const viz = trechos[i + 1]?.lugar ?? antes?.lugar ?? lugar
    return { lugar, anterior: lugar, avanco: 1, rosto: caixaDoRosto(lugar, viz, rosto, aspecto), anime: caixaDoAnime(lugar, viz, rosto) }
  }
  const t = assenta(passo / dura)
  const parte = deOndeParte(antes.lugar, lugar)
  return {
    lugar,
    anterior: parte,
    avanco: t,
    rosto: misturar(caixaDoRosto(parte, lugar, rosto, aspecto), caixaDoRosto(lugar, parte, rosto, aspecto), t),
    anime: misturar(caixaDoAnime(parte, lugar, rosto), caixaDoAnime(lugar, parte, rosto), t),
  }
}

/**
 * DE ONDE A TROCA PARTE. De uma divisao para outra (voce em cima -> voce
 * embaixo), os dois quadros cruzando a tela deixavam faixas pretas dos lados:
 * em vez disso, o corte abre com ele na tela inteira e a divisao nova entra por
 * cima. Da janelinha para a divisao, e de volta, parte do anime inteiro.
 */
function deOndeParte(antes: LugarDoRosto, lugar: LugarDoRosto): LugarDoRosto {
  if (ehDividido(antes) && ehDividido(lugar)) return 'cheio'
  if ((antes === 'janela' && ehDividido(lugar)) || (ehDividido(antes) && lugar === 'janela')) return 'nenhum'
  return antes
}

/** Quantos quadros a troca para `atual` leva. 0 = corte seco. */
export function quadrosDaTroca(antes: TrechoDoRosto | undefined, atual: TrechoDoRosto, troca: RostoDoProjeto['troca']): number {
  if (!antes || !trocaSeMexe(antes.lugar, atual.lugar, troca)) return 0
  return Math.min(QUADROS_DA_TROCA, Math.max(0, Math.floor((atual.ate - atual.de) / 2)))
}

/**
 * QUANDO O ROSTO ESTA NA TELA: os pedacos [de, ate) em que o video dele precisa
 * existir, com a troca de saida junto. Pedacos colados viram um so -- o video
 * dele e um continuo, e um elemento so nao pisca na emenda.
 */
export function presencaDoRosto(trechos: readonly TrechoDoRosto[], troca: RostoDoProjeto['troca']): { de: number; ate: number }[] {
  const saida: { de: number; ate: number }[] = []
  for (const [i, t] of trechos.entries()) {
    const antes = trechos[i - 1]
    if (t.lugar === 'nenhum') {
      // Ainda saindo da tela: o video continua ate a troca acabar.
      const sai = quadrosDaTroca(antes, t, troca)
      const ultimo = saida.at(-1)
      if (sai > 0 && ultimo && ultimo.ate === t.de) ultimo.ate = t.de + sai
      continue
    }
    const ultimo = saida.at(-1)
    if (ultimo && ultimo.ate >= t.de) ultimo.ate = t.ate
    else saida.push({ de: t.de, ate: t.ate })
  }
  return saida
}

// ---------------------------------------------------------- a imagem na caixa

const modoDo = (l: LugarDoRosto): 'cheio' | 'dividido' | 'janela' => (l === 'janela' ? 'janela' : ehDividido(l) ? 'dividido' : 'cheio')

/** O enquadramento neste quadro: durante a troca, entre o de antes e o de agora. */
export function enquadramentoNoQuadro(l: LugaresNoQuadro, rosto: Pick<RostoDoProjeto, 'enquadramento'>): EnquadramentoDoRosto {
  // Quem esta saindo da tela (ou entrando) ja vem com o enquadramento do lugar onde esta.
  const para = rosto.enquadramento[modoDo(l.lugar === 'nenhum' ? l.anterior : l.lugar)]
  const de = rosto.enquadramento[modoDo(l.anterior === 'nenhum' ? l.lugar : l.anterior)]
  const t = l.avanco
  return { zoom: de.zoom + (para.zoom - de.zoom) * t, x: de.x + (para.x - de.x) * t, y: de.y + (para.y - de.y) * t }
}

/** Onde desenhar a imagem inteira dentro da caixa (px da caixa), cobrindo-a sempre. */
export function imagemNaCaixa(
  caixaW: number,
  caixaH: number,
  fonteW: number,
  fonteH: number,
  e: EnquadramentoDoRosto,
  /** Um zoom a mais (o dos cortes), em volta do centro do que aparece. */
  zoomExtra = 1,
): { left: number; top: number; width: number; height: number } {
  const cobre = Math.max(caixaW / fonteW, caixaH / fonteH)
  const base = cobre * e.zoom
  const k = base * zoomExtra
  // O ponto da imagem que fica no meio da caixa, sem o zoom a mais.
  const cx = ((fonteW * base - caixaW) * e.x + caixaW / 2) / base
  const cy = ((fonteH * base - caixaH) * e.y + caixaH / 2) / base
  const prender = (pos: number, sobra: number): number => Math.min(0, Math.max(-sobra, pos))
  const width = fonteW * k
  const height = fonteH * k
  return {
    left: prender(caixaW / 2 - cx * k, width - caixaW),
    top: prender(caixaH / 2 - cy * k, height - caixaH),
    width,
    height,
  }
}

/**
 * O ZOOM NAS EMENDAS: cortar um silencio de quem fala para a camera da um pulo;
 * aproximar um pouco em toda segunda emenda transforma o pulo em mudanca de
 * plano. E por dentro de cada pedaco a camera chega devagar, 2% no maximo.
 */
export function zoomNoQuadro(quadro: number, cortesEmQuadros: readonly number[], quanto: number, total: number): number {
  if (quanto <= 0) return 1
  let n = 0
  while (n < cortesEmQuadros.length && cortesEmQuadros[n]! <= quadro) n++
  const de = n === 0 ? 0 : cortesEmQuadros[n - 1]!
  const ate = n < cortesEmQuadros.length ? cortesEmQuadros[n]! : total
  // Devagar e por tempo, nao por pedaco: um pedaco de meio segundo quase nao anda.
  const devagar = Math.min(0.02, ((quadro - de) / 24) * 0.004)
  return 1 + (n % 2 === 1 ? quanto : 0) + (ate > de ? devagar : 0)
}

/** Emendas a menos disto uma da outra contam como uma: zoom piscando cansa. */
const MENOR_PLANO_SEC = 1.2

/** As emendas que viram mudanca de plano: pulos de verdade, e nunca duas coladas. */
export function cortesComZoom(cortes: readonly number[]): number[] {
  const saida: number[] = []
  for (const c of [...cortes].sort((a, b) => a - b)) {
    if (c < MENOR_PLANO_SEC / 2) continue
    if (saida.length > 0 && c - saida.at(-1)! < MENOR_PLANO_SEC) continue
    saida.push(c)
  }
  return saida
}

// ------------------------------------------------------------------- legenda

/** A altura do centro da legenda (fracao do alto) para ela nao tampar o rosto, ou null para a de sempre. */
export function legendaComRosto(lugar: LugarDoRosto, rosto: Pick<RostoDoProjeto, 'divisao' | 'legendaDesvia'>, aspecto: number): number | null {
  if (!rosto.legendaDesvia) return null
  switch (lugar) {
    case 'cheio':
      return aspecto < 1 ? 0.74 : 0.86
    case 'cima':
      return rosto.divisao
    case 'baixo':
      return 1 - rosto.divisao
    case 'esquerda':
    case 'direita':
      // Lado a lado, no meio da altura ela ficaria entre dois rostos, em cima dos dois.
      return aspecto < 1 ? 0.74 : 0.86
    default:
      return null
  }
}

// ----------------------------------------------------------- o video cortado

/** Um pedaco do video final: estes quadros saem deste arquivo, a partir deste instante. */
export interface PedacoDoRosto {
  /** A gravacao (FONTE_PRINCIPAL ou o id da correcao). */
  fonte: string
  /** O instante no VIDEO dela. */
  inicio: number
  quadros: number
  /** Imagem parada (nao ha video aqui): o quadro de `inicio`, repetido. */
  parado: boolean
}

export interface ReceitaDoRosto {
  pedacos: PedacoDoRosto[]
  fator: number
  quadros: number
  cortes: number[]
  parado: [number, number][]
}

/** Dois instantes da gravacao a menos disto: o video e o mesmo, sem emenda. */
const SEM_PULO_SEC = 0.05

/**
 * OS CORTES DO SOM VIRAM CORTES DA IMAGEM, em quadros do video final.
 *
 * Em cada instante manda o trecho da faixa mais alta que tem video (como no
 * DaVinci). Vao entre trechos: se a imagem de la continua sem pulo ate o trecho
 * seguinte (ele tirou so o som de uma tosse), ela continua; senao fica parada.
 * Correcao so de audio: parada, e o intervalo vai em `parado` para ele saber.
 */
export function receitaDoRosto(
  edicao: Pick<EdicaoDeAudio, 'trechos' | 'cadeia'>,
  videos: Readonly<Record<string, VideoDaGravacao>>,
  duracaoFinal: number,
  fps: number,
): ReceitaDoRosto {
  const fator = fatorDaVelocidade(edicao.cadeia)
  const total = Math.max(1, Math.ceil(duracaoFinal * fps))
  const emQuadros = (t: number): number => Math.round((t / fator) * fps)
  const comVideo = edicao.trechos.filter((x) => videos[fonteDo(x)])
  const semVideo = edicao.trechos.filter((x) => !videos[fonteDo(x)] && x.efeito !== 'mudo')

  const pontas = new Set<number>([0, total])
  for (const x of [...comVideo, ...semVideo]) {
    pontas.add(Math.min(total, Math.max(0, emQuadros(x.em))))
    pontas.add(Math.min(total, Math.max(0, emQuadros(fimDo(x)))))
  }
  const ordem = [...pontas].sort((a, b) => a - b)

  type Parte = { de: number; ate: number; x: (typeof comVideo)[number] | null; soSom: boolean }
  const partes: Parte[] = []
  for (let i = 0; i < ordem.length - 1; i++) {
    const de = ordem[i]!
    const ate = ordem[i + 1]!
    const meio = (de + ate) / 2
    const cobre = (x: (typeof comVideo)[number]): boolean => emQuadros(x.em) <= meio && meio < emQuadros(fimDo(x))
    const x = [...comVideo].filter(cobre).sort((a, b) => b.faixa - a.faixa || b.em - a.em)[0] ?? null
    const anterior = partes.at(-1)
    const soSom = x === null && semVideo.some(cobre)
    if (anterior && anterior.x === x && anterior.soSom === soSom) anterior.ate = ate
    else partes.push({ de, ate, x, soSom })
  }

  /** O instante da GRAVACAO (som) mostrado no quadro `q` deste trecho. */
  const naFonte = (x: (typeof comVideo)[number], q: number): number => x.de + ((q - emQuadros(x.em)) / fps) * fator

  const pedacos: PedacoDoRosto[] = []
  const cortes: number[] = []
  const parado: [number, number][] = []
  /** Onde a ultima imagem parou: a gravacao e o instante dela. */
  let fim: { fonte: string; t: number } | null = null
  const primeiro = partes.find((p) => p.x)?.x ?? null
  for (const [i, p] of partes.entries()) {
    const quadros = p.ate - p.de
    if (p.x) {
      const fonte = fonteDo(p.x)
      const t = naFonte(p.x, p.de)
      const ultimo = pedacos.at(-1)
      if (fim && ultimo && !ultimo.parado && fim.fonte === fonte && Math.abs(fim.t - t) < SEM_PULO_SEC) ultimo.quadros += quadros
      else {
        if (pedacos.length > 0) cortes.push(p.de / fps)
        pedacos.push({ fonte, inicio: t + videos[fonte]!.desloc, quadros, parado: false })
      }
      fim = { fonte, t: t + (quadros / fps) * fator }
      continue
    }
    if (p.soSom) parado.push([p.de / fps, p.ate / fps])
    // Antes de qualquer imagem: o primeiro quadro dela, parado.
    const ref: { fonte: string; t: number } | null = fim ?? (primeiro ? { fonte: fonteDo(primeiro), t: primeiro.de } : null)
    if (!ref) continue
    const seguinte = partes[i + 1]?.x ?? null
    const continua =
      fim !== null && !p.soSom && seguinte !== null && fonteDo(seguinte) === fim.fonte &&
      Math.abs(naFonte(seguinte, p.ate) - (fim.t + (quadros / fps) * fator)) < SEM_PULO_SEC
    const ultimo = pedacos.at(-1)
    if (continua && ultimo && !ultimo.parado) {
      ultimo.quadros += quadros
      fim = { fonte: ref.fonte, t: ref.t + (quadros / fps) * fator }
    } else {
      // Um quadro antes do fim: o instante exato do fim ja e de outra fala.
      pedacos.push({ fonte: ref.fonte, inicio: Math.max(0, ref.t - (fim ? 1 / fps : 0) + videos[ref.fonte]!.desloc), quadros, parado: true })
    }
  }
  return { pedacos, fator, quadros: total, cortes, parado }
}

/** O video de cada gravacao da edicao, pelo id da fonte. */
export function videosDaEdicao(edicao: {
  video?: VideoDaGravacao | null | undefined
  correcoes: readonly { id: string; video?: VideoDaGravacao | null | undefined }[]
}): Record<string, VideoDaGravacao> {
  const saida: Record<string, VideoDaGravacao> = {}
  if (edicao.video) saida[FONTE_PRINCIPAL] = edicao.video
  for (const c of edicao.correcoes) if (c.video) saida[c.id] = c.video
  return saida
}

/** O instante do VIDEO que aparece quando a agulha da etapa esta em `t` (a 100%), ou null. */
export function videoNaAgulha(
  edicao: Pick<EdicaoDeAudio, 'trechos'>,
  videos: Readonly<Record<string, VideoDaGravacao>>,
  t: number,
): { fonte: string; t: number; trecho: string; resta: number } | null {
  const x = edicao.trechos
    .filter((y) => videos[fonteDo(y)] && y.em <= t + 1e-4 && t < fimDo(y))
    .sort((a, b) => b.faixa - a.faixa || b.em - a.em)[0]
  if (!x) return null
  const fonte = fonteDo(x)
  return { fonte, t: x.de + (t - x.em) + videos[fonte]!.desloc, trecho: x.id, resta: fimDo(x) - t }
}

// --------------------------------------------------------- casar som e imagem

/**
 * QUANTO O VIDEO ESTA ADIANTADO em relacao ao som gravado no microfone: o
 * celular filma e o microfone grava, e cada um comecou numa hora. Os dois
 * ouviram a mesma voz, entao o sobe e desce do volume e o mesmo, deslocado.
 *
 * Correlacao dos dois envelopes (em log, sem a media), pela soma direta em
 * passos largos e depois fina. `confianca` e a correlacao do melhor ponto
 * (0..1): abaixo de ~0,4 nao da para acreditar.
 */
export function acharDeslocamento(
  som: ArrayLike<number>,
  doVideo: ArrayLike<number>,
  passoSec: number,
  maximoSec: number,
): { desloc: number; confianca: number } {
  const limpo = (x: ArrayLike<number>): Float64Array => {
    const y = new Float64Array(x.length)
    let teto = 0
    for (let i = 0; i < x.length; i++) teto = Math.max(teto, x[i]!)
    const chao = Math.max(teto * 1e-3, 1e-6)
    let media = 0
    for (let i = 0; i < x.length; i++) {
      y[i] = Math.log(Math.max(x[i]!, chao))
      media += y[i]!
    }
    media /= Math.max(1, x.length)
    for (let i = 0; i < y.length; i++) y[i] = y[i]! - media
    return y
  }
  const a = limpo(som)
  const b = limpo(doVideo)
  const correlacao = (d: number, salto: number): number => {
    // som[i] casa com video[i + d].
    const i0 = Math.max(0, -d)
    const i1 = Math.min(a.length, b.length - d)
    // Menos de 3 s em comum nao prova nada.
    if ((i1 - i0) * passoSec < 3) return 0
    let ab = 0
    let aa = 0
    let bb = 0
    for (let i = i0; i < i1; i += salto) {
      const p = a[i]!
      const q = b[i + d]!
      ab += p * q
      aa += p * p
      bb += q * q
    }
    return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0
  }
  const teto = Math.min(Math.round(maximoSec / passoSec), Math.max(a.length, b.length))
  const largo = Math.max(1, Math.round(0.03 / passoSec))
  const salto = Math.max(1, Math.round(Math.max(a.length, b.length) / 12000))
  let melhor = 0
  let nota = -1
  for (let d = -teto; d <= teto; d += largo) {
    const c = correlacao(d, salto)
    if (c > nota) {
      nota = c
      melhor = d
    }
  }
  const centro = melhor
  nota = -1
  for (let d = centro - largo * 2; d <= centro + largo * 2; d++) {
    const c = correlacao(d, 1)
    if (c > nota) {
      nota = c
      melhor = d
    }
  }
  return { desloc: melhor * passoSec, confianca: Math.max(0, nota) }
}

/** O enquadramento que poe um rosto (centro e altura em fracao da imagem) bem colocado numa caixa. */
export function enquadrarNaCaixa(
  face: { x: number; y: number; alto: number },
  fonte: { largura: number; altura: number },
  caixaAspecto: number,
  /** Que fracao do alto da caixa o rosto ocupa, e onde fica o centro dele. */
  alvo: { alto: number; y: number },
): EnquadramentoDoRosto {
  const fonteAspecto = fonte.largura / fonte.altura
  // O alto da janela de recorte, em fracao da imagem, sem zoom.
  const altoCobre = Math.min(1, fonteAspecto / caixaAspecto)
  const zoom = Math.min(2.2, Math.max(1, (alvo.alto * altoCobre) / Math.max(face.alto, 0.02)))
  const h = altoCobre / zoom
  const w = (h * caixaAspecto) / fonteAspecto
  const foco = (centro: number, tamanho: number, lugar: number): number =>
    tamanho >= 0.999 ? 0.5 : Math.min(1, Math.max(0, (centro - tamanho * lugar) / (1 - tamanho)))
  return { zoom: Math.round(zoom * 100) / 100, x: foco(face.x, w, 0.5), y: foco(face.y, h, alvo.y) }
}

/** Do alto da caixa do rosto ate o alto do cabelo, e do pe dela ate o queixo, em alturas do rosto (medido em 7 gravacoes dele). */
const CABELO = 0.3
const QUEIXO = 0.05
/** Onde o cabelo fica: 10% do topo, no meio do caminho entre o plano aberto e o aproximado dos cortes. */
const TOPO_DO_CABELO = 0.1
/** O queixo para aqui: a legenda do "so eu" fica em 74% e a primeira linha dela comeca perto de 68%. */
const PE_DO_QUEIXO = 0.67
/** Ate quanto a gravacao pode ser esticada na tela: mais que isto ela amolece. */
const ESTICA_NO_MAXIMO = 1.2
/** O zoom que alterna nos cortes de um projeto novo (0,1 cortava a mao dele a cada emenda). */
export const ZOOM_NOS_CORTES_NOVO = 0.05

/**
 * (2.33) O "SO EU" JA APROXIMADO. "Tem um espaco gigantesco inutilizado em cima
 * de mim" (23/12), e no video seguinte "nao acha que esta com zoom demais?".
 *
 * As duas reclamacoes tem a mesma resposta: o MENOR zoom que tira o vazio de cima
 * com o pe da gravacao ainda na tela. As maos e o microfone moram embaixo, entao
 * nada deles se perde. O zoom dos cortes entra na conta (ele soma por cima), e a
 * nitidez tambem. Nas gravacoes que ele aprovou a mao (1,15 e 1,25), da 1,15 e 1,24.
 */
export function enquadrarSoEu(
  face: { x: number; y: number; alto: number },
  fonte: { largura: number; altura: number },
  aspecto: number,
  zoomNosCortes: number,
): EnquadramentoDoRosto {
  const fonteAspecto = fonte.largura / fonte.altura
  /** O alto da janela de recorte sem zoom, em fracao da imagem. */
  const inteira = Math.min(1, fonteAspecto / aspecto)
  const cabelo = Math.max(0, face.y - face.alto * (0.5 + CABELO))
  const queixo = Math.min(1, face.y + face.alto * (0.5 + QUEIXO))
  const margem = 0.5 - (0.5 - TOPO_DO_CABELO) / (1 + zoomNosCortes / 2 + 0.01)

  // O video tem 1080 no lado menor. O zoom dos cortes e os 2% da camera somam por cima.
  const tela = aspecto < 1 ? { w: 1080, h: 1080 / aspecto } : { w: 1080 * aspecto, h: 1080 }
  const cobre = Math.max(tela.w / fonte.largura, tela.h / fonte.altura)
  const nitido = Math.max(1, ESTICA_NO_MAXIMO / (cobre * (1 + zoomNosCortes + 0.02)))
  const semVazio = (inteira * (1 - margem)) / Math.max(1 - cabelo, 0.05)
  // Gravado de longe: aproxima ate o rosto ter um quinto da tela, mesmo que as maos saiam.
  const deLonge = (0.2 * inteira) / Math.max(face.alto, 0.02)
  const zoom = Math.floor(Math.min(nitido, Math.max(1, semVazio, deLonge)) * 100) / 100

  const h = inteira / zoom
  const w = (h * aspecto) / fonteAspecto
  // Gravado colado na camera: o queixo manda, e o cabelo sobe.
  const topo = Math.max(cabelo - margem * h, queixo - PE_DO_QUEIXO * h)
  const foco = (de: number, tamanho: number): number => (tamanho >= 0.999 ? 0.5 : Math.min(1, Math.max(0, de / (1 - tamanho))))
  return { zoom, x: foco(face.x - w / 2, w), y: foco(topo, h) }
}

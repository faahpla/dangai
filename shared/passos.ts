import { ENTRADAS_DO_CARTAO, type Cartao } from './cartao'
import { cameraDosPontos } from './camera'
import {
  type AjusteDeCor,
  type CurvePoints,
  type Formato,
  type ImageAsset,
  medidasDo,
  type MotionCurve,
  SCENE_EFFECTS,
  type Scene,
  type ScenePlan,
  TRANSITIONS_NA_TELA,
  type AjusteDaTransicao,
  type Transition,
  velocidadeDa,
  VIDEO_FPS,
  type Word,
} from './contract'
import type { Acabamento } from './acabamento'
import type { AvisoDoMedidor } from './medidor'
import { acharNaFala, lerFala, type Onde, type Regua } from './onde'
import { DIRECOES_DO_PARALLAX, PARALLAX_PADRAO, parallaxSchema, type Parallax } from './parallax'
import { quadrosDasEmendas, totalFrames } from './plan'
import { lugarDoBloco, type LugarDoRosto, type RostoDoProjeto } from './rosto'
import { palavrasDoTrecho } from './trecho'

/**
 * (2.33) OS PASSOS DA EDICAO, pedidos de fora da tela numa lista so (a ferramenta
 * `passos` do MCP). Quem faz e src/store/passos.ts, com as MESMAS acoes do editor:
 * sem reabrir o projeto, tudo num Ctrl+Z so, e se um passo nao da certo NADA muda.
 *
 * Aqui mora o contrato e o que e so conta.
 */

/** A cena: o numero dela no listar_cenas (de ANTES do pedido), ou um ponto dentro dela. */
export interface QualCena {
  cena?: number
  em?: Onde
  vez?: number
}

export type PontosDaCamera = 'desligar' | { pontos: readonly { t: number; cx: number; cy?: number; zoom?: number }[] }

/** O que se muda numa cena. O `B` e a metade de baixo da tela dividida. */
export interface MudancaDaCena {
  /** De que segundo do CLIPE ela parte. */
  entrada?: number
  entradaB?: number
  /** Em vez da entrada: em que ponto do VIDEO o arquivo comecou (dois clipes do mesmo desenho emendam sem pulo). */
  comecouEm?: Onde
  velocidade?: number
  focoX?: number
  focoY?: number
  focoXB?: number
  focoYB?: number
  efeito?: string
  intensidade?: number
  /** 'segue' = faz o que a de cima faz. */
  efeitoB?: string
  intensidadeB?: number
  zoom?: number
  zoomEm?: { x: number; y: number }
  zoomB?: number
  zoomEmB?: { x: number; y: number }
  camera?: PontosDaCamera
  cameraB?: PontosDaCamera
  /** (2.33) Personagem e fundo em ritmos diferentes, numa imagem parada (o clipe congela na entrada). */
  parallax?: boolean | Partial<Parallax>
  parallaxB?: boolean | Partial<Parallax>
  curva?: string
  espelhar?: boolean
  espelharB?: boolean
  giro?: number
}

export interface CenaMarcada extends MudancaDaCena {
  arquivo: string
  /** Onde ela entra dentro do trecho (a palavra). A primeira entra com o trecho. */
  palavra?: Onde
  /** Divide a tela com a cena anterior da lista (ela embaixo). */
  junto?: boolean
}

export type PassoDaEdicao =
  | ({ tipo: 'cena'; clipe?: string; clipeB?: string; trocarMetades?: boolean } & QualCena & MudancaDaCena)
  | {
      tipo: 'transicao'
      /** 'todas', ou 'fim' para a saida do video. */
      cena?: number | 'todas' | 'fim'
      em?: Onde
      vez?: number
      transicao: Transition
      quadros?: number
      segundos?: number
      intensidade?: number
      borrao?: number
      cor?: string
      /** O som que o Pan poe sozinho. */
      som?: boolean
    }
  | ({ tipo: 'juntar'; com?: 'anterior' | 'proxima' } & QualCena)
  | ({ tipo: 'mover-corte'; para: Onde } & QualCena)
  | { tipo: 'dividir'; em: Onde; vez?: number }
  | {
      tipo: 'imagem'
      id?: string
      arquivo?: string
      em?: Onde
      vez?: number
      ate?: Onde
      duracao?: number
      faixa?: number | string
      x?: number
      y?: number
      escala?: number
      rotacao?: number
      opacidade?: number
      fadeEntrada?: number
      fadeSaida?: number
      efeito?: string
      intensidade?: number
      curva?: string
      inicio?: number
      velocidade?: number
      preencher?: boolean
      espelhar?: boolean
      semLegenda?: boolean
      cartao?: false | Partial<Cartao>
      entra?: EmendaDoClipe
      sai?: EmendaDoClipe
    }
  | {
      tipo: 'ajuste'
      id?: string
      em?: Onde
      vez?: number
      ate?: Onde
      duracao?: number
      faixa?: number | string
      /** O clarao da abertura, do jeito que ele usa. */
      flash?: boolean
      forca?: number
      cor?: Partial<AjusteDeCor>
      acabamento?: Partial<Acabamento>
      fadeEntrada?: number
      fadeSaida?: number
    }
  | {
      tipo: 'som'
      id?: string
      arquivo?: string
      /** Onde o arquivo comeca. */
      em?: Onde
      /** Onde a PANCADA dele cai (pula o silencio do comeco do arquivo). */
      bate?: Onde
      vez?: number
      ate?: Onde
      duracao?: number
      inicio?: number
      volume?: number
      faixa?: number | string
      fadeEntrada?: number
      fadeSaida?: number
    }
  | { tipo: 'tirar'; ids: readonly string[] }
  | { tipo: 'palavra'; palavra: string; vez?: number; comeca?: number; termina?: number }
  | { tipo: 'marcar'; trecho: number; cenas: readonly CenaMarcada[] }
  | { tipo: 'montar' }
  | { tipo: 'tela'; em: Onde; ate: Onde; lugar: LugarDoRosto }
  | { tipo: 'video'; legendas?: boolean; grao?: false; marca?: false; titulos?: string[]; descricao?: string; hashtags?: string[] }

export type EmendaDoClipe = Transition | { transicao: Transition; quadros?: number; intensidade?: number }

export interface FeitoDoPasso {
  tipo: PassoDaEdicao['tipo']
  detalhe: string
}

export interface ResultadoDosPassos {
  feitos: FeitoDoPasso[]
  /** O que o pedido deixou para olhar (clipe curto, som que cobre a voz...). */
  avisos: string[]
  equilibrio: { artes: number; sons: number; respiros: number; avisos: AvisoDoMedidor[] } | null
}

// ------------------------------------------------------------- os campos

const DA_CENA = ['entrada', 'entradaB', 'comecouEm', 'velocidade', 'focoX', 'focoY', 'focoXB', 'focoYB', 'efeito', 'intensidade', 'efeitoB', 'intensidadeB', 'zoom', 'zoomEm', 'zoomB', 'zoomEmB', 'camera', 'cameraB', 'parallax', 'parallaxB', 'curva', 'espelhar', 'espelharB', 'giro']
const NO_TEMPO = ['id', 'em', 'vez', 'ate', 'duracao', 'faixa', 'fadeEntrada', 'fadeSaida']
export const CAMPOS_DO_PASSO: Readonly<Record<PassoDaEdicao['tipo'], readonly string[]>> = {
  cena: ['cena', 'em', 'vez', 'clipe', 'clipeB', 'trocarMetades', ...DA_CENA],
  transicao: ['cena', 'em', 'vez', 'transicao', 'quadros', 'segundos', 'intensidade', 'borrao', 'cor', 'som'],
  juntar: ['cena', 'em', 'vez', 'com'],
  'mover-corte': ['cena', 'em', 'vez', 'para'],
  dividir: ['em', 'vez'],
  imagem: [...NO_TEMPO, 'arquivo', 'x', 'y', 'escala', 'rotacao', 'opacidade', 'efeito', 'intensidade', 'curva', 'inicio', 'velocidade', 'preencher', 'espelhar', 'semLegenda', 'cartao', 'entra', 'sai'],
  ajuste: [...NO_TEMPO, 'flash', 'forca', 'cor', 'acabamento'],
  som: [...NO_TEMPO, 'arquivo', 'bate', 'inicio', 'volume'],
  tirar: ['ids'],
  palavra: ['palavra', 'vez', 'comeca', 'termina'],
  marcar: ['trecho', 'cenas'],
  montar: [],
  tela: ['em', 'ate', 'lugar'],
  video: ['legendas', 'grao', 'marca', 'titulos', 'descricao', 'hashtags'],
}
const DA_MARCADA = ['arquivo', 'palavra', 'junto', ...DA_CENA]

/** `cenas: [2, 5, 9]` = o mesmo passo em cada uma. */
export function passosAbertos(passos: readonly PassoDaEdicao[]): PassoDaEdicao[] {
  return passos.flatMap((p) => {
    const lista = (p as { cenas?: unknown }).cenas
    if (p?.tipo === 'marcar' || !Array.isArray(lista)) return [p]
    const { cenas: _c, ...um } = p as PassoDaEdicao & { cenas: number[] }
    return lista.map((cena: number) => ({ ...um, cena }) as PassoDaEdicao)
  })
}

/** Campo escrito errado passaria calado: o pedido inteiro e conferido antes de comecar. */
export function conferirPassos(passos: readonly PassoDaEdicao[]): string[] {
  const erros: string[] = []
  passos.forEach((p, n) => {
    const campos = CAMPOS_DO_PASSO[p?.tipo]
    if (!campos) {
      erros.push(`Passo ${n + 1}: não existe o tipo "${String(p?.tipo)}" (${Object.keys(CAMPOS_DO_PASSO).join(', ')}).`)
      return
    }
    const sobra = Object.keys(p).filter((k) => k !== 'tipo' && !campos.includes(k))
    if (sobra.length > 0) erros.push(`Passo ${n + 1} (${p.tipo}): não conheço ${sobra.map((k) => `"${k}"`).join(', ')}. Aceita: ${campos.join(', ') || 'nada'}.`)
    if (p.tipo === 'marcar')
      p.cenas?.forEach((c, k) => {
        const fora = Object.keys(c).filter((x) => !DA_MARCADA.includes(x))
        if (fora.length > 0) erros.push(`Passo ${n + 1} (marcar), cena ${k + 1}: não conheço ${fora.map((x) => `"${x}"`).join(', ')}. Aceita: ${DA_MARCADA.join(', ')}.`)
      })
  })
  return erros
}

const entre = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const r3 = (v: number): number => Math.round(v * 1000) / 1000

function numero(v: unknown, nome: string, a: number, b: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`"${nome}" tem de ser um número.`)
  if (v < a || v > b) throw new Error(`"${nome}" vai de ${a} a ${b} (veio ${v}).`)
  return v
}

/** "A3"/"V2" (como a linha do tempo mostra) ou o numero, contando de 0. */
export function faixaPedida(v: number | string, primeira = 1): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, Math.round(v))
  const m = /^\s*([av])?\s*(\d+)\s*$/i.exec(String(v))
  if (!m) throw new Error(`Não existe a faixa "${String(v)}".`)
  return Math.max(0, m[1] ? Number(m[2]) - primeira : Number(m[2]))
}

// ------------------------------------------------------------- a cena

/** O ritmo (o grafico da cena) em palavras -> o preset do nucleo ou a bezier desenhada. */
export const CURVAS = ['constante', 'suave', 'acelera', 'freia', 'chega-rapido'] as const
export const CURVA_DO_NUCLEO: Record<(typeof CURVAS)[number], { curve: MotionCurve; pontos: CurvePoints | null }> = {
  constante: { curve: 'linear', pontos: null },
  suave: { curve: 'ease-in-out', pontos: null },
  acelera: { curve: 'ease-in', pontos: null },
  freia: { curve: 'ease-out', pontos: null },
  // O pan do Levi (Nia E08, 24/11): chega rapido e assenta.
  'chega-rapido': { curve: 'ease-out', pontos: [0, 0, 0.052, 0.964] },
}
export function curvaPedida(nome: string): { curve: MotionCurve; pontos: CurvePoints | null } {
  const c = CURVA_DO_NUCLEO[nome as (typeof CURVAS)[number]]
  if (!c) throw new Error(`Não existe a curva "${nome}" (${CURVAS.join(', ')}).`)
  return c
}
export function efeitoPedido(nome: string): Scene['effect'] {
  if (!(SCENE_EFFECTS as readonly string[]).includes(nome)) throw new Error(`Não existe o efeito "${nome}" (${SCENE_EFFECTS.join(', ')}).`)
  return nome as Scene['effect']
}
export function transicaoPedida(nome: string): Transition {
  if (!(TRANSITIONS_NA_TELA as readonly string[]).includes(nome)) throw new Error(`Não existe a transição "${nome}" (${TRANSITIONS_NA_TELA.join(', ')}).`)
  return nome as Transition
}
/** O ajuste da emenda pedido em quadros ou em segundos. undefined = os padroes do tipo. */
export function ajustePedido(p: { quadros?: number; segundos?: number; intensidade?: number; borrao?: number; cor?: string }): AjusteDaTransicao | undefined {
  const quadros = p.quadros ?? (p.segundos === undefined ? undefined : p.segundos * VIDEO_FPS)
  const a: AjusteDaTransicao = {
    ...(quadros === undefined ? {} : { frames: Math.round(numero(quadros, 'quadros', 2, 72)) }),
    ...(p.intensidade === undefined ? {} : { intensidade: numero(p.intensidade, 'intensidade', 0, 1) }),
    ...(p.borrao === undefined ? {} : { borrao: numero(p.borrao, 'borrao', 0, 1) }),
    ...(p.cor === undefined ? {} : { cor: p.cor }),
  }
  return Object.keys(a).length > 0 ? a : undefined
}

export interface MudancaPronta {
  cena: Partial<Scene>
  /** O enquadramento de cada metade, quando mudou. */
  foco: { x: number; y: number } | null
  focoB: { x: number; y: number } | null
  dito: string[]
}

type Metade = Pick<ImageAsset, 'width' | 'height' | 'focusX' | 'focusY'>

/** O pedido de uma cena -> o que muda no bloco e no enquadramento. `instante` resolve os pontos do video. */
export function mudancaDaCena(
  m: MudancaDaCena,
  cena: Scene,
  cima: Metade | undefined,
  baixo: Metade | undefined,
  formato: Formato,
  instante: (o: Onde) => number,
): MudancaPronta {
  const s: Partial<Scene> = {}
  const dito: string[] = []
  const diz = (t: string): void => void dito.push(t)
  const daB = (['entradaB', 'focoXB', 'focoYB', 'efeitoB', 'intensidadeB', 'zoomB', 'zoomEmB', 'cameraB', 'parallaxB', 'espelharB'] as const).filter((k) => m[k] !== undefined)
  if (daB.length > 0 && !baixo) throw new Error(`A tela não está dividida nesta cena: ${daB.join(', ')} não ${daB.length > 1 ? 'valem' : 'vale'}.`)

  if (m.velocidade !== undefined) {
    const v = numero(m.velocidade, 'velocidade', 0.25, 4)
    s.velocidade = v === 1 ? undefined : v
    diz(`${v}x`)
  }
  if (m.comecouEm !== undefined) {
    const t = instante(m.comecouEm)
    const andou = (cena.start - t) * velocidadeDa({ velocidade: m.velocidade ?? cena.velocidade })
    if (andou < -0.5 / VIDEO_FPS) throw new Error(`O arquivo começaria em ${t.toFixed(2)} s, depois do começo da cena (${cena.start.toFixed(2)} s).`)
    s.sourceStart = r3(Math.max(0, andou))
    diz(`continua o arquivo que começou em ${t.toFixed(2)} s (entrada ${s.sourceStart} s)`)
  } else if (m.entrada !== undefined) {
    s.sourceStart = numero(m.entrada, 'entrada', 0, 36000)
    diz(`entrada ${s.sourceStart} s`)
  }
  if (m.entradaB !== undefined) {
    s.sourceStartB = numero(m.entradaB, 'entradaB', 0, 36000)
    diz(`embaixo entra em ${s.sourceStartB} s`)
  }
  if (m.efeito !== undefined) {
    s.effect = efeitoPedido(m.efeito)
    diz(m.efeito)
  }
  if (m.intensidade !== undefined) s.intensity = numero(m.intensidade, 'intensidade', 0.02, 0.2)
  if (m.efeitoB !== undefined) {
    s.effectB = m.efeitoB === 'segue' ? null : efeitoPedido(m.efeitoB)
    diz(`embaixo ${m.efeitoB}`)
  }
  if (m.intensidadeB !== undefined) s.intensityB = numero(m.intensidadeB, 'intensidadeB', 0.02, 0.2)
  const zoom = (v: number | undefined, onde: { x: number; y: number } | undefined, nome: 'escala' | 'escalaB', origem: 'escalaOrigem' | 'escalaOrigemB'): void => {
    if (v === undefined && onde === undefined) return
    const z = v === undefined ? (cena[nome] ?? 1) : numero(v, 'zoom', 1, 4)
    s[nome] = z > 1.0001 ? z : undefined
    s[origem] = z > 1.0001 ? (onde ? { x: numero(onde.x, 'zoomEm.x', 0, 1), y: numero(onde.y, 'zoomEm.y', 0, 1) } : (cena[origem] ?? { x: 0.5, y: 0.5 })) : undefined
    diz(z > 1.0001 ? `zoom fixo ${z}` : 'sem zoom fixo')
  }
  zoom(m.zoom, m.zoomEm, 'escala', 'escalaOrigem')
  zoom(m.zoomB, m.zoomEmB, 'escalaB', 'escalaOrigemB')
  const quadro = medidasDo(formato)
  const inteiro = quadro.width / quadro.height
  const camera = (c: PontosDaCamera | undefined, img: Metade | undefined, campo: 'camera' | 'cameraB'): void => {
    if (c === undefined) return
    if (c === 'desligar') {
      s[campo] = null
      diz('câmera desligada')
      return
    }
    if (!img || !(img.height > 0)) throw new Error('Não sei o tamanho da imagem desta cena para a câmera livre.')
    const r = cameraDosPontos(c.pontos ?? [], img.width / img.height, baixo ? inteiro * 2 : inteiro)
    s[campo] = r.camera
    diz(`câmera livre de ${r.camera.keys.length + 2} pontos${r.presos ? ` (${r.presos} parado na borda da imagem)` : ''}`)
  }
  camera(m.camera, cima, 'camera')
  camera(m.cameraB, baixo, 'cameraB')
  const parallax = (p: MudancaDaCena['parallax'], outro: boolean, campo: 'parallax' | 'parallaxB'): void => {
    if (p === undefined) {
      // Pediu outro movimento: o parallax manda no lugar deles, entao sai.
      if (outro && cena[campo]) {
        s[campo] = null
        diz('parallax desligado')
      }
      return
    }
    if (p === false) {
      s[campo] = null
      diz('sem parallax')
      return
    }
    const lido = parallaxSchema.safeParse({ ...PARALLAX_PADRAO, ...cena[campo], ...(p === true ? {} : p) })
    if (!lido.success) throw new Error(`Parallax: "direcao" é ${DIRECOES_DO_PARALLAX.join(', ')}, e "forca" vai de 0 a 1.`)
    s[campo] = lido.data
    diz(`parallax ${lido.data.direcao} a ${Math.round(lido.data.forca * 100)}%`)
  }
  parallax(m.parallax, (m.efeito !== undefined && m.efeito !== 'nenhum') || (m.camera !== undefined && m.camera !== 'desligar'), 'parallax')
  parallax(m.parallaxB, (m.efeitoB !== undefined && m.efeitoB !== 'nenhum') || (m.cameraB !== undefined && m.cameraB !== 'desligar'), 'parallaxB')
  if (m.curva !== undefined) {
    const c = curvaPedida(m.curva)
    s.curve = c.curve
    s.curvePoints = c.pontos
    diz(`ritmo ${m.curva}`)
  }
  if (m.espelhar !== undefined) {
    s.espelhar = m.espelhar
    diz(m.espelhar ? 'espelhada' : 'sem espelhar')
  }
  if (m.espelharB !== undefined) s.espelharB = m.espelharB
  if (m.giro !== undefined) {
    if (![0, 90, 180, 270].includes(m.giro)) throw new Error('"giro" é 0, 90, 180 ou 270.')
    s.rotation = m.giro as Scene['rotation']
    diz(`giro ${m.giro}°`)
  }
  const foco = (x: number | undefined, y: number | undefined, img: Metade | undefined): { x: number; y: number } | null => {
    if ((x === undefined && y === undefined) || !img) return null
    const f = { x: x === undefined ? img.focusX : numero(x, 'focoX', 0, 1), y: y === undefined ? img.focusY : numero(y, 'focoY', 0, 1) }
    diz(`foco ${r3(f.x)}, ${r3(f.y)}`)
    return f
  }
  return { cena: s, foco: foco(m.focoX, m.focoY, cima), focoB: foco(m.focoXB, m.focoYB, baixo), dito }
}

/** Cima vai para baixo, com tudo o que e dela: clipe, entrada, movimento, zoom, camera e espelho. */
export function metadesTrocadas(c: Scene): Scene {
  if (c.imageIndexB === null) throw new Error('A tela não está dividida nesta cena.')
  return {
    ...c,
    imageIndex: c.imageIndexB,
    imageIndexB: c.imageIndex,
    sourceStart: c.sourceStartB ?? 0,
    sourceStartB: c.sourceStart ?? 0,
    // null = "segue a de cima": trocadas, cada uma continua com o movimento que mostrava.
    effect: c.effectB ?? c.effect,
    effectB: c.effect,
    intensity: c.intensityB ?? c.intensity,
    intensityB: c.intensity,
    escala: c.escalaB,
    escalaB: c.escala,
    escalaOrigem: c.escalaOrigemB,
    escalaOrigemB: c.escalaOrigem,
    camera: c.cameraB ?? null,
    cameraB: c.camera ?? null,
    parallax: c.parallaxB ?? null,
    parallaxB: c.parallax ?? null,
    espelhar: c.espelharB,
    espelharB: c.espelhar,
  }
}

// ------------------------------------------------------------- a sobra do clipe

export interface FaltaDeClipe {
  /** Contando de 0. */
  cena: number
  metade: 'cima' | 'baixo'
  /** Quanto da cena fica com o ultimo quadro parado. */
  paradoSec: number
  /** Quanto disso e da transicao de saida (o resto, da propria cena). */
  naTransicao: boolean
  /** A entrada que resolve. null = o clipe e curto para esta cena, venha de onde vier. */
  entrada: number | null
  /** Sem entrada que resolva: a velocidade que faz o clipe render. */
  velocidade: number | null
}

/**
 * ONDE O CLIPE NAO CHEGA AO FIM DA CENA, na conta do proprio render: a transicao
 * faz a cena comecar antes do corte e acabar depois dele, e o clipe tem de cobrir
 * isso tambem. O que falta vira quadro parado.
 */
export function faltasDeClipe(plan: ScenePlan, images: readonly ImageAsset[], rosto: Pick<RostoDoProjeto, 'capa'> | null = null, duracao?: number): FaltaDeClipe[] {
  const cenas = plan.scenes
  if (cenas.length === 0) return []
  const fim = Math.max(duracao ?? 0, cenas.at(-1)!.end)
  const marcas = [...cenas.map((c) => Math.round(c.start * VIDEO_FPS)), totalFrames(fim)]
  const bases = cenas.map((_, i) => marcas[i + 1]! - marcas[i]!)
  const lugares = cenas.map((c) => lugarDoBloco(c, images[c.imageIndex]?.path, rosto))
  const emendas = quadrosDasEmendas(cenas, bases, lugares)
  const saida: FaltaDeClipe[] = []
  cenas.forEach((c, i) => {
    if (lugares[i] === 'cheio') return
    const vel = velocidadeDa(c)
    const entra = Math.floor(emendas[i]! / 2)
    const sai = Math.ceil((emendas[i + 1] ?? 0) / 2)
    const naTela = bases[i]! + entra + sai
    const ver = (img: ImageAsset | undefined, comeca: number, metade: 'cima' | 'baixo'): void => {
      if (!img || img.kind !== 'video' || img.durationSec === undefined) return
      const total = Math.floor(img.durationSec * VIDEO_FPS)
      // So a de cima recua com a transicao (toRenderProps faz assim).
      const recuo = metade === 'cima' ? Math.round(entra * vel) : 0
      const inicio = entre(Math.round(comeca * VIDEO_FPS) - recuo, 0, Math.max(total - 1, 0))
      const tem = Math.floor((total - inicio) / vel)
      if (tem >= naTela) return
      const cabe = total - Math.ceil(naTela * vel)
      const rende = Math.floor((total / naTela) * 100) / 100
      saida.push({
        cena: i,
        metade,
        paradoSec: r3((naTela - tem) / VIDEO_FPS),
        naTransicao: naTela - tem <= sai,
        entrada: cabe >= 0 ? Math.floor(((cabe + recuo) / VIDEO_FPS) * 1000) / 1000 : null,
        velocidade: cabe >= 0 || rende < 0.25 ? null : rende,
      })
    }
    // Em parallax o clipe e um quadro congelado de proposito.
    if (!c.parallax) ver(images[c.imageIndex], c.sourceStart ?? 0, 'cima')
    if (c.imageIndexB !== null && !c.parallaxB) ver(images[c.imageIndexB], c.sourceStartB ?? 0, 'baixo')
  })
  return saida
}

export function faltaEmTexto(f: FaltaDeClipe): string {
  const onde = `Cena ${f.cena + 1}${f.metade === 'baixo' ? ' (metade de baixo)' : ''}`
  const jeito = f.entrada !== null ? `entrada ${f.entrada} resolve` : f.velocidade !== null ? `o clipe é curto: ${f.velocidade}x resolve, ou outro clipe` : 'o clipe é curto demais: troque'
  return `${onde}: sem sobra ${f.naTransicao ? 'para a transição' : 'para a cena'}, para no último quadro por ${f.paradoSec.toFixed(2)} s (${jeito}).`
}

// ------------------------------------------------------------- o som

export interface ArquivoDeSom {
  durationSec: number
  /** Onde ele bate, e onde comeca a se ouvir (medirSom). */
  ataqueSec?: number
  inicioSomSec?: number
}

export interface LugarDoSom {
  at: number
  inicioSec: number
  usarSec: number | null
  /** Quanto silencio do comeco do arquivo ficou de fora. */
  pulou: number
  /** Onde a pancada cai no video. null = nao se sabe. */
  bateEm: number | null
}

/** Um triz antes do primeiro som: o corte seco em cima da onda estala. */
const FOLGA_DO_SOM = 0.012

/**
 * ONDE O SOM ENTRA. `bate` poe a PANCADA no ponto, e nao o comeco do arquivo:
 * o silencio que muitos efeitos trazem na frente fica de fora. Um riser, que so
 * chega ao maximo no fim, comeca antes e termina ali.
 */
export function lugarDoSom(p: { em?: number; bate?: number; ate?: number; duracao?: number; inicio?: number }, a: ArquivoDeSom): LugarDoSom {
  const ataque = a.ataqueSec
  let inicioSec = p.inicio ?? 0
  let at: number
  if (p.bate !== undefined) {
    if (ataque === undefined) throw new Error('Não consegui medir onde este som bate: use "em".')
    if (p.inicio !== undefined && p.inicio > ataque) throw new Error(`O início pedido (${p.inicio} s) já passa da pancada (${ataque.toFixed(2)} s do arquivo).`)
    if (p.inicio === undefined) inicioSec = Math.max(0, Math.min(a.inicioSomSec ?? 0, ataque) - FOLGA_DO_SOM)
    if (inicioSec < 0.03 && p.inicio === undefined) inicioSec = 0
    at = p.bate - (ataque - inicioSec)
    // Nao cabe antes do comeco do video: entra ja andado, e a pancada continua no ponto.
    if (at < 0) {
      inicioSec -= at
      at = 0
    }
  } else if (p.em !== undefined) at = p.em
  else if (p.ate !== undefined) at = p.ate - (p.duracao ?? a.durationSec - inicioSec)
  else throw new Error('Diga onde o som entra: "em", "bate" ou "ate".')
  if (at < 0) {
    inicioSec -= at
    at = 0
  }
  const resto = a.durationSec - inicioSec
  if (resto <= 0.03) throw new Error(`O arquivo tem só ${a.durationSec.toFixed(2)} s: não sobra som a partir de ${inicioSec.toFixed(2)} s.`)
  const quer = p.ate !== undefined ? p.ate - at : p.duracao
  if (quer !== undefined && quer <= 0.03) throw new Error('O som acabaria antes de começar.')
  return {
    at: r3(at),
    inicioSec: r3(inicioSec),
    usarSec: quer === undefined || quer >= resto - 0.005 ? (quer === undefined ? null : r3(resto)) : r3(quer),
    pulou: p.inicio === undefined ? r3(inicioSec) : 0,
    bateEm: ataque === undefined || ataque < inicioSec - 0.02 ? null : r3(at + ataque - inicioSec),
  }
}

/** A primeira faixa livre no intervalo. */
export function faixaLivre(ocupados: readonly { faixa: number; at: number; fim: number }[], de: number, ate: number, desde = 0, fora: readonly number[] = []): number {
  let f = desde
  while (fora.includes(f) || ocupados.some((o) => o.faixa === f && de < o.fim - 1e-3 && ate > o.at + 1e-3)) f++
  return f
}

// ------------------------------------------------------------- a palavra

/**
 * O TEMPO DE UMA PALAVRA, corrigido na mao (um numero saiu meio segundo
 * atrasado). As vizinhas cedem o que for preciso, e nunca se cruzam.
 */
export function corrigirPalavra(words: readonly Word[], de: number, ate: number, p: { comeca?: number; termina?: number }): Word[] {
  if (p.comeca === undefined && p.termina === undefined) throw new Error('Diga "comeca", "termina" ou os dois (segundos do vídeo).')
  const minimo = 0.04
  const antes = words[de - 1]
  const depois = words[ate + 1]
  const comeca = p.comeca ?? words[de]!.start
  if (antes && comeca < antes.start + minimo) throw new Error(`"${words[de]!.text}" passaria por cima de "${antes.text}" (que começa em ${antes.start.toFixed(2)} s).`)
  if (depois && comeca > depois.start - minimo) throw new Error(`"${words[de]!.text}" passaria por cima de "${depois.text}" (que começa em ${depois.start.toFixed(2)} s).`)
  const dura = words[ate]!.end - words[de]!.start
  const quer = p.termina ?? Math.max(words[ate]!.end, comeca + Math.min(dura, 0.2))
  const termina = Math.min(quer, depois?.start ?? Infinity)
  if (termina < comeca + minimo * (ate - de + 1)) throw new Error(`"${words[de]!.text}" acabaria antes de começar.`)
  // Mais de uma palavra ("vinte e nove"): a fala inteira anda, cada uma na proporcao dela.
  const v0 = words[de]!.start
  const escala = (termina - comeca) / Math.max(words[ate]!.end - v0, 0.01)
  return words.map((w, i) => {
    if (i === de - 1) return { ...w, end: r3(Math.min(w.end, comeca)) }
    if (i < de || i > ate) return w
    return { ...w, start: r3(comeca + (w.start - v0) * escala), end: r3(i === ate ? termina : comeca + (w.end - v0) * escala) }
  })
}

// ------------------------------------------------------------- marcar o trecho

export interface MarcacaoDoTrecho {
  caminhos: string[]
  /** As posicoes que dividem a tela com a seguinte. */
  unioes: number[]
  /** Em que palavra do trecho cada cena entra (da segunda em diante). null = a divisao de sempre. */
  cortes: number[] | null
  /** Quais `cenas` do pedido caem em cada bloco que vai nascer (duas na tela dividida). */
  blocos: number[][]
}

/** O pedido de um trecho nas marcas da Biblioteca (fita, unioes e cortes por palavra). */
export function marcacaoDoTrecho(trecho: { start: number; end: number; text: string }, palavras: readonly Word[], cenas: readonly CenaMarcada[], duracao: number): MarcacaoDoTrecho {
  const dele = palavrasDoTrecho(palavras, trecho.start, trecho.end)
  const blocos: number[][] = []
  const unioes: number[] = []
  cenas.forEach((c, k) => {
    if (typeof c.arquivo !== 'string' || c.arquivo === '') throw new Error(`cena ${k + 1}: falta o "arquivo".`)
    if (!c.junto) blocos.push([k])
    else if (k === 0 || blocos.at(-1)!.length > 1) throw new Error(`cena ${k + 1}: "junto" divide a tela com UMA cena antes dela.`)
    else {
      if (c.palavra !== undefined) throw new Error(`cena ${k + 1}: a cena "junto" entra com a de cima, sem "palavra".`)
      blocos.at(-1)!.push(k)
      unioes.push(k - 1)
    }
  })
  const entram = blocos.slice(1).map((b) => cenas[b[0]!]!.palavra)
  let cortes: number[] | null = null
  if (entram.some((p) => p !== undefined)) {
    const faltam = blocos.slice(1).filter((_, i) => entram[i] === undefined)
    if (faltam.length > 0) throw new Error(`cena ${faltam[0]![0]! + 1}: diga em que "palavra" ela entra (ou não diga em nenhuma, e o trecho se divide sozinho).`)
    let anterior = 0
    cortes = entram.map((p, i) => {
      const k = blocos[i + 1]![0]! + 1
      let n: number
      if (typeof p === 'number') {
        if (p < trecho.start - 0.05 || p > Math.min(trecho.end, duracao) + 0.05) throw new Error(`cena ${k}: ${p} s fica fora do trecho (${trecho.start.toFixed(2)} a ${trecho.end.toFixed(2)} s).`)
        n = dele.reduce((m, w, j) => (Math.abs(w.start - p) < Math.abs(dele[m]!.start - p) ? j : m), 0)
      } else {
        const f = lerFala(p!)
        // Sem dizer a vez, a primeira DEPOIS da cena anterior: a lista anda para a frente.
        const a = acharNaFala(f.texto, f.vez > 1 ? dele : dele.slice(anterior + 1), f.vez, f.desde)
        if (!a) throw new Error(`cena ${k}: o trecho não diz "${p}"${anterior > 0 ? ' depois da cena anterior' : ''} ("${trecho.text}").`)
        n = f.vez > 1 ? a.de : a.de + anterior + 1
      }
      if (n <= anterior) throw new Error(`cena ${k}: entra antes (ou junto) da cena anterior.`)
      anterior = n
      return n
    })
  }
  return { caminhos: cenas.map((c) => c.arquivo), unioes, cortes, blocos }
}

/** Cena que passa disto pede outra no meio (o ritmo dos shorts dele: 1,4 s em media). */
const LONGA_SEC = 2.2

/** O que olhar depois de montar: o mesmo clipe em cenas seguidas, cena longa, clipe repetido no video. */
export function avisosDaMontagem(plan: ScenePlan, images: readonly { path: string }[], formato: Formato): string[] {
  const nome = (c: Scene): string => images[c.imageIndex]?.path ?? ''
  const curto = (p: string): string => p.split(/[\\/]/).slice(-3).join('/').replace('/shots/', '/')
  const avisos: string[] = []
  const seguidas = plan.scenes.flatMap((c, i) => (i > 0 && nome(c) === nome(plan.scenes[i - 1]!) ? [i + 1] : []))
  if (seguidas.length > 0) avisos.push(`O mesmo clipe em duas cenas seguidas: ${seguidas.join(', ')}.`)
  if (formato === 'short') {
    const longas = plan.scenes.flatMap((c, i) => (c.end - c.start > LONGA_SEC ? [`${i + 1} (${(c.end - c.start).toFixed(1)} s)`] : []))
    if (longas.length > 0) avisos.push(`Cenas com mais de ${LONGA_SEC} s: ${longas.join(', ')}.`)
  }
  const vezes = new Map<string, number>()
  for (const c of plan.scenes) vezes.set(nome(c), (vezes.get(nome(c)) ?? 0) + 1)
  const repetidos = [...vezes].filter(([, n]) => n > 1).map(([p, n]) => `${curto(p)} (${n}x)`)
  if (repetidos.length > 0) avisos.push(`Clipe repetido no vídeo: ${repetidos.join(', ')}.`)
  return avisos
}

/** O clarao da abertura dos videos dele: sobe a luz e desce em 1 s. */
export const FLASH_DA_ABERTURA = {
  duracao: 0.96,
  forca: 0.35,
  cor: { exposicao: 0.6, mestre: [{ x: 0, y: 0 }, { x: 0.2293, y: 0.3367 }, { x: 0.556, y: 0.88 }, { x: 1, y: 1 }] },
} as const

export function cartaoPedido(c: Partial<Cartao>): Partial<Cartao> {
  if (c.entrada !== undefined && !(ENTRADAS_DO_CARTAO as readonly string[]).includes(c.entrada)) throw new Error(`Não existe a entrada de cartão "${c.entrada}" (${ENTRADAS_DO_CARTAO.join(', ')}).`)
  return c
}

export type { Onde, Regua }

// ------------------------------------------------------------- ler a fala

/**
 * A FALA COM OS TEMPOS, em texto curto: cada trecho do roteiro (o numero que o
 * passo "marcar" usa), a cena em que ele cai, e cada palavra com o instante em
 * que comeca. Uma pausa de verdade aparece como "...".
 */
export function falaComTempos(
  s: { palavras: readonly Word[]; trechos: readonly { text: string; start: number; end: number }[] | null; cenas: readonly { start: number; end: number }[] },
  p: { de?: number; ate?: number; fins?: boolean } = {},
): string {
  const de = p.de ?? 0
  const ate = p.ate ?? Infinity
  const t = (v: number): string => v.toFixed(2)
  const cenaDe = (x: number): number => s.cenas.findIndex((c, i) => x < c.end - 1e-3 || i === s.cenas.length - 1) + 1
  const linha = (ws: readonly Word[]): string =>
    ws
      .map((w, i) => {
        const prox = ws[i + 1]
        return `${w.text}@${t(w.start)}${p.fins ? `-${t(w.end)}` : ''}${prox && prox.start - w.end > 0.18 ? ' ...' : ''}`
      })
      .join(' ')
  const partes = s.trechos && s.trechos.length > 0 ? s.trechos.map((b, i) => ({ nome: `trecho ${i + 1}`, start: b.start, end: b.end, prox: s.trechos![i + 1]?.start ?? Infinity })) : [{ nome: 'fala', start: 0, end: s.palavras.at(-1)?.end ?? 0, prox: Infinity }]
  return partes
    .filter((b) => b.end > de && b.start < ate)
    .map((b, i, todas) => {
      const ws = s.palavras.filter((w) => w.start >= (i === 0 && b.start <= (s.trechos?.[0]?.start ?? 0) ? 0 : b.start) - 1e-6 && w.start < (todas[i + 1]?.start ?? b.prox) - 1e-6 && w.start >= de - 1e-6 && w.start <= ate)
      return `${b.nome} (${t(b.start)}-${t(b.end)}${s.cenas.length > 0 ? `, cena ${cenaDe(b.start + 0.5 / VIDEO_FPS)}` : ''}): ${linha(ws)}`
    })
    .join('\n')
}

import { create } from 'zustand'
import { AJUSTE_DE_COR_PADRAO, MOTION_CURVE_DEFAULT, type SobreposicaoSalva } from '@shared/contract'
import { corVivaDa, estiloDe, ESTILOS, lugarLongeDoRosto, novaSemente, outroEstilo, type EstiloPronto } from '@shared/estilo-do-motion'
import { lugarDoBloco, type LugarDoRosto } from '@shared/rosto'
import { INFO_DO_MODELO, motionDoClipeSchema, novoMotion, semDestaque, type ModeloDeMotion, type MotionDoClipe } from '@shared/motion'
import type { Clima } from '@shared/acabamento'
import { ehCartaz, ehDeAnime, type ModeloDeAnime } from '@shared/anime'
import { cenasDe, coresDaCena, lerRecorte, pedirLetraJaponesa, querDuas, recortarNoClipe } from './anime'
import { kanjiDaFala } from '@shared/letras-do-cartaz'
import { useProject } from './project'

/**
 * (2.24) AS CENAS DE MOTION E OS CLIMAS no projeto aberto: a galeria, o clipe
 * novo na agulha, e o JEITO DELE -- as cores e a letra que ele escolheu na
 * ultima vez viram as do proximo motion, para o canal inteiro falar a mesma
 * lingua sem ele configurar tudo de novo.
 */
export const useGaleria = create<{ aberta: boolean }>(() => ({ aberta: false }))

export function abrirGaleria(): void {
  if (useProject.getState().audio) useGaleria.setState({ aberta: true })
}

const CHAVE = 'dangai.motion.jeito'
const DO_JEITO = [
  'cor', 'corDeDestaque', 'corDoFundo', 'fonte', 'negrito', 'italico', 'ritmo', 'maiusculas',
  'composicao', 'entrada', 'acabamento', 'marca', 'fundo', 'passos', 'naFala',
] as const

export function jeitoDoMotion(): Partial<MotionDoClipe> {
  try {
    const bruto: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '{}')
    const r = motionDoClipeSchema.partial().safeParse(bruto)
    if (!r.success) return {}
    return Object.fromEntries(DO_JEITO.flatMap((c) => (bruto && typeof bruto === 'object' && c in bruto ? [[c, r.data[c]]] : [])))
  } catch {
    return {}
  }
}

/** Guarda so o que e do jeito dele; o texto e o tamanho sao de cada clipe. */
export function lembrarJeito(patch: Partial<MotionDoClipe>): void {
  const meu = Object.fromEntries(DO_JEITO.flatMap((c) => (patch[c] !== undefined ? [[c, patch[c]]] : [])))
  if (Object.keys(meu).length === 0) return
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...jeitoDoMotion(), ...meu }))
  } catch {
    // Sem localStorage, o proximo nasce com o padrao; o video segue certo.
  }
}

/**
 * AS ESCOLHAS DA GALERIA: um estilo pronto, o que ele usou por ultimo ('meu'),
 * ou um diferente a cada motion ('variar'); e de onde sai a cor de destaque.
 */
export interface EscolhaDaGaleria {
  estilo: string
  corDaCena: boolean
}
const CHAVE_DA_GALERIA = 'dangai.motion.galeria'
export function escolhaDaGaleria(): EscolhaDaGaleria {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_DA_GALERIA) ?? '{}') as Partial<EscolhaDaGaleria>
    return { estilo: typeof x.estilo === 'string' ? x.estilo : 'variar', corDaCena: x.corDaCena === true }
  } catch {
    return { estilo: 'variar', corDaCena: false }
  }
}
export function lembrarGaleria(e: EscolhaDaGaleria): void {
  try {
    localStorage.setItem(CHAVE_DA_GALERIA, JSON.stringify(e))
  } catch {
    // Sem localStorage: a proxima galeria abre no padrao.
  }
}

/** Os estilos dos motions que tocam antes deste ponto, em ordem (o "variar" foge deles). */
function estilosAntes(at: number): string[] {
  return useProject
    .getState()
    .sobreposicoes.filter((o) => o.tipo === 'motion' && o.motion && o.at <= at)
    .sort((a, b) => a.at - b.at)
    .flatMap((o) => estiloDe(o.motion!) ?? [])
}

/** O jeito de um motion que nasce em `at`, pela escolha da galeria. */
export function jeitoEscolhido(escolha: EscolhaDaGaleria, at: number, acaso = Math.random()): Partial<MotionDoClipe> {
  const meu = jeitoDoMotion()
  const pronto: EstiloPronto | undefined =
    escolha.estilo === 'variar' ? outroEstilo(estilosAntes(at), acaso) : ESTILOS.find((e) => e.id === escolha.estilo)
  return pronto ? { ...meu, ...pronto.estilo } : meu
}

/** A cor mais viva da cena que toca neste instante, ou null (cena sem cor, ou so ele na tela). */
export async function corDaCenaEm(t: number): Promise<string | null> {
  const s = useProject.getState()
  const cena = s.plan?.scenes.find((c) => t >= c.start && t < c.end)
  const imagem = cena && s.images[cena.imageIndex]
  if (!imagem?.thumbnail) return null
  try {
    const el = new Image()
    el.src = imagem.thumbnail
    await el.decode()
    const tela = document.createElement('canvas')
    tela.width = 96
    tela.height = Math.max(1, Math.round((96 * el.naturalHeight) / Math.max(1, el.naturalWidth)))
    const g = tela.getContext('2d', { willReadFrequently: true })
    if (!g) return null
    g.drawImage(el, 0, 0, tela.width, tela.height)
    return corVivaDa(g.getImageData(0, 0, tela.width, tela.height).data)
  } catch {
    return null
  }
}

/** Onde o rosto dele esta neste instante. null = projeto sem rosto. */
export function rostoEm(t: number): LugarDoRosto | null {
  const s = useProject.getState()
  const cena = s.plan?.scenes.find((c) => t >= c.start && t < c.end)
  return s.rosto && cena ? lugarDoBloco(cena, s.images[cena.imageIndex]?.path, s.rosto) : null
}

/** Onde este modelo fica neste instante, sem tampar o rosto dele. */
export function lugarDoMotion(modelo: ModeloDeMotion, t: number): ReturnType<typeof lugarLongeDoRosto> {
  const { rosto, formato } = useProject.getState()
  // A cena de anime e a tela inteira: nao ha de onde fugir.
  if (ehDeAnime(modelo)) return { x: 0, y: 0, largura: 1 }
  const deitado = formato === 'long'
  const padrao = { x: 0, y: deitado ? INFO_DO_MODELO[modelo].y.horizontal : INFO_DO_MODELO[modelo].y.vertical }
  const lugar = rostoEm(t)
  return rosto && lugar ? lugarLongeDoRosto(modelo, lugar, rosto, deitado, padrao) : { ...padrao, largura: 1 }
}

/** O que ele diz entre estes dois instantes, para escrever no motion. */
export function falaEntre(de: number, ate: number): string {
  const palavras = useProject.getState().transcript?.words ?? []
  return palavras
    .filter((p) => p.start >= de - 0.1 && p.start < ate - 0.15)
    .map((p) => p.text.trim())
    .filter(Boolean)
    .join(' ')
}

/** O nome do clipe na faixa: o que esta escrito nele. */
export function nomeDoMotion(m: MotionDoClipe): string {
  const texto = m.modelo === 'versus' || m.modelo === 'duelo' ? `${m.titulo} x ${m.apoio}` : m.modelo === 'ranking' || m.modelo === 'posto' ? `${m.extra} ${m.titulo}` : m.titulo
  return semDestaque(texto).slice(0, 40) || INFO_DO_MODELO[m.modelo].nome
}

type Clipe = ReturnType<typeof useProject.getState>['sobreposicoes'][number]

const fimDe = (o: SobreposicaoSalva): number => o.at + (o.usarSec ?? o.durationSec - o.inicioSec)
const cruza = (o: SobreposicaoSalva, at: number, ate: number): boolean => at < fimDe(o) - 1e-6 && ate > o.at + 1e-6

function clipeSemArquivo(prefixo: string, resto: Partial<Clipe> & Pick<Clipe, 'fileName' | 'tipo' | 'faixa' | 'at' | 'usarSec'>): Clipe {
  return {
    id: `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    path: '',
    url: '',
    durationSec: 3600,
    inicioSec: 0,
    x: 0,
    y: 0,
    escala: 1,
    opacidade: 1,
    aspecto: 16 / 9,
    rotacao: 0,
    efeito: 'nenhum',
    intensidade: 0.1,
    curva: MOTION_CURVE_DEFAULT,
    pontosDaCurva: null,
    espelhar: false,
    fadeInSec: 0,
    fadeOutSec: 0,
    ...resto,
  }
}

function por(nova: Clipe): void {
  useProject.setState((s) => ({
    sobreposicoes: [...s.sobreposicoes, nova],
    clipeSelecionado: { tipo: 'video', id: nova.id },
    outrosClipes: [],
    captionsOpen: false,
    binsOpen: false,
    projectDirty: true,
  }))
}

/** Um clipe de motion em `at`, na faixa acima de tudo o que ja toca ali, e ja escolhido. */
function porMotion(motion: MotionDoClipe, at: number, dur: number, onde: { x: number; y: number }): string {
  const cruzam = useProject.getState().sobreposicoes.filter((o) => cruza(o, at, at + dur))
  const nova = clipeSemArquivo('motion', {
    fileName: nomeDoMotion(motion),
    tipo: 'motion',
    motion,
    semLegenda: true,
    faixa: cruzam.length > 0 ? Math.max(...cruzam.map((o) => o.faixa)) + 1 : 0,
    at,
    usarSec: dur,
    x: onde.x,
    y: onde.y,
  })
  por(nova)
  return nova.id
}

/** Onde um motion novo comeca e quanto dura, sem passar do fim do video. */
function vagaPara(modelo: ModeloDeMotion): { at: number; dur: number } {
  const { playhead, audio } = useProject.getState()
  const info = INFO_DO_MODELO[modelo]
  const fimDoVideo = audio?.durationSec ?? playhead + info.dur
  const at = Math.max(0, Math.min(playhead, Math.max(0, fimDoVideo - 0.5)))
  return { at, dur: Math.max(0.5, Math.min(info.dur, fimDoVideo - at)) }
}

/**
 * (2.25) Uma cena de anime na agulha: a cena que esta na tela congela e vira o
 * desenho. O clipe entra na hora com a cena inteira; o personagem sem o fundo,
 * que leva um instante, chega depois nele.
 */
export async function adicionarAnime(modelo: ModeloDeAnime, acaso = Math.random()): Promise<string> {
  const { at, dur } = vagaPara(modelo)
  const [cores, cenas, pronto] = await Promise.all([coresDaCena(at + 0.01, acaso), cenasDe(at + 0.01, false), lerRecorte()])
  // No cartaz, o kanji vem do que ele fala ali: "o rei dos piratas" vira 海賊王.
  if (ehCartaz(modelo)) await pedirLetraJaponesa()
  const motion = {
    ...novoMotion(modelo, cores),
    ...(ehCartaz(modelo) ? { kanji: kanjiDaFala(falaEntre(at, at + dur)) } : {}),
    semente: novaSemente(),
    imagemA: cenas.a,
    imagemB: querDuas(modelo) ? cenas.b : null,
  }
  const id = porMotion(motion, at, dur, { x: 0, y: 0 })
  if (pronto) void recortarNoClipe(id)
  return id
}

/** Um motion na agulha, por cima de tudo o que ja toca ali, e ja escolhido. */
export async function adicionarMotion(modelo: ModeloDeMotion, escolha: EscolhaDaGaleria = escolhaDaGaleria(), acaso = Math.random()): Promise<string> {
  const cor = escolha.corDaCena ? await corDaCenaEm(useProject.getState().playhead) : null
  const { at, dur } = vagaPara(modelo)
  const onde = lugarDoMotion(modelo, at + 0.01)
  const motion = {
    ...novoMotion(modelo, { ...jeitoEscolhido(escolha, at, acaso), ...(cor ? { corDeDestaque: cor } : {}) }),
    semente: novaSemente(),
    largura: onde.largura,
    ...(onde.composicao ? { composicao: onde.composicao } : {}),
    ...(onde.tamanho ? { tamanho: onde.tamanho } : {}),
  }
  if (onde.rostoLimpo) {
    motion.fundo = 'escuro'
    motion.escurecer = Math.min(motion.escurecer, 0.3)
  }
  return porMotion(motion, at, dur, onde)
}

/**
 * Um clima: uma camada de ajuste com o acabamento e a cor prontos, no video
 * todo ou so na cena da agulha. Vai na faixa livre mais baixa, como o botao
 * Ajuste: pega as cenas, e os textos de cima continuam firmes e limpos.
 */
export function adicionarClima(clima: Clima, onde: 'video' | 'cena'): string | null {
  const { playhead, audio, plan, sobreposicoes } = useProject.getState()
  const fimDoVideo = audio?.durationSec ?? 0
  if (fimDoVideo <= 0) return null
  const bloco = plan?.scenes.find((c) => playhead >= c.start && playhead < c.end)
  const at = onde === 'video' ? 0 : (bloco?.start ?? playhead)
  const ate = onde === 'video' ? fimDoVideo : Math.min(bloco?.end ?? playhead + 3, fimDoVideo)
  let faixa = 0
  while (sobreposicoes.some((o) => o.faixa === faixa && cruza(o, at, ate))) faixa += 1
  const nova = clipeSemArquivo('ajuste', {
    fileName: `Clima: ${clima.nome}`,
    tipo: 'ajuste',
    cor: { ...AJUSTE_DE_COR_PADRAO, ...clima.cor },
    acabamento: { ...clima.acabamento },
    faixa,
    at,
    usarSec: Math.max(0.2, ate - at),
  })
  por(nova)
  return nova.id
}

/**
 * A AREA DE UM EFEITO ABERTA NO PREVIEW (ver AreaNoPreview): qual efeito esta
 * sendo ajustado em cima do video. Uma de cada vez.
 */
export const useAreaAberta = create<{ efeito: string | null }>(() => ({ efeito: null }))

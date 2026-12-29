import { create } from 'zustand'
import { medidasDo } from '@shared/contract'
import { janelaDaCena } from '@shared/plan'
import { lugarDoBloco } from '@shared/rosto'
import { cabeParallax, origemDoParallax, PARALLAX_PADRAO, type Camadas, type Parallax } from '@shared/parallax'
import { useProject, type ProjectState } from './project'

/**
 * (2.33) AS CAMADAS DO PARALLAX do projeto aberto. O projeto guarda so a forca e
 * a direcao; o personagem recortado e o fundo sem ele sao feitos por tras (ou
 * achados prontos no PC) quando um bloco com parallax aparece, inclusive ao abrir,
 * trocar a cena ou mexer no ponto de entrada. Enquanto isso, o movimento comum.
 */
export const useCamadas = create<{
  /** null = nesta imagem nao ha quem recortar. */
  prontas: Readonly<Record<string, Camadas | null>>
  fazendo: readonly string[]
}>(() => ({ prontas: {}, fazendo: [] }))

interface Pedido {
  origem: string
  instante: number
  chave: string
}

const doFormato = (s: Pick<ProjectState, 'formato'>, chave: string): string => `${s.formato}|${chave}`

/** As camadas de que o video precisa, uma por imagem e instante. */
function pedidos(s: Pick<ProjectState, 'plan' | 'images'>): Pedido[] {
  const lista = new Map<string, Pedido>()
  for (const c of s.plan?.scenes ?? []) {
    const cima = c.parallax ? s.images[c.imageIndex] : undefined
    const baixo = c.parallaxB && c.imageIndexB !== null ? s.images[c.imageIndexB] : undefined
    for (const [img, entrada] of [[cima, c.sourceStart], [baixo, c.sourceStartB]] as const) {
      if (!img) continue
      const p = origemDoParallax(img, entrada ?? 0)
      lista.set(p.chave, p)
    }
  }
  return [...lista.values()]
}

let fila: Promise<void> = Promise.resolve()
const pedidas = new Map<string, Promise<void>>()

function preparar(p: Pedido, deitado: boolean, formato: ProjectState['formato']): Promise<void> {
  const chave = `${formato}|${p.chave}`
  const antes = pedidas.get(chave)
  if (antes) return antes
  useCamadas.setState((s) => ({ fazendo: [...s.fazendo, chave] }))
  // Uma de cada vez: e a placa de video que recorta.
  const feito = fila.then(async () => {
    const r = await window.dangai.camadasDoParallax(p.origem, p.instante, deitado).catch((e: unknown) => ({ ok: false as const, error: String(e) }))
    const camadas = r.ok ? (r.value?.camadas ?? null) : null
    if (camadas) await Promise.all([aquecer(camadas.fundo), aquecer(camadas.pessoa)])
    useCamadas.setState((s) => ({ prontas: { ...s.prontas, [chave]: camadas }, fazendo: s.fazendo.filter((k) => k !== chave) }))
    // Sem o modelo ainda, ou com erro: da proxima vez tenta de novo.
    if (!camadas) setTimeout(() => pedidas.delete(chave), 2000)
  })
  fila = feito.catch(() => undefined)
  pedidas.set(chave, feito)
  return feito
}

/** Na memoria antes de aparecer: senao o bloco pisca vazio na primeira vez. */
const aquecidas = new Map<string, HTMLImageElement>()
function aquecer(url: string): Promise<void> {
  return new Promise((r) => {
    const el = aquecidas.get(url) ?? new Image()
    el.onload = el.onerror = () => r()
    el.src = url
    aquecidas.set(url, el)
    if (el.complete) r()
  })
}

/** As camadas prontas no jeito que o `toRenderProps` pede (pela chave da imagem). */
export function camadasDoVideo(s: Pick<ProjectState, 'plan' | 'images' | 'formato'>, prontas = useCamadas.getState().prontas): Record<string, Camadas | null> {
  const r: Record<string, Camadas | null> = {}
  for (const p of pedidos(s)) {
    const c = prontas[doFormato(s, p.chave)]
    if (c) r[p.chave] = c
  }
  return r
}

/** O render e a previa do Claude esperam: sem isto sairia o movimento comum so por pressa. */
export async function parallaxPronto(): Promise<void> {
  const s = useProject.getState()
  await Promise.all(pedidos(s).map((p) => preparar(p, s.formato === 'long', s.formato)))
}

/** O que esta acontecendo com o parallax de uma metade deste bloco. */
export function situacaoDoParallax(
  s: Pick<ProjectState, 'plan' | 'images' | 'formato' | 'rosto'>,
  i: number,
  metade: 'cima' | 'baixo',
  { prontas, fazendo } = useCamadas.getState(),
): 'desligado' | 'preparando' | 'pronto' | 'sem' | 'corte' {
  const c = s.plan?.scenes[i]
  const img = c && (metade === 'cima' ? s.images[c.imageIndex] : c.imageIndexB === null ? undefined : s.images[c.imageIndexB])
  const p = metade === 'cima' ? c?.parallax : c?.parallaxB
  if (!c || !img || !p) return 'desligado'
  const chave = doFormato(s, origemDoParallax(img, (metade === 'cima' ? c.sourceStart : c.sourceStartB) ?? 0).chave)
  if (fazendo.includes(chave)) return 'preparando'
  const pronta = prontas[chave]
  if (!pronta) return pronta === undefined ? 'preparando' : 'sem'
  // A mesma conta do toRenderProps: neste enquadramento, o lado cortado dele ficaria a mostra?
  const janela = janelaDaCena(medidasDo(s.formato), lugarDoBloco(c, s.images[c.imageIndex]?.path, s.rosto), s.rosto, c.imageIndexB === null ? 1 : 2, c.rotation ?? 0)
  return cabeParallax(pronta.imagem, { ...janela, focoX: img.focusX, focoY: img.focusY }, p) ? 'pronto' : 'corte'
}

/** Liga com o padrao, muda, ou desliga (null). */
export function mudarParallax(indices: readonly number[], metade: 'cima' | 'baixo', patch: Partial<Parallax> | null): void {
  const { plan, updateScene } = useProject.getState()
  const campo = metade === 'cima' ? 'parallax' : 'parallaxB'
  for (const i of indices) {
    const c = plan?.scenes[i]
    if (!c || (metade === 'baixo' && c.imageIndexB === null)) continue
    updateScene(i, { [campo]: patch === null ? null : { ...PARALLAX_PADRAO, ...c[campo], ...patch } })
  }
}

let espera: ReturnType<typeof setTimeout> | null = null
/** Olha o plano e prepara o que falta. Arrastando o ponto de entrada, so quando ele para. */
export function vigiarParallax(): () => void {
  const olhar = (s: ProjectState): void => {
    if (pedidos(s).length === 0) return
    if (espera) clearTimeout(espera)
    espera = setTimeout(() => void parallaxPronto(), 250)
  }
  olhar(useProject.getState())
  return useProject.subscribe((s, antes) => {
    if (s.plan !== antes.plan || s.images !== antes.images || s.formato !== antes.formato) olhar(s)
  })
}

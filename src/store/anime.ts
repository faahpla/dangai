import { create } from 'zustand'
import { kanjiDoCartaz } from '@shared/letras-do-cartaz'
import { ehCartaz, misturar, type EstadoDoRecorte, type ImagemDoAnime, type ModeloDeAnime } from '@shared/anime'
import { segundosDoClipe } from '@shared/contract'
import type { MotionDoClipe } from '@shared/motion'
import { corDaCenaEm, rostoEm } from './motion'
import { useProject } from './project'
import { semPassoDeDesfazer } from './quiet'

/**
 * (2.25) AS CENAS CONGELADAS do projeto aberto. O motion guarda o CAMINHO das
 * imagens; o endereco delas (que muda a cada sessao) mora aqui, e o preview e o
 * render trocam um pelo outro na hora de desenhar (store/textos.ts).
 */
export const useUrlsDoAnime = create<{ urls: Record<string, string> }>(() => ({ urls: {} }))

// Aquecidas: senao a cena pisca vazia na primeira vez que a agulha entra nela.
const aquecidas = new Map<string, HTMLImageElement>()

export function guardarUrls(urls: Record<string, string>): void {
  const atuais = useUrlsDoAnime.getState().urls
  if (Object.entries(urls).every(([c, u]) => atuais[c] === u)) return
  for (const u of Object.values(urls)) {
    if (aquecidas.has(u)) continue
    const el = new Image()
    el.src = u
    aquecidas.set(u, el)
  }
  useUrlsDoAnime.setState({ urls: { ...atuais, ...urls } })
}

const comUrl = (img: ImagemDoAnime | null, urls: Record<string, string>): ImagemDoAnime | null =>
  img && urls[img.placa] ? { ...img, placa: urls[img.placa]!, recorte: urls[img.recorte] ?? '', contorno: urls[img.contorno] ?? '' } : null

/** O motion com as imagens no endereco desta sessao. Imagem que sumiu sai: a cena se vira sem ela. */
export function motionComUrls(m: MotionDoClipe): MotionDoClipe {
  if (!m.imagemA && !m.imagemB) return m
  const { urls } = useUrlsDoAnime.getState()
  return { ...m, imagemA: comUrl(m.imagemA, urls), imagemB: comUrl(m.imagemB, urls) }
}

/** A letra com kanji mora junto das imagens: chega uma vez e o video se redesenha com ela. */
const LETRA_JAPONESA = '#letra-japonesa'
let pedida = false
export async function pedirLetraJaponesa(): Promise<void> {
  if (pedida) return
  pedida = true
  const r = await window.dangai.letraJaponesa()
  if (r.ok && r.value) useUrlsDoAnime.setState((s) => ({ urls: { ...s.urls, [LETRA_JAPONESA]: r.value! } }))
}
/** A letra que este motion carrega: so quando ha kanji nele. */
export function letraDoAnime(m: MotionDoClipe): { family: string; url: string } | null {
  const url = useUrlsDoAnime.getState().urls[LETRA_JAPONESA]
  return url && ehCartaz(m.modelo) && (kanjiDoCartaz(m) || /[\u3400-\u9fff\u3040-\u309f]/.test(m.jp)) ? { family: 'Dangai Japonesa', url } : null
}

// --------------------------------------------------------------- de que cena

interface Quadro {
  origem: string
  instante: number
  /** O bloco de onde saiu. */
  bloco: number
}

/** O que esta na tela neste instante do video: o arquivo e o ponto dele. Bloco so com o rosto dele nao conta. */
function quadroEm(t: number): Quadro | null {
  const s = useProject.getState()
  const i = s.plan?.scenes.findIndex((c) => t >= c.start && t < c.end) ?? -1
  const cena = s.plan?.scenes[i]
  const img = cena && s.images[cena.imageIndex]
  if (!cena || !img || rostoEm(t) === 'cheio') return null
  return {
    origem: img.invertido && img.caminhoInvertido ? img.caminhoInvertido : img.path,
    instante: (cena.sourceStart ?? 0) + segundosDoClipe(cena, t - cena.start),
    bloco: i,
  }
}

/** A cena da agulha; sem anime ali (so ele na tela), a mais perto. */
function quadroPerto(t: number): Quadro | null {
  const cenas = useProject.getState().plan?.scenes ?? []
  const meios = cenas.map((c) => (c.start + c.end) / 2).sort((a, b) => Math.abs(a - t) - Math.abs(b - t))
  for (const x of [t, ...meios]) {
    const q = quadroEm(x)
    if (q) return q
  }
  return null
}

/** Outra cena, para o duelo e a pagina de manga: a proxima com outro arquivo; no fim do video, a anterior. */
function outroQuadro(t: number): Quadro | null {
  const aqui = quadroPerto(t)
  if (!aqui) return null
  const cenas = useProject.getState().plan?.scenes ?? []
  const depois = cenas.slice(aqui.bloco + 1)
  const antes = cenas.slice(0, aqui.bloco).reverse()
  for (const c of [...depois, ...antes]) {
    const q = quadroEm((c.start + c.end) / 2)
    if (q && q.origem !== aqui.origem) return q
  }
  return null
}

export const querDuas = (m: ModeloDeAnime): boolean => m === 'duelo' || m === 'manga' || m === 'perfil'

async function pedir(q: Quadro | null, recortar: boolean): Promise<ImagemDoAnime | null> {
  if (!q) return null
  const r = await window.dangai.prepararCenaDeAnime(q.origem, q.instante, recortar)
  if (!r.ok) return null
  guardarUrls(r.value.urls)
  return r.value.imagem
}

// (2.31) As fotos do quadro da lista usam os mesmos arquivos (src/store/quadro.ts).
/** A cena deste ponto do video (ou de um arquivo e um instante), congelada. `so` = nao procurar a mais perto. */
export async function fotoDaCenaEm(t: number | { origem: string; instante: number }, so = false): Promise<ImagemDoAnime | null> {
  return pedir(typeof t !== 'number' ? { ...t, bloco: -1 } : so ? quadroEm(t) : quadroPerto(t), false)
}
export const imagemComUrl = (img: ImagemDoAnime | null): ImagemDoAnime | null => comUrl(img, useUrlsDoAnime.getState().urls)
/** O personagem sem o fundo. null = sem o modelo de recorte, ou nao achou ninguem. */
export async function recortarImagem(img: ImagemDoAnime): Promise<ImagemDoAnime | null> {
  if (!useRecorte.getState().pronto && !(await lerRecorte())) return null
  const r = await window.dangai.prepararCenaDeAnime(img.origem, img.instante, true)
  if (!r.ok || !r.value.imagem.recorte) return null
  guardarUrls(r.value.urls)
  return r.value.imagem
}
export async function abrirImagem(img: ImagemDoAnime): Promise<ImagemDoAnime> {
  const r = await window.dangai.abrirCenaDeAnime(img)
  if (!r.ok) return img
  guardarUrls(r.value.urls)
  return r.value.imagem
}

/** As duas cenas que um motion criado em `t` usa. */
export async function cenasDe(t: number, recortar: boolean): Promise<{ a: ImagemDoAnime | null; b: ImagemDoAnime | null }> {
  // As duas escolhidas ja: o projeto pode mudar enquanto a primeira fica pronta.
  const [qa, qb] = [quadroPerto(t), outroQuadro(t)]
  return { a: await pedir(qa, recortar), b: await pedir(qb, recortar) }
}

// -------------------------------------------------------- no clipe escolhido

type Lado = 'imagemA' | 'imagemB'

const imagemDo = (id: string, lado: Lado): ImagemDoAnime | null =>
  useProject.getState().sobreposicoes.find((o) => o.id === id)?.motion?.[lado] ?? null

/** Poe no clipe o recorte que chegou depois, sem virar passo de Ctrl+Z. */
function completar(id: string, lado: Lado, img: ImagemDoAnime): void {
  semPassoDeDesfazer(() =>
    useProject.setState((s) => ({
      sobreposicoes: s.sobreposicoes.map((o) => {
        const atual = o.motion?.[lado]
        // So a mesma cena: se ele ja trocou, o recorte velho nao entra por cima.
        if (o.id !== id || !o.motion || !atual || atual.placa !== img.placa || atual.recorte) return o
        return { ...o, motion: { ...o.motion, [lado]: img } }
      }),
      projectDirty: true,
    })),
  )
}

/** Tira o personagem do fundo nas cenas deste clipe que ainda nao tem recorte. */
export async function recortarNoClipe(id: string): Promise<void> {
  if (!useRecorte.getState().pronto) return
  for (const lado of ['imagemA', 'imagemB'] as const) {
    const img = imagemDo(id, lado)
    if (!img || img.recorte) continue
    const r = await window.dangai.prepararCenaDeAnime(img.origem, img.instante, true)
    if (!r.ok) continue
    guardarUrls(r.value.urls)
    if (r.value.imagem.recorte) completar(id, lado, r.value.imagem)
  }
}

function mudarNoClipe(id: string, patch: Partial<MotionDoClipe>): void {
  const o = useProject.getState().sobreposicoes.find((x) => x.id === id)
  if (o?.motion) useProject.getState().ajustarSobreposicao(id, { motion: { ...o.motion, ...patch } })
}

/** Troca a cena deste clipe pela que esta na agulha. Devolve false quando nao ha cena ali. */
export async function usarCenaDaAgulha(id: string, lado: Lado): Promise<boolean> {
  const img = await pedir(quadroEm(useProject.getState().playhead), false)
  if (!img) return false
  mudarNoClipe(id, { [lado]: img })
  void recortarNoClipe(id)
  return true
}

/** Anda alguns quadros no mesmo clipe, atras da melhor pose. */
export async function andarNaCena(id: string, lado: Lado, segundos: number): Promise<void> {
  const img = imagemDo(id, lado)
  if (!img) return
  const nova = await pedir({ origem: img.origem, instante: Math.max(0, img.instante + segundos), bloco: -1 }, false)
  if (!nova) return
  mudarNoClipe(id, { [lado]: nova })
  void recortarNoClipe(id)
}

/** As imagens de um motion ao abrir o projeto: publica, e refaz as que sumiram. */
export async function reabrirImagens(m: MotionDoClipe): Promise<MotionDoClipe> {
  if (ehCartaz(m.modelo)) await pedirLetraJaponesa()
  if (!m.imagemA && !m.imagemB) return m
  const um = async (img: ImagemDoAnime | null): Promise<ImagemDoAnime | null> => {
    if (!img) return null
    const r = await window.dangai.abrirCenaDeAnime(img)
    if (!r.ok) return img
    guardarUrls(r.value.urls)
    return r.value.imagem
  }
  return { ...m, imagemA: await um(m.imagemA), imagemB: await um(m.imagemB) }
}

// ------------------------------------------------------------------ as cores

export interface Paleta {
  nome: string
  cor: string
  cor2: string
  tinta: string
  papel: string
}
export const PALETAS: readonly Paleta[] = [
  { nome: 'Sangue', cor: '#e8112d', cor2: '#1b7cff', tinta: '#0e0c12', papel: '#f6eedd' },
  { nome: 'Ouro', cor: '#ffb400', cor2: '#d8261c', tinta: '#140d05', papel: '#fff4dc' },
  { nome: 'Raio', cor: '#1b7cff', cor2: '#ffb400', tinta: '#070b1c', papel: '#eef4ff' },
  { nome: 'Noite', cor: '#7b3ff2', cor2: '#ff5c9a', tinta: '#0d0719', papel: '#f1eaff' },
  { nome: 'Veneno', cor: '#7ddc1f', cor2: '#7b3ff2', tinta: '#0b1206', papel: '#f3f9e4' },
  { nome: 'Sakura', cor: '#ff5c9a', cor2: '#1b7cff', tinta: '#1c0713', papel: '#fff0f3' },
  { nome: 'Página', cor: '#cfc8b8', cor2: '#8f8a80', tinta: '#0e0c12', papel: '#f6eedd' },
]
export const coresDaPaleta = (p: Paleta): Partial<MotionDoClipe> => ({ corDeDestaque: p.cor, cor2: p.cor2, corDoFundo: p.tinta, cor: p.papel })

const canais = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
function distancia(a: string, b: string): number {
  const y = canais(b)
  return Math.hypot(...canais(a).map((v, i) => v - y[i]!))
}

/** As cores de uma cena nova: a mais viva dela, com a tinta puxada para o mesmo tom. Cena apagada: uma paleta. */
export async function coresDaCena(t: number, acaso = 0): Promise<Partial<MotionDoClipe>> {
  const viva = await corDaCenaEm(t)
  if (!viva) return coresDaPaleta(PALETAS[Math.floor(acaso * 3) % 3]!)
  const cor2 = distancia(viva, '#1b7cff') > 190 ? '#1b7cff' : '#e8112d'
  return { corDeDestaque: viva, cor2, corDoFundo: misturar('#0b090e', viva, 0.05), cor: '#f6eedd' }
}

// ------------------------------------------------------------------ o modelo

/** O recorte do personagem: se o modelo ja esta no PC, e quanto falta baixar. */
export const useRecorte = create<EstadoDoRecorte & { fracao: number; erro: string | null }>(() => ({
  pronto: false,
  baixando: false,
  mb: 176,
  fracao: 0,
  erro: null,
}))

export async function lerRecorte(): Promise<boolean> {
  const r = await window.dangai.estadoDoRecorte()
  if (r.ok) useRecorte.setState(r.value)
  return r.ok && r.value.pronto
}

export async function baixarRecorte(): Promise<void> {
  if (useRecorte.getState().baixando) return
  useRecorte.setState({ baixando: true, fracao: 0, erro: null })
  const parar = window.dangai.onProgressoDoRecorte((fracao) => useRecorte.setState({ fracao }))
  const r = await window.dangai.baixarRecorte()
  parar()
  useRecorte.setState({ baixando: false, pronto: r.ok, erro: r.ok ? null : r.error })
  if (!r.ok) return
  // As cenas que ja estavam no projeto ganham o recorte tambem.
  for (const o of useProject.getState().sobreposicoes) if (o.tipo === 'motion') await recortarNoClipe(o.id)
}

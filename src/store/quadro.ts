import { create } from 'zustand'
import type { SobreposicaoSalva } from '@shared/contract'
import { tocaDaSobreposicao } from '@shared/contract'
import { novoMotion } from '@shared/motion'
import { acharNaFala, clipeDoItem, quadroNoClipe, type ItemDoQuadro, type QuadroDaLista, type QuadroNaTela } from '@shared/quadro'
import type { SomPronto } from '@shared/texto'
import { abrirImagem, fotoDaCenaEm, imagemComUrl, recortarImagem } from './anime'
import { clipeSemArquivo } from './motion'
import { useProject } from './project'
import { semPassoDeDesfazer } from './quiet'
import { porSomNoTexto } from './texto-na-palavra'
import { fecharPassoAgora } from './undo'

/**
 * (2.31) O QUADRO DA LISTA no projeto: ele escreve os itens uma vez, o app acha
 * na narracao onde cada um e apresentado e poe o quadro em todos esses pontos.
 * A conta em shared/quadro.ts, o desenho em src/remotion/Quadro.tsx.
 */

/** A janela dos itens. */
export const useJanelaDoQuadro = create<{ aberta: boolean }>(() => ({ aberta: false }))
export const abrirQuadro = (): void => useJanelaDoQuadro.setState({ aberta: true })
export const fecharQuadro = (): void => useJanelaDoQuadro.setState({ aberta: false })

export const novoId = (): string => `item-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** O quadro de um clipe, com as fotos no endereco desta sessao: o que o video desenha. */
export function quadroDoClipe(quadro: QuadroDaLista | null, clipes: readonly SobreposicaoSalva[], id: string): QuadroNaTela | null {
  const q = quadro ? quadroNoClipe(quadro, clipes.map((c) => ({ id: c.id, at: c.at, dur: tocaDaSobreposicao(c), quadro: c.quadro })), id) : null
  return q && { ...q, itens: q.itens.map((i) => ({ ...i, imagem: imagemComUrl(i.imagem) })) }
}

/** Onde cada item esta no video: pelo clipe que ja existe, ou pela fala. */
export function lugaresDosItens(itens: readonly { id: string; nome: string }[]): Map<string, { at: number; de: 'clipe' | 'fala' }> {
  const s = useProject.getState()
  const mapa = new Map<string, { at: number; de: 'clipe' | 'fala' }>()
  const achados = acharNaFala(itens.map((i) => i.nome), s.transcript?.words ?? [])
  itens.forEach((i, n) => {
    const c = s.sobreposicoes.find((o) => o.quadro?.item === i.id)
    if (c) mapa.set(i.id, { at: c.at + c.quadro!.em, de: 'clipe' })
    else if (achados[n]) mapa.set(i.id, { at: achados[n].at, de: 'fala' })
  })
  return mapa
}

const nomeDoClipe = (nome: string | null): string => (nome === null ? 'Quadro: abertura' : `Quadro: ${nome}`)

const clipe = (item: ItemDoQuadro | null, onde: { at: number; em: number; dur: number }, faixa: number): ReturnType<typeof clipeSemArquivo> =>
  clipeSemArquivo('motion-quadro', { fileName: nomeDoClipe(item?.nome ?? null), tipo: 'motion', motion: novoMotion('quadro'), quadro: { item: item?.id ?? null, em: onde.em }, semLegenda: true, faixa, at: onde.at, usarSec: onde.dur })

export interface PedidoDoQuadro {
  quadro: QuadroDaLista
  /** Os que ele pos na mao: o item acende neste ponto do video. */
  naMao: ReadonlyMap<string, number>
  /** O quadro todo apagado, com o titulo, na frase antes do primeiro item. */
  abertura: boolean
  som: SomPronto | null
}

/** Guarda a lista e poe (ou tira) os clipes dela. Um passo de Ctrl+Z. */
export async function salvarQuadro({ quadro, naMao, abertura, som }: PedidoDoQuadro): Promise<number> {
  const s = useProject.getState()
  if (!s.audio) return 0
  fecharPassoAgora()
  const palavras = s.transcript?.words ?? []
  const cortes = (s.plan?.scenes ?? []).map((c) => c.start)
  const fim = s.audio.durationSec
  const achados = acharNaFala(quadro.itens.map((i) => i.nome), palavras)
  const ids = new Set(quadro.itens.map((i) => i.id))
  // Item que saiu da lista leva o clipe dele; item posto de novo na mao troca de lugar.
  const ficam = s.sobreposicoes
    .filter((o) => !o.quadro?.item || (ids.has(o.quadro.item) && !naMao.has(o.quadro.item)))
    .map((o) => (o.quadro?.item ? { ...o, fileName: nomeDoClipe(quadro.itens.find((i) => i.id === o.quadro!.item)!.nome) } : o))
  const novos: ReturnType<typeof clipe>[] = []
  const lugar = (at: number, dur: number): number => {
    // Por cima do que ja toca ali: o quadro cobre a tela.
    const cruzam = [...ficam, ...novos].filter((o) => o.at < at + dur - 1e-3 && o.at + tocaDaSobreposicao(o) > at + 1e-3)
    return cruzam.reduce((m, o) => Math.max(m, o.faixa + 1), 0)
  }
  quadro.itens.forEach((item, n) => {
    if (ficam.some((o) => o.quadro?.item === item.id)) return
    const mao = naMao.get(item.id)
    const a = mao !== undefined ? { at: mao, frase: mao } : achados[n]
    if (!a) return
    const onde = clipeDoItem(a, cortes, fim)
    novos.push(clipe(item, onde, lugar(onde.at, onde.dur)))
  })
  const primeiro = [...ficam, ...novos].filter((o) => o.quadro?.item).sort((a, b) => a.at - b.at)[0]
  const jaAbre = ficam.some((o) => o.quadro && o.quadro.item === null)
  if (abertura && !jaAbre && primeiro) {
    // A frase de antes: do comeco dela ate o primeiro item entrar (entre 1,6 e 4 s).
    const i = palavras.findLastIndex((p) => p.end <= primeiro.at + 0.05)
    let k = i
    while (k > 0 && !/[.!?…]["”')]*$/.test(palavras[k - 1]!.text)) k--
    const comeco = Math.min(primeiro.at - 1.6, Math.max(primeiro.at - 4, k >= 0 ? palavras[k]!.start : 0))
    if (comeco >= 0) novos.push(clipe(null, { at: comeco, em: 0, dur: primeiro.at - comeco }, primeiro.faixa))
  }
  if (!abertura && jaAbre) for (let j = ficam.length - 1; j >= 0; j--) if (ficam[j]!.quadro && ficam[j]!.quadro!.item === null) ficam.splice(j, 1)

  useProject.setState({ quadro: quadro.itens.length > 0 ? quadro : null, sobreposicoes: [...ficam, ...novos], projectDirty: true })
  if (som) for (const c of novos) if (c.quadro!.item) await porSomNoTexto(c.id, som, c.quadro!.em)
  fecharPassoAgora()
  void completarFotos()
  return novos.length
}

function mudarItem(id: string, patch: Partial<ItemDoQuadro>): void {
  useProject.setState((s) => (s.quadro ? { quadro: { ...s.quadro, itens: s.quadro.itens.map((i) => (i.id === id ? { ...i, ...patch } : i)) }, projectDirty: true } : {}))
}

let completando = false
/** A foto de cada item: a cena que entra quando o quadro dele acaba. As fotos primeiro, os recortes (lentos) depois. */
export async function completarFotos(): Promise<void> {
  if (completando) return
  completando = true
  try {
    for (const item of useProject.getState().quadro?.itens ?? []) {
      if (item.imagem) continue
      const s = useProject.getState()
      const c = s.sobreposicoes.find((o) => o.quadro?.item === item.id)
      if (!c) continue
      const foto = await fotoDaCenaEm(c.at + tocaDaSobreposicao(c) + 0.01)
      if (foto) semPassoDeDesfazer(() => mudarItem(item.id, { imagem: foto }))
    }
    for (const { id } of useProject.getState().quadro?.itens ?? []) {
      const imagem = useProject.getState().quadro?.itens.find((i) => i.id === id)?.imagem
      if (!imagem || imagem.recorte) continue
      const nova = await recortarImagem(imagem)
      // So se a foto ainda e a mesma: ele pode ter trocado enquanto recortava.
      const agora = useProject.getState().quadro?.itens.find((i) => i.id === id)?.imagem
      if (!nova || agora?.placa !== imagem.placa) continue
      // Separado do fundo o rosto sai melhor; o ponto que ele clicou enquanto isso continua.
      const clicou = agora.rosto.x !== imagem.rosto.x || agora.rosto.y !== imagem.rosto.y
      semPassoDeDesfazer(() => mudarItem(id, { imagem: { ...nova, rosto: clicou ? agora.rosto : nova.rosto } }))
    }
  } finally {
    completando = false
  }
}

/** Troca a foto do item pela cena da agulha, ou anda alguns quadros na que esta. */
export async function trocarFoto(id: string, passo: number | null = null): Promise<boolean> {
  const atual = useProject.getState().quadro?.itens.find((i) => i.id === id)?.imagem
  const foto = passo === null ? await fotoDaCenaEm(useProject.getState().playhead, true) : atual ? await fotoDaCenaEm({ origem: atual.origem, instante: Math.max(0, atual.instante + passo) }) : null
  if (!foto) return false
  mudarItem(id, { imagem: foto })
  void completarFotos()
  return true
}
export const mudarRosto = (id: string, rosto: { x: number; y: number }): void => {
  const imagem = useProject.getState().quadro?.itens.find((i) => i.id === id)?.imagem
  if (imagem) mudarItem(id, { imagem: { ...imagem, rosto } })
}

/** Ao abrir o projeto: publica as fotos, e refaz as que sumiram do cache. */
export async function reabrirQuadro(): Promise<void> {
  for (const item of useProject.getState().quadro?.itens ?? []) {
    if (!item.imagem) continue
    const imagem = await abrirImagem(item.imagem)
    if (JSON.stringify(imagem) !== JSON.stringify(item.imagem)) semPassoDeDesfazer(() => mudarItem(item.id, { imagem }))
  }
}

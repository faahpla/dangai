import { create } from 'zustand'
import { ehDeAnime } from '@shared/anime'
import { novoMotion } from '@shared/motion'
import { acharItens, INFO_DO_USO, tempoDaPagina, type ItemDaPagina, type Pagina, type UsoDaPagina } from '@shared/pagina'
import { alertaEmSegundos } from '@shared/spoiler'
import type { SomPronto } from '@shared/texto'
import { abrirImagem, fotoDaCenaEm, imagemComUrl, recortarImagem } from './anime'
import { clipeSemArquivo } from './motion'
import { useProject } from './project'
import { semPassoDeDesfazer } from './quiet'
import { porSomNoTexto } from './texto-na-palavra'
import { fecharPassoAgora } from './undo'
import { tocaDaSobreposicao } from '@shared/contract'

/**
 * (2.31) A PAGINA DE EXPLICACAO no projeto: ele escreve o nome e os itens, o app
 * acha na fala a hora de cada um e pega as fotos das cenas que ja estao ali. A
 * conta em shared/pagina.ts, o desenho em src/remotion/Pagina.tsx.
 */

/** A janela, e para que uso ela abriu. */
export const useJanelaDaPagina = create<{ uso: UsoDaPagina | null }>(() => ({ uso: null }))
export const abrirPagina = (uso: UsoDaPagina): void => useJanelaDaPagina.setState({ uso })
export const fecharPagina = (): void => useJanelaDaPagina.setState({ uso: null })

const CHAVE = 'dangai.pagina.cor'
/** A ultima cor escolhida vale para a proxima pagina: o canal fala uma lingua so. */
export const corDaPagina = (): string => {
  try {
    const c = localStorage.getItem(CHAVE)
    return c && /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#ffc400'
  } catch {
    return '#ffc400'
  }
}
export const lembrarCorDaPagina = (cor: string): void => {
  try {
    localStorage.setItem(CHAVE, cor)
  } catch {
    /* vale so nesta */
  }
}

export const paginaComUrls = (p: Pagina): Pagina => ({ ...p, imagem: imagemComUrl(p.imagem), itens: p.itens.map((i) => ({ ...i, imagem: imagemComUrl(i.imagem) })) })
export const nomeDaPagina = (p: Pick<Pagina, 'uso' | 'nome'>): string => `${p.uso === 'conta' ? 'Conta' : p.uso === 'ligacao' ? 'Ligação' : 'Poderes'}${p.nome.trim() ? `: ${p.nome.trim()}` : ''}`

/** Quando cada item e dito, da agulha em diante. */
export const horasDosItens = (uso: UsoDaPagina, nomes: readonly string[]): (number | null)[] => {
  const s = useProject.getState()
  return acharItens(uso, nomes, s.transcript?.words ?? [], s.playhead)
}

export interface PedidoDaPagina {
  uso: UsoDaPagina
  nome: string
  itens: readonly { nome: string; elo?: string }[]
  som: SomPronto | null
  cor?: string
}

/** Poe a pagina no video, com tudo na hora da fala. Um passo de Ctrl+Z. Devolve o id do clipe. */
export async function porPagina({ uso, nome, itens, som, cor }: PedidoDaPagina): Promise<string | null> {
  const s = useProject.getState()
  const cheios = itens.filter((i) => i.nome.trim() !== '').slice(0, INFO_DO_USO[uso].max)
  if (!s.audio || cheios.length < INFO_DO_USO[uso].min) return null
  fecharPassoAgora()
  const tempo = tempoDaPagina({
    uso,
    achados: horasDosItens(uso, cheios.map((i) => i.nome)),
    agulha: s.playhead,
    palavras: s.transcript?.words ?? [],
    cortes: (s.plan?.scenes ?? []).map((c) => c.start),
    fimDoVideo: s.audio.durationSec,
    cheias: s.sobreposicoes.filter((o) => o.quadro || o.pagina || (o.texto?.tela ?? 0) > 0.5 || o.motion?.modelo === 'spoiler' || (o.motion && ehDeAnime(o.motion.modelo))).map((o) => ({ de: o.at, ate: o.at + (o.motion?.modelo === 'spoiler' ? alertaEmSegundos(tocaDaSobreposicao(o)) : tocaDaSobreposicao(o)) })),
  })
  const pagina: Pagina = {
    uso,
    nome: nome.trim(),
    imagem: null,
    cor: cor ?? corDaPagina(),
    itens: cheios.map((i, n) => ({ id: `p${n}-${Math.random().toString(36).slice(2, 8)}`, nome: i.nome.trim(), elo: i.elo?.trim() ?? '', imagem: null, em: tempo.ems[n]! })),
  }
  const cruzam = s.sobreposicoes.filter((o) => o.at < tempo.at + tempo.dur - 1e-3 && o.at + tocaDaSobreposicao(o) > tempo.at + 1e-3)
  const nova = clipeSemArquivo('pagina', { fileName: nomeDaPagina(pagina), tipo: 'motion', faixa: cruzam.reduce((m, o) => Math.max(m, o.faixa + 1), 0), at: tempo.at, usarSec: tempo.dur, motion: novoMotion('pagina'), pagina, semLegenda: true })
  useProject.setState((x) => ({ sobreposicoes: [...x.sobreposicoes, nova], clipeSelecionado: { tipo: 'video', id: nova.id }, outrosClipes: [], captionsOpen: false, binsOpen: false, projectDirty: true }))
  if (som) await porSomNoTexto(nova.id, som)
  fecharPassoAgora()
  void completarPagina(nova.id)
  return nova.id
}

const paginaDe = (id: string): Pagina | undefined => useProject.getState().sobreposicoes.find((o) => o.id === id)?.pagina

export function mudarPagina(id: string, patch: Partial<Omit<Pagina, 'uso'>>): void {
  const p = paginaDe(id)
  if (!p) return
  const nova = { ...p, ...patch }
  useProject.getState().ajustarSobreposicao(id, { pagina: nova, ...(patch.nome !== undefined ? { fileName: nomeDaPagina(nova) } : {}) })
}
/** `item` null = o personagem principal. */
export function mudarItemDaPagina(id: string, item: string | null, patch: Partial<ItemDaPagina>): void {
  const p = paginaDe(id)
  if (!p) return
  if (item === null) mudarPagina(id, 'imagem' in patch ? { imagem: patch.imagem ?? null } : {})
  else mudarPagina(id, { itens: p.itens.map((i) => (i.id === item ? { ...i, ...patch } : i)) })
}
const imagemDe = (id: string, item: string | null): Pagina['imagem'] | undefined => {
  const p = paginaDe(id)
  return item === null ? p?.imagem : p?.itens.find((i) => i.id === item)?.imagem
}

const completando = new Set<string>()
/** As fotos: a cena que passa ali na hora em que ele fala. O recorte do personagem (lento) vem por ultimo. */
export async function completarPagina(id: string): Promise<void> {
  if (completando.has(id)) return
  completando.add(id)
  try {
    const p = paginaDe(id)
    if (!p || p.uso === 'conta') return
    const s = useProject.getState()
    const at = s.sobreposicoes.find((o) => o.id === id)!.at
    const vistas = new Set<string>()
    /** A cena da fala; se outra foto ja saiu desse clipe, a que vem logo depois. */
    const foto = async (t: number): Promise<Pagina['imagem']> => {
      const cenas = s.plan?.scenes ?? []
      const depois = cenas.filter((c) => c.start > t && c.start < t + 4).map((c) => (c.start + c.end) / 2)
      let primeira: Pagina['imagem'] = null
      for (const x of [t, ...depois.slice(0, 2)]) {
        const f = await fotoDaCenaEm(x)
        primeira ??= f
        if (f && !vistas.has(f.origem.toLowerCase())) {
          vistas.add(f.origem.toLowerCase())
          return f
        }
      }
      return primeira
    }
    if (!p.imagem) {
      const f = await foto(at + 0.05)
      if (f) semPassoDeDesfazer(() => mudarItemDaPagina(id, null, { imagem: f }))
    }
    for (const i of p.itens) {
      if (i.imagem) continue
      const f = await foto(at + i.em + 0.12)
      if (f) semPassoDeDesfazer(() => mudarItemDaPagina(id, i.id, { imagem: f }))
    }
    if (p.uso !== 'poderes') return
    const imagem = imagemDe(id, null)
    if (!imagem || imagem.recorte) return
    const nova = await recortarImagem(imagem)
    // So se a foto ainda e a mesma: ele pode ter trocado enquanto recortava.
    const agora = imagemDe(id, null)
    if (!nova || !agora || agora.placa !== imagem.placa) return
    const clicou = agora.rosto.x !== imagem.rosto.x || agora.rosto.y !== imagem.rosto.y
    semPassoDeDesfazer(() => mudarItemDaPagina(id, null, { imagem: { ...nova, rosto: clicou ? agora.rosto : nova.rosto } }))
  } finally {
    completando.delete(id)
  }
}

/** Troca a foto pela cena da agulha, ou anda alguns quadros na que esta. */
export async function trocarFotoDaPagina(id: string, item: string | null, passo: number | null = null): Promise<boolean> {
  const atual = imagemDe(id, item)
  const foto = passo === null ? await fotoDaCenaEm(useProject.getState().playhead, true) : atual ? await fotoDaCenaEm({ origem: atual.origem, instante: Math.max(0, atual.instante + passo) }) : null
  if (!foto) return false
  mudarItemDaPagina(id, item, { imagem: foto })
  void completarPagina(id)
  return true
}

/** Ao abrir o projeto: publica as fotos, e refaz as que sumiram do cache. */
export async function reabrirPaginas(): Promise<void> {
  for (const o of useProject.getState().sobreposicoes) {
    if (!o.pagina) continue
    for (const item of [null, ...o.pagina.itens.map((i) => i.id)]) {
      const antes = imagemDe(o.id, item)
      if (!antes) continue
      const imagem = await abrirImagem(antes)
      if (JSON.stringify(imagem) !== JSON.stringify(antes)) semPassoDeDesfazer(() => mudarItemDaPagina(o.id, item, { imagem }))
    }
  }
}

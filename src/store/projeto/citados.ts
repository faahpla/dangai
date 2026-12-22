import { readScript } from '@shared/script-reader'
import type { ScriptBlock } from '@shared/channels'
import { videoDoRoteiro, type ContextoDeSugestao } from '@shared/suggest'
import type { ProjectState } from '../project'

/**
 * QUEM CADA FRASE CITA (2.30), para o enquadramento: com dois personagens na
 * cena, a janela para em quem a frase fala. E a mesma leitura das sugestoes da
 * Biblioteca. Sem a Biblioteca aberta nesta sessao, ninguem e citado e o
 * enquadramento fica com quem aparece mais.
 */
export function quemAFraseCita(estado: ProjectState, blocos: readonly ScriptBlock[] | null = estado.scriptBlocks): (trecho: number) => string[] {
  const { library } = estado
  if (!library || !blocos || library.characters.length === 0) return () => []
  const ctx: ContextoDeSugestao = {
    blocks: blocos,
    clips: library.clips,
    characters: library.characters,
    nicknames: Object.values(estado.nicknames).flat(),
    descriptions: {},
  }
  const linhas = readScript(blocos.map((b) => b.text), videoDoRoteiro(ctx).index)
  return (trecho) => [...new Set(linhas[trecho]?.matches.map((m) => m.character) ?? [])]
}

/** O trecho do roteiro que esta sendo dito neste instante. -1 = nenhum. */
export function trechoNoInstante(blocos: readonly ScriptBlock[] | null, t: number): number {
  return blocos?.findIndex((b) => t >= b.start && t < b.end) ?? -1
}

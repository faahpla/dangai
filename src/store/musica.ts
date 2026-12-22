import { tocaDaSobreposicao } from '@shared/contract'
import { musicasEm, pararMusica, silencioDaFala, vaosEm, voltarMusica } from '@shared/parar-musica'
import { avisar } from './aviso'
import { useProject, type ProjectState } from './project'
import { fecharPassoAgora } from './undo'

/** (2.31) O botao Musica: para na agulha ate a frase acabar; dentro do silencio, volta. A conta e de shared/parar-musica.ts. */

/** O que o botao faz agora. Um texto, e nao um objeto: serve de seletor do zustand. */
export function daMusica(s: Pick<ProjectState, 'trilhas' | 'playhead'>): 'parar' | 'voltar' | 'nada' {
  if (s.trilhas.length === 0) return 'nada'
  if (vaosEm(s.trilhas, s.playhead).length > 0) return 'voltar'
  return musicasEm(s.trilhas, s.playhead).length > 0 ? 'parar' : 'nada'
}

export function trocarTrilhas(trilhas: ProjectState['trilhas'] | readonly ProjectState['trilhas'][number][]): boolean {
  const s = useProject.getState()
  if (trilhas === s.trilhas) return false
  fecharPassoAgora()
  const some = s.clipeSelecionado?.tipo === 'audio' && !trilhas.some((t) => t.id === s.clipeSelecionado?.id)
  useProject.setState({ trilhas: [...trilhas], projectDirty: true, ...(some ? { clipeSelecionado: null, outrosClipes: [] } : {}) })
  fecharPassoAgora()
  return true
}

export function alternarMusica(): void {
  const s = useProject.getState()
  if (!s.audio) return
  const estado = daMusica(s)
  if (estado === 'voltar') {
    trocarTrilhas(voltarMusica(s.trilhas, s.playhead))
    return
  }
  if (estado === 'nada') {
    avisar('Não tem música tocando na agulha.')
    return
  }
  const { de, ate } = silencioDaFala(s.transcript?.words ?? [], s.playhead, s.audio.durationSec)
  trocarTrilhas(pararMusica(s.trilhas, de, ate))
}

/** O silencio do tamanho deste texto (ou a musica de volta). */
export function alternarMusicaNoTexto(id: string): void {
  const s = useProject.getState()
  const o = s.sobreposicoes.find((x) => x.id === id)
  if (!o) return
  const fim = o.at + tocaDaSobreposicao(o)
  const meio = (o.at + fim) / 2
  if (vaosEm(s.trilhas, meio).length > 0) trocarTrilhas(voltarMusica(s.trilhas, meio))
  else if (!trocarTrilhas(pararMusica(s.trilhas, o.at, fim))) avisar('Não tem música tocando neste texto.')
}
/** A musica esta parada no meio deste texto? */
export const musicaParadaNoTexto = (s: Pick<ProjectState, 'trilhas' | 'sobreposicoes'>, id: string): boolean => {
  const o = s.sobreposicoes.find((x) => x.id === id)
  return o !== undefined && vaosEm(s.trilhas, o.at + tocaDaSobreposicao(o) / 2).length > 0
}

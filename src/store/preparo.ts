import { create } from 'zustand'
import type { PreparoDeClipe } from '@shared/channels'
import { semPassoDeDesfazer } from './quiet'
import { useProject } from './project'

/**
 * OS CLIPES LONGOS SENDO PREPARADOS POR TRAS (17/12). O clipe ja esta no editor,
 * tocando o arquivo original; aqui fica so quanto falta da copia dele (a que o
 * render usa), e a troca dos enderecos quando ela termina.
 */
export const usePreparo = create<{ andando: Record<string, { nome: string; fracao: number }> }>(() => ({ andando: {} }))

/** A chave do video do rosto sendo cortado (ver rosto-por-tras). */
export const ROSTO_POR_TRAS = 'rosto'
/** Ha rosto neste projeto: pronto, ou ainda sendo cortado. */
export function useComRosto(): boolean {
  const pronto = useProject((s) => s.rosto !== null)
  const vindo = usePreparo((s) => ROSTO_POR_TRAS in s.andando)
  return pronto || vindo
}

export function aplicarPreparo(p: PreparoDeClipe): void {
  usePreparo.setState(({ andando }) => {
    const { [p.provisoria]: _fora, ...resto } = andando
    return { andando: p.pronto || p.erro ? resto : { ...resto, [p.provisoria]: { nome: p.nome, fracao: p.fracao } } }
  })
  if (p.erro) useProject.setState({ error: `Não deu para preparar "${p.nome}": ${p.erro}` })
  const pronto = p.pronto
  const inteiro = `${p.provisoria}&inteiro`
  if (!pronto || !useProject.getState().images.some((i) => i.url === p.provisoria || i.urlSource === inteiro)) return
  // Nao e uma edicao dele: sem passo de Ctrl+Z. (Um desfazer traz o endereco provisorio de volta, e ele continua valendo.)
  semPassoDeDesfazer(() =>
    useProject.setState((s) => ({
      images: s.images.map((i) =>
        i.url === p.provisoria || i.urlSource === inteiro
          ? { ...i, url: i.url === p.provisoria ? pronto.url : i.url, ...(i.urlSource === inteiro ? { urlSource: pronto.urlSource } : {}) }
          : i,
      ),
    })),
  )
}

import { create } from 'zustand'
import { useProject } from './project'

/**
 * (2.22) AS ABAS DO PAINEL DO MEIO: Video (o video inteiro), a selecao (o
 * bloco ou o clipe escolhido), Legendas e Bins. Legendas e Bins ja eram
 * estados do projeto (captionsOpen, binsOpen); a aba Video e a unica nova --
 * ela deixa ver o video inteiro sem soltar o bloco escolhido.
 */
export const usePainel = create<{ doVideo: boolean; fila: boolean; alternarFila: () => void }>((set, get) => ({
  doVideo: false,
  /*
   * A FILA DE CENAS (as miniaturas em ordem, de arrastar para reordenar): ela
   * repetia a faixa Cenas da linha do tempo e, no Long Form, mostrava 10 de
   * 594. Fica escondida ate ele pedir; a escolha e lembrada.
   */
  fila: lerFila(),
  alternarFila: () => {
    const fila = !get().fila
    set({ fila })
    try {
      localStorage.setItem('dangai.filaDeCenas', fila ? '1' : '0')
    } catch {
      /* vale so nesta sessao */
    }
  },
}))

function lerFila(): boolean {
  try {
    return localStorage.getItem('dangai.filaDeCenas') === '1'
  } catch {
    return false
  }
}

/** A aba Video: fecha Legendas e Bins, e o bloco escolhido continua escolhido. */
export function verVideo(): void {
  const s = useProject.getState()
  if (s.captionsOpen) s.openCaptions(false)
  if (s.binsOpen) s.openBins(false)
  usePainel.setState({ doVideo: true })
}

/** A aba da selecao (Bloco N / Clipe). */
export function verSelecao(): void {
  const s = useProject.getState()
  if (s.captionsOpen) s.openCaptions(false)
  if (s.binsOpen) s.openBins(false)
  usePainel.setState({ doVideo: false })
}

/*
 * Escolher um bloco ou um clipe de video, ou abrir Legendas/Bins, sai da aba
 * Video: o clique dele diz o que ele quer ver.
 */
useProject.subscribe((s, p) => {
  if (!usePainel.getState().doVideo) return
  const escolheuBloco = s.selectedScene !== p.selectedScene && s.selectedScene !== null
  const escolheuClipe = s.clipeSelecionado !== p.clipeSelecionado && s.clipeSelecionado?.tipo === 'video'
  const abriu = (s.captionsOpen && !p.captionsOpen) || (s.binsOpen && !p.binsOpen)
  if (escolheuBloco || escolheuClipe || abriu) usePainel.setState({ doVideo: false })
})

import { create } from 'zustand'
import { ehClean } from '@shared/clean'
import { useProject, type ProjectState } from './project'

/**
 * (17/12) AS SECOES DO QUE ESTA ESCOLHIDO: "ta tudo empilhado e ruim de mexer,
 * nao quero ficar scrollando pra achar alguma coisa". Um assunto por vez, cada
 * um cabendo na tela sem rolar, e os nomes a um clique na linha das abas.
 *
 * A secao e lembrada por TIPO de coisa escolhida: quem esta enquadrando um
 * bloco atras do outro continua no Quadro, e o texto novo abre no texto.
 */
export type Secao = 'quadro' | 'estilo' | 'movimento' | 'efeitos'
export type TipoDaSelecao = 'bloco' | 'clipe' | 'texto' | 'motion' | 'clean' | 'quadro' | 'pagina' | 'ajuste'

export const SECOES: Readonly<Record<TipoDaSelecao, readonly { id: Secao; nome: string; dica: string }[]>> = {
  bloco: [
    { id: 'quadro', nome: 'Quadro', dica: 'Quem aparece, o enquadramento e o zoom' },
    { id: 'movimento', nome: 'Movimento', dica: 'Câmera livre, efeito, ritmo e velocidade' },
    { id: 'efeitos', nome: 'Efeitos', dica: 'Apontar (círculo, marca-texto...) e censurar' },
  ],
  clipe: [
    { id: 'quadro', nome: 'Quadro', dica: 'Posição, tamanho, opacidade e cartão' },
    { id: 'movimento', nome: 'Movimento', dica: 'Efeito, transição e velocidade' },
    { id: 'efeitos', nome: 'Efeitos', dica: 'Apontar (círculo, marca-texto...) e censurar' },
  ],
  texto: [
    { id: 'quadro', nome: 'Texto', dica: 'O que está escrito, a letra, o jeito e o som' },
    { id: 'estilo', nome: 'Aparência', dica: 'Contorno, sombra, brilho, fundo e como ele aparece' },
    { id: 'movimento', nome: 'Posição', dica: 'Posição, movimento e transição' },
    { id: 'efeitos', nome: 'Efeitos', dica: 'Apontar e censurar' },
  ],
  motion: [
    { id: 'quadro', nome: 'Motion', dica: 'O modelo, o que está escrito e as cores' },
    { id: 'movimento', nome: 'Posição', dica: 'Posição, movimento e transição' },
    { id: 'efeitos', nome: 'Efeitos', dica: 'Apontar e censurar' },
  ],
  clean: [{ id: 'quadro', nome: 'Motion', dica: 'O modelo, o que está escrito e a aparência' }],
  quadro: [{ id: 'quadro', nome: 'Lista', dica: 'O item que acende, a foto dele e o som' }],
  pagina: [{ id: 'quadro', nome: 'Página', dica: 'O que está escrito, quando cada um entra, as fotos e o som' }],
  ajuste: [
    { id: 'quadro', nome: 'Cor', dica: 'Luz, cor, curvas e presets' },
    { id: 'movimento', nome: 'Acabamento', dica: 'Acabamento de cinema e transform' },
    { id: 'efeitos', nome: 'Efeitos', dica: 'Censurar o que está embaixo' },
  ],
}

/** O que esta escolhido, ou null. Um texto, e nao um objeto: serve de seletor do zustand. */
export function tipoDaSelecao(s: ProjectState): TipoDaSelecao | null {
  if (s.clipeSelecionado?.tipo === 'video') {
    const o = s.sobreposicoes.find((x) => x.id === s.clipeSelecionado?.id)
    if (o) {
      if (o.motion?.modelo === 'quadro') return 'quadro'
      if (o.pagina) return 'pagina'
      if (o.tipo === 'motion') return o.motion && (ehClean(o.motion.modelo) || o.motion.modelo === 'spoiler') ? 'clean' : 'motion'
      return o.tipo === 'texto' || o.tipo === 'ajuste' ? o.tipo : 'clipe'
    }
  }
  return s.selectedScene !== null && s.plan !== null ? 'bloco' : null
}

/**
 * (2.22) AS ABAS DO PAINEL DO MEIO: Video (o video inteiro), a selecao (o
 * bloco ou o clipe escolhido), Legendas e Bins. Legendas e Bins ja eram
 * estados do projeto (captionsOpen, binsOpen); a aba Video e a unica nova --
 * ela deixa ver o video inteiro sem soltar o bloco escolhido.
 */
export const usePainel = create<{
  /** Um assunto que nao e estado do projeto (Legendas e Sons sao: captionsOpen e binsOpen). */
  aba: 'video' | 'estilo' | 'transicao' | null
  secoes: Readonly<Record<TipoDaSelecao, Secao>>
  /** null = ele nunca escolheu: abre sozinha quando cabe (VisaoGeral). */
  fila: boolean | null
  mostrarFila: (fila: boolean) => void
}>((set) => ({
  aba: null,
  secoes: { bloco: 'quadro', clipe: 'quadro', texto: 'quadro', motion: 'quadro', clean: 'quadro', quadro: 'quadro', pagina: 'quadro', ajuste: 'quadro' },
  /*
   * A FILA DE CENAS (as miniaturas em ordem, de arrastar para reordenar): ela
   * repetia a faixa Cenas da linha do tempo e, no Long Form, mostrava 10 de
   * 594. Fica no pe da aba Video, quando sobra altura; a escolha dele e lembrada.
   */
  fila: lerFila(),
  mostrarFila: (fila) => {
    set({ fila })
    try {
      localStorage.setItem('dangai.filaDeCenas', fila ? '1' : '0')
    } catch {
      /* vale so nesta sessao */
    }
  },
}))

function lerFila(): boolean | null {
  try {
    const v = localStorage.getItem('dangai.filaDeCenas')
    return v === null ? null : v === '1'
  } catch {
    return null
  }
}

/** Video, Estilo ou Transicao: fecha Legendas e Sons, e o bloco escolhido continua escolhido. */
export function verAba(aba: 'video' | 'estilo' | 'transicao'): void {
  fecharOsOutros()
  usePainel.setState({ aba })
}

/** O que esta escolhido (o bloco ou o clipe). Sem nada escolhido, o bloco debaixo da agulha. */
export function verSelecao(): void {
  const s = useProject.getState()
  fecharOsOutros()
  usePainel.setState({ aba: null })
  if (tipoDaSelecao(s) === null && s.plan) {
    const i = s.plan.scenes.findIndex((c) => s.playhead >= c.start && s.playhead < c.end)
    s.selectScene(i < 0 ? 0 : i)
  }
}

function fecharOsOutros(): void {
  const s = useProject.getState()
  if (s.captionsOpen) s.openCaptions(false)
  if (s.binsOpen) s.openBins(false)
}

/** Uma secao do que esta escolhido (Quadro, Movimento, Efeitos...). */
export function verSecao(secao: Secao): void {
  const s = useProject.getState()
  const tipo = tipoDaSelecao(s)
  if (tipo) usePainel.setState((p) => ({ secoes: { ...p.secoes, [tipo]: secao } }))
  fecharOsOutros()
  usePainel.setState({ aba: null })
}

/*
 * Escolher um bloco ou um clipe de video, ou abrir Legendas/Sons, sai da aba
 * Video: o clique dele diz o que ele quer ver. No Estilo e na Transicao ele FICA
 * onde esta ao trocar de bloco -- e assim que se poe a mesma transicao em varios
 * cortes --, e so o clipe das faixas ou outro assunto o tira de la.
 */
useProject.subscribe((s, p) => {
  // Clipe que acabou de nascer (texto, motion, imagem): abre no que ele e, e nao na secao do anterior.
  if (s.sobreposicoes.length > p.sobreposicoes.length && s.clipeSelecionado !== p.clipeSelecionado) {
    const tipo = tipoDaSelecao(s)
    if (tipo && tipo !== 'bloco' && usePainel.getState().secoes[tipo] !== 'quadro') {
      usePainel.setState((x) => ({ secoes: { ...x.secoes, [tipo]: 'quadro' } }))
    }
  }
  const aba = usePainel.getState().aba
  if (aba === null) return
  const escolheuBloco = s.selectedScene !== p.selectedScene && s.selectedScene !== null
  const escolheuClipe = s.clipeSelecionado !== p.clipeSelecionado && s.clipeSelecionado?.tipo === 'video'
  const abriu = (s.captionsOpen && !p.captionsOpen) || (s.binsOpen && !p.binsOpen)
  if ((escolheuBloco && aba === 'video') || escolheuClipe || abriu) usePainel.setState({ aba: null })
})

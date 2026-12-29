import { GaleriaDeMotion } from '@/components/GaleriaDeMotion'
import { abrirGaleria } from '@/store/motion'
import { useEffect, useRef } from 'react'
import { useVelocidadeDaPrevia } from './store/velocidade'
import { useProject } from '@/store/project'
import { aplicarPreparo } from '@/store/preparo'
import { vigiarParallax } from '@/store/parallax'
import { vigiarDesenhos } from '@/store/desenhos'
import { startAutosave } from '@/store/autosave'
import { startSomPreso } from '@/store/texto-na-palavra'
import { alternarMusica } from '@/store/musica'
import { desfazer, refazer, startUndo } from '@/store/undo'
import { aplicarEstiloGuardado, startEstiloLegenda } from '@/store/estilo-legenda'
import { carregarBins } from '@/store/bins'
import { carregarMarcas } from '@/store/marca-dagua'
import { Bins } from '@/components/Bins'
import { Divisor } from '@/components/Divisor'
import { andar } from '@/store/transporte'
import { LAYOUT_PADRAO, useConsoleFx, useFerramenta, useIma, useLayout, useAreaDoApp, useVisorCheio } from '@/store/layout'
import { ConsoleFx } from '@/components/ConsoleFx'
import { useRecentes } from '@/store/recentes'
import { acaoDoCombo, comboDoEvento, ehTeclaSolta, useAtalhos } from '@/store/atalhos'
import { useFileDrop } from '@/hooks/useFileDrop'
import { Dropzone } from '@/components/Dropzone'
import { Timeline } from '@/components/Timeline'
import { VisaoGeral } from '@/components/VisaoGeral'
import { PartesDaSelecao, TrilhoDoPainel } from '@/components/TrilhoDoPainel'
import { EstiloDaLegenda } from '@/components/EstiloDaLegenda'
import { PainelDeTransicao } from '@/components/PainelDeTransicao'
import { usePainel } from '@/store/painel'
import { SceneCard } from '@/components/SceneCard'
import { SceneEdit } from '@/components/SceneEdit'
import { SobreposicaoEdit } from '@/components/SobreposicaoEdit'
import { Preview } from '@/components/Preview'
import { RenderBar } from '@/components/RenderBar'
import { StatusBar } from '@/components/StatusBar'
import { Settings } from '@/components/Settings'
import { Script } from '@/components/Script'
import { CaptionEditor } from '@/components/CaptionEditor'
import { CommandPalette } from '@/components/CommandPalette'
import { Library } from '@/components/Library'
import { JuntarProjetos } from '@/components/JuntarProjetos'
import { CortarEpisodios } from '@/components/CortarEpisodios'
import { useCortar } from '@/store/cortar-episodios'
import { useAcervo } from '@/store/acervo'
import { Acervo } from '@/components/acervo/Acervo'
import { useJuntar } from '@/store/juntar-projetos'
import { EtapaDoAudio } from '@/components/EtapaDoAudio'
import { EtapaDoRoteiro } from '@/components/EtapaDoRoteiro'
import { ResumoDeManga } from '@/components/ResumoDeManga'
import { useResumoDeManga } from '@/store/resumo-de-manga'
import { Queue } from '@/components/Queue'
import { medidasDo } from '@shared/contract'
import { semExtensaoDeProjeto } from '@shared/project-file'
import { startModulos, TelasDosModulos } from '@/modulos'
import { Pergunta } from '@/components/Pergunta'
import { Novidades, verNovidadesAoAbrir } from '@/components/Novidades'
import { useTelaCheia } from '@/modulos/nucleo'
import { ouvir } from '@/modulos/ganchos'

/**
 * Deslizante, caixinha e botao nao tem texto para desfazer: depois de arrastar
 * o volume da musica (o foco fica no range), o Ctrl+Z e do projeto. As teclas
 * soltas (setas) continuam do deslizante.
 */
function semTexto(alvo: EventTarget | null): boolean {
  return alvo instanceof HTMLInputElement && ['range', 'checkbox', 'radio', 'button', 'color'].includes(alvo.type)
}

/** O foco esta num lugar onde o proprio campo trata o teclado. */
function editando(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false
  return (
    alvo instanceof HTMLInputElement ||
    alvo instanceof HTMLTextAreaElement ||
    alvo.isContentEditable
  )
}

export function App() {
  const isDragging = useFileDrop()
  const phase = useProject((s) => s.phase())
  /*
   * A TELA CHEIA DE UM MODULO (o assistente do recap) e um modal: o que esta
   * atras fica inerte -- sem isso o Tab saia dele para os botoes escondidos
   * da tela inicial. As Configuracoes, a paleta e a Biblioteca ficam fora do
   * embrulho: elas abrem POR CIMA da tela do modulo e precisam do teclado.
   */
  const telaCheia = useTelaCheia((s) => s.de)
  const atrasDaTelaCheia = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (atrasDaTelaCheia.current) atrasDaTelaCheia.current.inert = telaCheia !== null
  }, [telaCheia])
  // Os modulos ligados (o Gerar recap) iniciam junto com o app.
  useEffect(() => startModulos(), [])
  const applyRenderProgress = useProject((s) => s.applyRenderProgress)
  const setBusy = useProject((s) => s.setBusy)
  const captionsOpen = useProject((s) => s.captionsOpen)
  const binsOpen = useProject((s) => s.binsOpen)
  const temBloco = useProject((s) => s.selectedScene !== null && s.plan !== null)
  // O clipe da faixa de video escolhido: o inspetor dele toma o lugar dos
  // controles do bloco enquanto estiver escolhido.
  const clipeDeVideo = useProject((s) => (s.clipeSelecionado?.tipo === 'video' ? s.clipeSelecionado.id : null))
  const emPe = useProject((s) => {
    const q = medidasDo(s.formato)
    return q.height > q.width
  })
  // (2.22) A aba Video mostra o video inteiro sem soltar o que esta escolhido.
  const aba = usePainel((s) => s.aba)
  /** O que ocupa o meio do editor agora (um de cada vez). */
  const meio = aba !== null
    ? aba
    : captionsOpen
    ? 'legendas'
    : binsOpen
      ? 'bins'
      : clipeDeVideo
        ? 'clipe'
        : temBloco
          ? 'bloco'
          : 'video'
  const layout = useLayout()
  /*
   * O PREVIEW DE CIMA A BAIXO (o jeito do DaVinci): com ele na direita e o
   * video em pe. Deitado (16:9) ele volta para o alto, ao lado dos paineis.
   */
  const previewInteiro = !layout.previewAoLado && emPe
  /*
   * (2.21) NO DEITADO o preview fica com o espaco que sobrar, ao lado dos
   * paineis, e a divisoria entre os dois se arrasta. Antes ele tinha no maximo
   * 560 px de largura e o meio da tela ficava vazio: "o preview fica horrivel
   * do jeito que esta" (Long Form).
   */
  const deitado = !emPe
  const refreshSfx = useProject((s) => s.refreshSfx)
  const refreshFontes = useProject((s) => s.refreshFontes)
  const setUpdate = useProject((s) => s.setUpdate)
  const setAppVersion = useProject((s) => s.setAppVersion)
  const checkAutosave = useProject((s) => s.checkAutosave)
  const setLibraryBusy = useProject((s) => s.setLibraryBusy)
  const projectPath = useProject((s) => s.projectPath)
  const projectDirty = useProject((s) => s.projectDirty)

  // Progresso do render vindo do main.
  useEffect(() => window.dangai.onRenderProgress(applyRenderProgress), [applyRenderProgress])

  // Lista de SFX na abertura: ela define quantos sons entram no video.
  useEffect(() => void refreshSfx(), [refreshSfx])

  // As fontes tambem: um projeto aberto guarda so o NOME do arquivo, e e esta
  // leitura que reencontra a URL dele -- ou derruba a escolha, se ele apagou.
  useEffect(() => void refreshFontes(), [refreshFontes])

  // Atualizacao do app: o main avisa, a barra de status mostra.
  useEffect(() => window.dangai.onUpdateStatus(setUpdate), [setUpdate])
  useEffect(() => {
    void window.dangai.appVersion().then((r) => {
      if (r.ok) setAppVersion(r.value)
    })
  }, [setAppVersion])

  // Andamento da analise: Whisper e a chamada da IA levam tempo e nenhum
  // carregamento pode ficar sem sinal visivel.
  // So enquanto ha algo andando: um recado atrasado nao ressuscita o "ocupado"
  // (o "Preparando cena 33 de 34" que ficava preso com os botoes travados).
  useEffect(
    () =>
      window.dangai.onAnalyzeProgress((message) => {
        if (useProject.getState().busy !== null) setBusy(message)
      }),
    [setBusy],
  )
  useEffect(
    () => window.dangai.onVideoProntoProgress((p) => useProject.getState().setVideoProntoProgresso(p)),
    [],
  )

  // O clipe longo que entrou com o original ganhou a copia dele.
  useEffect(() => window.dangai.onPreparoDeClipe(aplicarPreparo), [])
  // (2.33) As camadas do parallax sao feitas por tras, tambem ao abrir um projeto.
  useEffect(() => vigiarParallax(), [])
  // (2.33) Um desenho gravado que ficou para tras da voz avisa sozinho.
  useEffect(() => vigiarDesenhos(), [])

  // A primeira varredura da biblioteca gera as miniaturas locais e leva perto de
  // um minuto. Sem este sinal, um minuto parado parece travamento.
  useEffect(() => window.dangai.onLibraryProgress(setLibraryBusy), [setLibraryBusy])

  // Autosave e a pergunta "sobrou algo da sessao passada?", nesta ordem: o
  // observador precisa estar de pe antes de qualquer coisa mexer no estado.
  useEffect(() => startAutosave(), [])
  // Antes de qualquer coisa mexer no estado, como o autosave: os dois observam
  // o documento e precisam ver a primeira edicao da sessao.
  useEffect(() => startUndo(), [])
  // Depois do Ctrl+Z: o som que segue o texto entra no mesmo passo.
  useEffect(() => startSomPreso(), [])
  /*
   * O estilo de legenda guardado vale como ponto de partida, e dai em diante o
   * que ele deixar vira o padrao do proximo video. Aplicar ANTES de o
   * observador comecar evitaria um salvamento redundante, mas a ordem aqui e
   * indiferente: o guard de carregamento cobre os dois casos.
   */
  useEffect(() => startEstiloLegenda(), [])
  useEffect(() => void aplicarEstiloGuardado(), [])
  useEffect(() => void carregarBins(), [])
  useEffect(() => void carregarMarcas(), [])
  useEffect(() => void checkAutosave(), [checkAutosave])
  // Depois de atualizar: o que mudou (shared/novidades.ts).
  useEffect(() => void verNovidadesAoAbrir(), [])

  /*
   * A barra de titulo da janela e o unico lugar onde cabe dizer QUAL projeto
   * esta aberto sem gastar espaco da interface. O ponto antes do nome e a
   * convencao de "tem coisa nao salva" que todo editor usa.
   */
  // Todo projeto aberto ou salvo num caminho entra nos recentes da tela inicial.
  useEffect(() => {
    if (projectPath) void useRecentes.getState().lembrar(projectPath)
  }, [projectPath])
  /*
   * E a CADA salvar, nao so no primeiro: quem salva logo depois de soltar a
   * narracao (ainda sem cenas) ficava com o card sem miniatura e sem blocos ate
   * abrir o projeto de novo (o caso do ajk).
   */
  useEffect(() => ouvir('depoisDeSalvar', ({ path }) => void useRecentes.getState().lembrar(path)), [])

  // O recado vermelho da barra tambem vai para o registro (logs/dangai.log): o
  // "Copiar relatorio" mostra o que a pessoa viu, na ordem em que viu.
  useEffect(
    () =>
      useProject.subscribe((s, antes) => {
        if (s.error && s.error !== antes.error) console.warn(`[recado na tela] ${s.error}`)
      }),
    [],
  )

  useEffect(() => {
    const arquivo = projectPath?.split(/[\\/]/).pop()
    const nome = arquivo ? semExtensaoDeProjeto(arquivo) : null
    document.title = nome
      ? `${projectDirty ? '• ' : ''}${nome} — Dangai`
      : `${projectDirty ? '• ' : ''}Dangai`
  }, [projectPath, projectDirty])

  useEffect(() => void useAtalhos.getState().carregar(), [])

  useEffect(() => {
    /*
     * OS ATALHOS SAO DELE: cada tecla e procurada no mapa de @/store/atalhos,
     * que ele troca nas configuracoes. Aqui so mora o que cada ACAO faz.
     */
    const onKeyDown = (event: KeyboardEvent) => {
      const store = useProject.getState()
      const rendering = store.phase() === 'rendering'
      const combo = comboDoEvento(event)
      const acao = combo ? acaoDoCombo(combo) : null

      /*
       * ASSISTINDO EM TELA CHEIA: so o que e de assistir passa (tocar, andar
       * na agulha) e salvar. Esc ou F fecham. O resto fica quieto -- um X ali
       * apagaria um bloco que ninguem esta vendo.
       */
      if (useVisorCheio.getState().aberto) {
        if (event.key === 'Escape' || acao === 'visorCheio') {
          event.preventDefault()
          useVisorCheio.getState().fechar()
          return
        }
        const deAssistir: readonly (string | null)[] = [
          'tocar', 'quadroAnterior', 'quadroSeguinte', 'corteAnterior', 'corteSeguinte', 'inicio', 'fim', 'salvar', 'salvarComo', 'velocidade2x', 'areaDoApp',
          // Trocar a tela assistindo: e assim que se acha o ritmo.
          'telaEu', 'telaDividida', 'telaAnime', 'desfazer', 'refazer',
        ]
        if (!deAssistir.includes(acao)) return
      }

      // A paleta e os modais tratam o proprio teclado; enquanto abertos, os
      // atalhos globais ficam quietos para nao disparar por baixo.
      // A tela cheia de um modulo conta como modal: os atalhos ficam quietos por baixo dela.
      if (
        store.paletteOpen ||
        store.settingsOpen ||
        store.scriptOpen ||
        store.libraryOpen ||
        // A etapa de audio trata o proprio teclado (espaco, C, Delete, Ctrl+Z).
        store.etapaDoAudio ||
        store.etapaDoRoteiro ||
        // O resumo de manga tem campos de texto: Enter, espaco e Delete sao dele.
        useResumoDeManga.getState().aberta ||
        // O Juntar projetos tambem (o nome, o texto da frase) -- e o Esc e dele.
        useJuntar.getState().aberta ||
        // O Cortar episodios tambem (os campos do anime e do episodio).
        useCortar.getState().aberta ||
        useAcervo.getState().aberto ||
        useTelaCheia.getState().de !== null
      ) {
        /*
         * Com SO a tela de um modulo aberta, a paleta e as Configuracoes abrem
         * por cima dela, como no editor. Com um modal do nucleo aberto, o
         * Ctrl+K so fecha a paleta, como sempre.
         */
        const porCima = store.paletteOpen || store.settingsOpen || store.scriptOpen || store.libraryOpen
        if (acao === 'paleta') {
          event.preventDefault()
          store.openPalette(!porCima)
          return
        }
        if (acao === 'configuracoes' && !porCima) {
          event.preventDefault()
          store.openSettings(true)
          return
        }

        /*
         * Salvar NUNCA fica bloqueado.
         *
         * Em 12/09/2026 o app ficou preso com o trabalho de uma tarde por
         * gravar, e nao havia como salvar. Salvar nao mexe na tela, nao pode
         * dar errado e e exatamente o que se quer poder fazer quando algo
         * travou -- nao ha motivo para um modal aberto tirar isso da mao do
         * usuario.
         */
        if (acao === 'salvar' || acao === 'salvarComo') {
          event.preventDefault()
          void store.saveProject(acao === 'salvarComo')
          return
        }

        /*
         * Na BIBLIOTECA o Ctrl+Z vale: as escolhas de cena sao documento, e
         * desfazer uma marcacao (ou a troca do roteiro) e justamente o que se
         * quer ali. Na busca, o Ctrl+Z continua sendo do campo.
         */
        if (store.libraryOpen && (acao === 'desfazer' || acao === 'refazer') && (!editando(event.target) || semTexto(event.target))) {
          event.preventDefault()
          if (acao === 'desfazer') desfazer()
          else refazer()
          return
        }

        /*
         * Esc fecha TUDO, como ultimo recurso.
         *
         * Cada modal ja trata o proprio Esc, e com a tela no ar este daqui nao
         * muda nada. Ele existe para o caso contrario: uma marca de "aberto"
         * que sobrou no estado sem nada na tela para limpa-la deixa o app
         * inteiro sem atalho e sem saida -- so restaria fechar na marra, com o
         * que nao foi salvo junto. Digitando nao vale: ali o Esc e de quem
         * esta no campo.
         */
        if (event.key === 'Escape' && !editando(event.target)) {
          store.openPalette(false)
          store.openSettings(false)
          store.openScript(false)
          void store.openLibrary(false)
          return
        }

        return
      }

      // Esc devolve a ferramenta de agulha, como sair de um modo no editor.
      if (event.key === 'Escape' && !editando(event.target) && useFerramenta.getState().ferramenta === 'selecao') {
        useFerramenta.getState().definir('agulha')
        return
      }

      /*
       * Esc SOLTA o que estiver escolhido, um nivel por vez, como nos editores:
       * primeiro o clipe da faixa (volta ao bloco), depois o bloco (volta a
       * visao geral das cenas). A agulha nao sai do lugar.
       */
      if (
        event.key === 'Escape' &&
        !editando(event.target) &&
        !useConsoleFx.getState().aberto &&
        // Um painel flutuante aberto (o das transicoes) fecha com o MESMO Esc:
        // fechar o painel nao pode levar o bloco junto.
        document.querySelector('[role="dialog"]') === null
      ) {
        if (store.legendaEscolhida !== null) {
          store.escolherLegenda(null)
          return
        }
        if (store.clipeSelecionado !== null) {
          store.selecionarClipe(null)
          return
        }
        if (store.selectedScene !== null || store.selecionados.length > 0) {
          store.selectScene(null)
          return
        }
      }

      if (!acao || !combo) return

      /*
       * O FX CONSOLE aberto: o teclado e dele (busca, setas, Enter, Esc). Daqui
       * so passam o proprio atalho, que fecha, e salvar.
       */
      if (useConsoleFx.getState().aberto && acao !== 'consoleFx' && acao !== 'salvar' && acao !== 'salvarComo') return

      /*
       * COPIAR E COLAR CLIPE DE FAIXA. Num campo de texto, ou sem clipe
       * escolhido, o Ctrl+C e o Ctrl+V continuam sendo do texto -- o evento
       * segue adiante sem preventDefault.
       */
      if (acao === 'copiar' || acao === 'colar') {
        if (editando(event.target) || rendering) return
        if (acao === 'copiar' ? store.copiarClipe() : store.colarClipe()) event.preventDefault()
        return
      }

      /*
       * Digitando num campo, tecla solta e LETRA -- o C, o X e o espaco sao do
       * texto. E o Ctrl+Z e do campo: desfazer o projeto inteiro porque a
       * pessoa errou uma letra seria um susto. Salvar continua valendo.
       */
      if (editando(event.target)) {
        if (ehTeclaSolta(combo)) return
        if ((acao === 'desfazer' || acao === 'refazer') && !semTexto(event.target)) return
      }

      /*
       * Durante o render nada que mexa no projeto: o video sendo gerado usa o
       * estado de agora, e mudar no meio produziria um MP4 que nao corresponde
       * nem ao antes nem ao depois.
       */
      const mexeNoProjeto: readonly string[] = [
        'tocar', 'quadroAnterior', 'quadroSeguinte', 'corteAnterior', 'corteSeguinte', 'inicio', 'fim',
        'cortar', 'excluir', 'desfazer', 'refazer', 'abrir', 'selecao', 'texto', 'pararMusica', 'motion', 'marcador',
        'marcadorAnterior', 'marcadorSeguinte', 'telaEu', 'telaDividida', 'telaAnime',
      ]
      if (rendering && mexeNoProjeto.includes(acao)) return

      event.preventDefault()

      switch (acao) {
        case 'tocar':
          store.togglePlay()
          break
        case 'velocidade2x':
          useVelocidadeDaPrevia.getState().alternar()
          break
        case 'quadroAnterior':
        case 'quadroSeguinte':
        case 'corteAnterior':
        case 'corteSeguinte':
        case 'inicio':
        case 'fim':
        case 'marcadorAnterior':
        case 'marcadorSeguinte':
          andar(acao)
          break
        case 'telaEu':
          store.trocarATela('eu')
          break
        case 'telaDividida':
          store.trocarATela('dividido')
          break
        case 'telaAnime':
          store.trocarATela('anime')
          break
        case 'cortar':
          // Com uma legenda escolhida, corta ELA; nunca cai no bloco de baixo.
          if (store.legendaEscolhida !== null) {
            store.cortarLegendaNaAgulha()
            break
          }
          // Com um clipe de faixa escolhido sob a agulha, corta ELE -- como a
          // lamina do editor. Sem clipe escolhido, corta o bloco.
          if (store.cortarClipeNaAgulha()) break
          store.splitSceneAtPlayhead()
          break
        case 'excluir': {
          /*
           * "O X para excluir o que eu tiver selecionado": o clipe de faixa
           * escolhido, se houver; senao os blocos marcados na timeline (do
           * ultimo para o primeiro, para os indices nao andarem no meio).
           */
          if (store.legendaEscolhida !== null) {
            store.apagarLegenda(store.legendaEscolhida)
            break
          }
          // Todos os clipes escolhidos de uma vez (Ctrl+clique ou o laco).
          if (store.removerClipesEscolhidos()) break
          const alvos =
            store.selecionados.length > 1
              ? store.selecionados
              : store.selectedScene !== null
                ? [store.selectedScene]
                : []
          for (const i of [...alvos].sort((a, b) => b - a)) store.removeScene(i)
          break
        }
        case 'texto':
          if (store.audio) store.addTexto()
          break
        case 'pararMusica':
          alternarMusica()
          break
        case 'motion':
          abrirGaleria()
          break
        case 'marcador':
          // No editor de legendas o M e o "mesclar" dele.
          if (store.audio && !store.captionsOpen) store.alternarMarcador()
          break
        case 'ima':
          useIma.getState().alternar()
          break
        case 'caberTudo':
          window.dispatchEvent(new Event('dangai:caber-tudo'))
          break
        case 'ferramentaSelecao':
          useFerramenta.getState().alternar()
          break
        case 'desfazer':
          desfazer()
          break
        case 'refazer':
          refazer()
          break
        case 'salvar':
        case 'salvarComo':
          void store.saveProject(acao === 'salvarComo')
          break
        case 'abrir':
          void store.openProject()
          break
        case 'renderizar':
          if (!rendering) void store.startRender()
          break
        case 'paleta':
          store.openPalette(true)
          break
        case 'selecao':
          // Mesma volta do botao "Selecao": abre no trecho do bloco atual.
          void store.voltarParaSelecao()
          break
        case 'legendas':
          store.openCaptions(!store.captionsOpen)
          break
        case 'bins':
          store.openBins(!store.binsOpen)
          break
        case 'consoleFx':
          useConsoleFx.getState().alternar()
          break
        case 'configuracoes':
          store.openSettings(!store.settingsOpen)
          break
        case 'areaDoApp':
          if (store.audio && store.formato === 'short') useAreaDoApp.getState().proxima()
          break
        case 'visorCheio':
          if (store.audio && store.images.length > 0) useVisorCheio.getState().alternar()
          break
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex h-full flex-col bg-bg">
      {/*
       * A troca de estado usa keyframes CSS (utility `enter`), nao motion. O
       * conteudo principal nunca fica dependendo de JS para se tornar visivel --
       * ver o comentario da keyframe em index.css.
       */}
      <div ref={atrasDaTelaCheia} className="contents">
      {phase === 'empty' ? (
        <main className="enter flex-1 p-6">
          <Dropzone isDragging={isDragging} />
        </main>
      ) : (
        <main className="enter flex min-h-0 flex-1 flex-col">
          {/*
            A BARRA DE CIMA: etapas, ferramentas do video e o Renderizar. Fica
            no alto da janela, inteira, como no Premiere e no CapCut.
          */}
          <RenderBar />

          <div className="flex min-h-0 flex-1 gap-4 px-4 pt-3 pb-3">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/*
            O LAYOUT E DELE, como no Premiere: as divisorias se arrastam (a
            altura da linha do tempo e a largura da coluna do bloco), e o
            preview mora ao lado do bloco -- "coloca ele do lado direito de
            'Bloco', onde eu posso configurar o trecho do clipe" -- ou na
            direita, pelo botao Layout. Ver @/store/layout.
          */}
          <div className="flex min-h-0 flex-1">
            {/* (2.30) Os assuntos em pe, sempre no mesmo lugar: ver TrilhoDoPainel. */}
            <div className="mr-3 flex min-h-0 shrink-0">
              <TrilhoDoPainel ativo={meio === 'bloco' || meio === 'clipe' ? 'selecao' : meio === 'bins' ? 'sons' : meio} />
            </div>
            {/*
              A coluna do bloco so acompanha os controles DO BLOCO. Com a camada
              de ajuste, as legendas ou as bins no meio, ela dizia "Bloco 22"
              ao lado de um painel que nao era do bloco 22.
            */}
            {meio === 'bloco' && (
              <>
                <div className="flex min-h-0 shrink-0" style={{ width: layout.larguraDoBloco }}>
                  <SceneCard />
                </div>
                <Divisor
                  eixo="x"
                  valor={layout.larguraDoBloco}
                  min={200}
                  max={420}
                  onChange={(v) => layout.mudar({ larguraDoBloco: v })}
                  onPadrao={() => layout.mudar({ larguraDoBloco: LAYOUT_PADRAO.larguraDoBloco })}
                  titulo="Largura da coluna do bloco"
                />
              </>
            )}
            {layout.previewAoLado && emPe && (
              <div className="mr-4 flex min-h-0 shrink-0">
                <Preview />
              </div>
            )}
            <div
              className={deitado ? 'flex min-w-0 shrink-0 flex-col gap-3' : 'flex min-w-0 flex-1 flex-col gap-3'}
              style={deitado ? { width: layout.larguraDosPaineis } : undefined}
            >
              {/*
                A area do meio REVEZA, e nao acumula: legendas, bins, o clipe da
                faixa de video, o bloco -- ou, sem nada escolhido, a visao geral
                das cenas. A fila de miniaturas so aparece nesta ultima: com um
                bloco aberto ela repetia a faixa de cenas da linha do tempo e
                empurrava os controles para baixo.
              */}
              {meio === 'clipe' && <PartesDaSelecao />}
              {meio === 'legendas' ? (
                <CaptionEditor />
              ) : meio === 'bins' ? (
                <Bins />
              ) : meio === 'clipe' && clipeDeVideo ? (
                <SobreposicaoEdit id={clipeDeVideo} />
              ) : meio === 'bloco' ? (
                <SceneEdit />
              ) : meio === 'estilo' ? (
                <EstiloDaLegenda />
              ) : meio === 'transicao' ? (
                <PainelDeTransicao />
              ) : (
                <VisaoGeral />
              )}
            </div>
            {deitado && (
              <>
                <Divisor
                  eixo="x"
                  valor={layout.larguraDosPaineis}
                  min={320}
                  max={Math.max(360, window.innerWidth - 560)}
                  onChange={(v) => layout.mudar({ larguraDosPaineis: v })}
                  onPadrao={() => layout.mudar({ larguraDosPaineis: LAYOUT_PADRAO.larguraDosPaineis })}
                  titulo="Largura dos painéis (o preview fica com o resto)"
                />
                <div className="flex min-h-0 min-w-0 flex-1">
                  <Preview modo="livre" />
                </div>
              </>
            )}
          </div>

          <Divisor
            eixo="y"
            valor={layout.alturaDeBaixo}
            min={150}
            max={Math.max(260, Math.round(window.innerHeight * 0.75))}
            sinal={-1}
            onChange={(v) => layout.mudar({ alturaDeBaixo: v })}
            onPadrao={() => layout.mudar({ alturaDeBaixo: LAYOUT_PADRAO.alturaDeBaixo })}
            titulo="Altura da linha do tempo"
          />

          <div className="flex min-h-0 shrink-0 flex-col" style={{ height: layout.alturaDeBaixo }}>
            <Timeline />
          </div>
          </div>
          {/*
            O PREVIEW DE CIMA A BAIXO, como no DaVinci: "quero que preencha o
            lado da tela e a timeline reduza para caber". O video e em pe, entao
            quem limita o visor e a altura -- ao lado so dos paineis ele media a
            altura deles; aqui mede a da janela, e a linha do tempo encolhe na
            largura. No 16:9 o visor e deitado e seria largo demais: ele fica no
            alto, como antes.
          */}
          {previewInteiro && (
            <div className="flex min-h-0 shrink-0">
              <Preview />
            </div>
          )}
          </div>
        </main>
      )}

      {/*
        Fora do <main>: a fila sobrevive a troca de estado vazio/editando, que
        acontece sozinha a cada projeto que ela abre.
      */}
      <div className="px-6 pb-4 empty:hidden">
        <Queue />
      </div>

      <StatusBar isDragging={isDragging} />
      </div>
      <TelasDosModulos />
      <Pergunta />
      <Novidades />
      <Settings />
      <Script />
      {/* Antes da Biblioteca: a cena da ligacao abre a Biblioteca POR CIMA dele. */}
      <JuntarProjetos />
      {/* (20/11) Antes da Biblioteca: o "Abrir a Biblioteca" dele abre por cima. */}
      <CortarEpisodios />
      <Acervo />
      <Library />
      <EtapaDoAudio />
      <EtapaDoRoteiro />
      <ResumoDeManga />
      <GaleriaDeMotion />
      <CommandPalette />
      <ConsoleFx />
    </div>
  )
}

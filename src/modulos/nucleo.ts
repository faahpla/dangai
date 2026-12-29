import { create } from 'zustand'
import type { CaptionStyle } from '@shared/contract'
import { useProject, type ProjectState } from '@/store/project'
import { fotografar, type Documento } from '@/store/documento'
import { desfazer, fecharPassoAgora, refazer } from '@/store/undo'
import { semSujar } from '@/store/quiet'
import { aplicarEstiloSemVirarPadrao } from '@/store/estilo-legenda'
import { fazerMescla } from '@/store/mescla'
import type { PassoDaMescla, ResultadoDaMescla } from '@shared/mescla'
import { falaDoProjeto, fazerPassos } from '@/store/passos'
import type { PassoDaEdicao, ResultadoDosPassos } from '@shared/passos'
import { verOVideo, type PedidoDeVer, type QuadroDoVideo } from '@/store/previa-do-video'
import { pedirDesenho, type PedidoDoDesenho, type RespostaDoDesenho } from '@/store/desenhos'
import { pedirPecas, type PecasProntas, type PedidoDePecas } from '@/store/pecas'
import { ouvir, type EventosDoNucleo } from './ganchos'
import { useModulos } from './lista'
import type { ModuloPublico } from '@shared/modulos'

/**
 * A FACHADA DO NUCLEO: o pedaco do Dangai que um modulo pode usar.
 *
 * O store inteiro tem centenas de membros e muda por dentro o tempo todo; um
 * modulo amarrado nele quebraria a cada versao. Isto e o que o nucleo PROMETE
 * manter -- mudar algo daqui e combinar antes com quem usa (ver CLAUDE.md).
 */

/** O que o modulo pode LER do projeto e da tela. */
export type EstadoPublico = Pick<
  ProjectState,
  | 'settingsOpen'
  | 'libraryOpen'
  | 'paletteOpen'
  | 'scriptOpen'
  | 'busy'
  | 'error'
  | 'phase'
  | 'projectPath'
  | 'projectDirty'
  | 'formato'
  | 'audio'
  | 'images'
  | 'plan'
  | 'script'
  | 'transcript'
  | 'captions'
  | 'trilhas'
  | 'sobreposicoes'
  | 'library'
  | 'playhead'
  | 'render'
  | 'lastOutput'
  | 'metadata'
  | 'appVersion'
  | 'update'
  | 'modulos'
  | 'transcriptTravado'
  | 'captionPresets'
>

/** A tela cheia de modulo aberta agora (o assistente do recap), se houver. */
export const useTelaCheia = create<{ de: string | null }>(() => ({ de: null }))

export interface Nucleo {
  /** O id do modulo dono desta fachada. */
  readonly id: string
  /**
   * Hook: o que o main diz DESTE modulo -- ligado, a config publica (o
   * `paraRenderer`) e o tem/dica de cada chave dele. Atualiza sozinho quando
   * a lista e relida (ver `reler`).
   */
  usarEuMesmo(): ModuloPublico | null
  /** O mesmo, fora do React. */
  euMesmo(): ModuloPublico | null
  /**
   * Rele a lista no main -- depois de o modulo gravar a config ou uma chave
   * pelos canais dele, para a tela mostrar o tem/dica novos.
   */
  reler(): Promise<void>
  /** Hook de React: le um pedaco do estado, como o useProject. */
  usar<T>(seletor: (estado: EstadoPublico) => T): T
  /** O estado agora, fora do React. */
  ler(): EstadoPublico
  /** Avisa a cada mudanca de estado. Devolve a funcao que para. */
  assinar(ouvinte: (estado: EstadoPublico, anterior: EstadoPublico) => void): () => void
  /** Ouve um evento do nucleo (abrir, salvar, renderizar, narracao trocada). */
  ao<K extends keyof EventosDoNucleo>(evento: K, ouvinte: (dados: EventosDoNucleo[K]) => void): () => void

  abrirProjeto(caminho?: string): Promise<void>
  /** Os arquivos entram como se ele tivesse soltado na janela (sem passar pelos modulos). */
  trazerArquivos(caminhos: readonly string[]): Promise<void>
  /** Abre as Configuracoes, ja numa secao se der o id dela. */
  abrirConfiguracoes(secao?: string): void
  abrirBiblioteca(): Promise<void>
  sincronizarBiblioteca(): Promise<void>
  mostrarNaBiblioteca(caminho: string): Promise<void>
  /**
   * Os ids das cenas favoritas da Biblioteca (a estrela), relidos do disco: o
   * nucleo so os carrega ao abrir a Biblioteca. Id = `<serie>/<SxxExx>/<shot>`.
   */
  lerFavoritas(): Promise<string[]>
  /** O projeto como iria para o disco agora (null sem narracao). */
  paraArquivo(): ReturnType<ProjectState['toProjectFile']>
  /**
   * Escreve o titulo, a descricao e as hashtags a partir do roteiro -- o mesmo
   * "Titulo, descricao e hashtags" da barra de render (uma chamada de IA). O
   * resultado cai em `metadata` (vai junto no arquivo); o erro, em `error`.
   */
  gerarMetadata(): Promise<void>

  /**
   * Muda o documento num passo SO de Ctrl+Z. A receita recebe o documento de
   * agora e devolve so o que muda.
   */
  aplicarNoDocumento(receita: (documento: Documento) => Partial<Documento>): void
  /** O pedaco deste modulo guardado no projeto (`modulos.<id>`). */
  lerDoProjeto(): unknown
  /** Grava (ou apaga, com undefined) o pedaco deste modulo no projeto. Um passo de Ctrl+Z. */
  gravarNoProjeto(dados: unknown): void
  /** Poe um estilo de legenda sem virar o padrao dos proximos videos. */
  aplicarEstiloDeLegenda(estilo: CaptionStyle): void
  /**
   * Trava (ou solta) a transcricao: com os tempos travados, nenhuma
   * reanalise roda o Whisper por cima -- o "Abrir no editor" da voz gerada.
   */
  travarTranscript(travado: boolean): void

  /**
   * (2.31) As funcoes do Long Form pedidas em lista (texto na palavra, quadro,
   * pagina, parar a musica, deixar a cena falar), pelas mesmas acoes dos botoes:
   * cada passo e um Ctrl+Z. Lista vazia = so mede o equilibrio do video.
   */
  mescla(passos: readonly PassoDaMescla[]): Promise<ResultadoDaMescla>
  /**
   * (2.33) A edicao inteira pedida em lista (shared/passos.ts): cenas, transicoes,
   * imagens, sons, palavras, marcar e montar. Pelas acoes do editor, sem reabrir, num
   * Ctrl+Z so; se um passo falha, nada muda. `encaixar` acerta a entrada do clipe
   * que nao cobre a cena e a transicao.
   */
  passos(passos: readonly PassoDaEdicao[], opcoes?: { encaixar?: boolean }): Promise<ResultadoDosPassos>
  /** (2.33) Os quadros FINAIS de alguns instantes, como saem no MP4. Nao mexe na tela. */
  verOVideo(p: PedidoDeVer): Promise<QuadroDoVideo[]>
  /** (2.33) Recorte, cena parada, fundo sem o personagem, e o caminho de um ponto que anda. */
  pecas(p: PedidoDePecas): Promise<PecasProntas>
  /** (2.33) Um desenho animado em codigo: as fotos, depois o clipe gravado e posto no video; ou o regravar. */
  desenho(p: PedidoDoDesenho): Promise<RespostaDoDesenho>
  /** (2.33) A fala com o instante de cada palavra, por trecho do roteiro. */
  falaComTempos(p?: { de?: number | string; ate?: number | string; fins?: boolean }): Promise<string>

  /** O Ctrl+Z e o Ctrl+Y do projeto. Devolvem se havia o que fazer. */
  desfazer(): boolean
  refazer(): boolean
  /**
   * Muda o projeto SEM sujar e sem passo de Ctrl+Z: o que se refaz sozinho ao
   * abrir (converter o formato antigo do proprio modulo, por exemplo). Nao ha
   * "marcar limpo" de proposito: um modulo dizendo que esta salvo o que nao
   * esta faria o app fechar sem perguntar.
   */
  semSujar<T>(fn: () => T | Promise<T>): Promise<T>
  /**
   * Tira um campo DESCONHECIDO da raiz do arquivo (o `studio` do Studio, ja
   * convertido para modulos.<id>). Campo do nucleo nao sai por aqui.
   */
  esquecerDoProjeto(campo: string): void
  marcarSujo(): void
  mostrarErro(mensagem: string): void
  /** Avisa que uma tela cheia DESTE modulo abriu ou fechou. */
  telaCheia(aberta: boolean): void
  /**
   * Ha um modal do nucleo por cima (paleta, Configuracoes, Biblioteca,
   * roteiro)? A tela cheia so trata o proprio Esc quando nao ha.
   */
  haModalPorCima(): boolean
}

export function criarNucleo(id: string): Nucleo {
  const store = useProject.getState
  return {
    id,
    usarEuMesmo: () => useModulos((s) => s.lista.find((m) => m.id === id) ?? null),
    euMesmo: () => useModulos.getState().lista.find((m) => m.id === id) ?? null,
    reler: () => useModulos.getState().carregar(),
    usar: (seletor) => useProject((s) => seletor(s)),
    ler: () => store(),
    assinar: (ouvinte) => useProject.subscribe((s, a) => ouvinte(s, a)),
    ao: (evento, ouvinte) => ouvir(evento, ouvinte),

    abrirProjeto: (caminho) => store().openProject(caminho),
    trazerArquivos: (caminhos) => store().ingest(caminhos),
    abrirConfiguracoes: (secao) => store().openSettings(true, secao),
    abrirBiblioteca: () => store().openLibrary(true),
    sincronizarBiblioteca: () => store().syncLibrary(),
    mostrarNaBiblioteca: (caminho) => store().mostrarNaBiblioteca(caminho),
    lerFavoritas: async () => {
      await store().loadFavorites()
      return [...store().favorites]
    },
    paraArquivo: () => store().toProjectFile(),
    gerarMetadata: () => store().generateMetadata(),

    aplicarNoDocumento: (receita) => {
      fecharPassoAgora()
      const patch = receita(fotografar(store()))
      useProject.setState({ ...patch, projectDirty: true })
      fecharPassoAgora()
    },
    lerDoProjeto: () => store().lerModulo(id),
    gravarNoProjeto: (dados) => {
      fecharPassoAgora()
      store().gravarModulo(id, dados)
      fecharPassoAgora()
    },
    aplicarEstiloDeLegenda: (estilo) => aplicarEstiloSemVirarPadrao(estilo, true),
    travarTranscript: (travado) => store().travarTranscript(travado),

    mescla: (passos) => fazerMescla(passos),
    passos: (passos, opcoes) => fazerPassos(passos, opcoes),
    falaComTempos: (p) => falaDoProjeto(p),
    verOVideo: (p) => verOVideo(p),
    pecas: (p) => pedirPecas(p),
    desenho: (p) => pedirDesenho(p),

    desfazer: () => desfazer(),
    refazer: () => refazer(),
    semSujar: (fn) => semSujar(async () => fn()),
    esquecerDoProjeto: (campo) =>
      useProject.setState((s) => {
        if (!(campo in s.extrasDoProjeto)) return s
        const { [campo]: _fora, ...resto } = s.extrasDoProjeto
        return { extrasDoProjeto: resto }
      }),
    marcarSujo: () => useProject.setState({ projectDirty: true }),
    mostrarErro: (mensagem) => useProject.setState({ error: mensagem }),
    telaCheia: (aberta) =>
      useTelaCheia.setState((s) => (aberta ? { de: id } : s.de === id ? { de: null } : s)),
    haModalPorCima: () => {
      const s = store()
      return s.paletteOpen || s.settingsOpen || s.scriptOpen || s.libraryOpen
    },
  }
}

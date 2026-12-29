import { contextBridge, ipcRenderer, webUtils } from 'electron'
import {
  IPC,
  type AnalyzeArgs,
  type ScriptBlocksResult,
  type DangaiBridge,
  type IpcResult,
  type MusicPick,
  type PublicSettings,
  type DropExpansion,
  type LibraryIndex,
  type Nickname,
  type PreparoDeClipe,
  type NicknameSuggestion,
  type ReframeArgs,
  type SaveProjectArgs,
  type SceneDescription,
  type SettingsPatch,
  type StartRenderArgs,
  type TesteDoGemini,
  type TiraDaCena,
  type LegendasSincronizadas,
  type ArquivoDaBin,
  type UpdateStatus,
} from '@shared/channels'
import { prefixoDoModulo, type CriarPonte, type ModuloPublico } from '@shared/modulos'
import { PONTES } from '../modulos/registro.preload'
import type {
  AnalysisResult,
  AudioAnalysis,
  ImageAsset,
  Metadata,
  RenderProgress,
} from '@shared/contract'
import type { ProgressoDoDesenho } from '@shared/desenho'
import type { OpenedProject, ProjectFile } from '@shared/project-file'
import type { MedidaDoSom } from '@shared/loudness'
import type { ResumoDoManga, ResumoNoProjeto, RoteiroDeMangaGuardado, SerieDoManga } from '@shared/resumo-de-manga'
import type { AudioEditado, FamiliaDeFonteDoPc, OndaDaGravacao, ComponenteDoDangai, DescricaoDoPlugin, PerfilDoMeuJeito, PluginInstalado, PreparoDoDangai } from '@shared/channels'

/**
 * Unica superficie entre renderer e sistema. Tipada por DangaiBridge, entao um
 * metodo novo aqui exige a assinatura no contrato compartilhado.
 *
 * pathForFile existe porque File.path foi removido no Electron 32: webUtils e
 * a unica forma de obter o caminho real de um arquivo soltado na janela.
 */
const bridge: DangaiBridge = {
  pathForFile: (file) => webUtils.getPathForFile(file),

  analyzeAudio: (path) =>
    ipcRenderer.invoke(IPC.analyzeAudio, path) as Promise<IpcResult<AudioAnalysis>>,
  medirSom: (path) => ipcRenderer.invoke(IPC.medirSom, path) as Promise<IpcResult<MedidaDoSom>>,
  ondaDetalhada: (path) =>
    ipcRenderer.invoke(IPC.ondaDetalhada, path) as Promise<
      IpcResult<{ peaks: number[]; rms: number[]; durationSec: number }>
    >,

  importImages: (paths, focus, sections, citados) =>
    ipcRenderer.invoke(IPC.importImages, paths, focus, sections, citados) as Promise<
      IpcResult<ImageAsset[]>
    >,

  montagemDaInteira: (path, focusX, focusY) => ipcRenderer.invoke(IPC.montagemDaInteira, path, focusX, focusY),
  reframeImage: (args: ReframeArgs) =>
    ipcRenderer.invoke(IPC.reframeImage, args) as Promise<IpcResult<string>>,

  expandDrop: (paths) =>
    ipcRenderer.invoke(IPC.expandDrop, paths) as Promise<IpcResult<DropExpansion>>,

  readScript: (path) => ipcRenderer.invoke(IPC.readScript, path) as Promise<IpcResult<string>>,

  scanLibrary: () => ipcRenderer.invoke(IPC.scanLibrary) as Promise<IpcResult<LibraryIndex>>,

  pickLibraryDir: () =>
    ipcRenderer.invoke(IPC.pickLibraryDir) as Promise<IpcResult<string | null>>,

  libraryClipUrl: (path) =>
    ipcRenderer.invoke(IPC.libraryClipUrl, path) as Promise<IpcResult<string>>,
  libraryClipStrip: (path) =>
    ipcRenderer.invoke(IPC.libraryClipStrip, path) as Promise<IpcResult<TiraDaCena>>,
  prepararSobreposicao: (path) =>
    ipcRenderer.invoke(IPC.prepararSobreposicao, path) as Promise<
      IpcResult<{ url: string; tipo: 'video' | 'image' | 'som'; durationSec: number; aspecto: number }>
    >,
  caixaDoConteudo: (path) =>
    ipcRenderer.invoke(IPC.caixaDoConteudo, path) as Promise<
      IpcResult<{ x0: number; y0: number; x1: number; y1: number } | null>
    >,
  escolherPasta: (titulo) =>
    ipcRenderer.invoke(IPC.escolherPasta, titulo) as Promise<IpcResult<string | null>>,
  exportarTexto: (args) => ipcRenderer.invoke(IPC.exportarTexto, args) as Promise<IpcResult<string | null>>,
  importarTexto: (args) =>
    ipcRenderer.invoke(IPC.importarTexto, args) as Promise<IpcResult<{ nome: string; conteudo: string } | null>>,
  listarPasta: (pasta) =>
    ipcRenderer.invoke(IPC.listarPasta, pasta) as Promise<IpcResult<ArquivoDaBin[]>>,
  existemArquivos: (paths) =>
    ipcRenderer.invoke(IPC.existemArquivos, paths) as Promise<IpcResult<boolean[]>>,
  mesclarClipes: (paths) =>
    ipcRenderer.invoke(IPC.mesclarClipes, paths) as Promise<
      IpcResult<{ path: string; pedacos: string[]; ancut: 'atualizado' | 'sem-banco' | 'episodio-nao-encontrado'; segundos: number }>
    >,
  escolherVideo: () =>
    ipcRenderer.invoke(IPC.escolherVideo) as Promise<IpcResult<{ video: string; roteiro: string | null } | null>>,
  sondarVideo: (path) =>
    ipcRenderer.invoke(IPC.sondarVideo, path) as Promise<
      IpcResult<{ width: number; height: number; durationSec: number; temAudio: boolean; celular: boolean }>
    >,
  sincronizarLegendas: (audioPath, palavras) =>
    ipcRenderer.invoke(IPC.sincronizarLegendas, audioPath, palavras) as Promise<IpcResult<LegendasSincronizadas>>,
  encostarNoSom: (audioPath, palavras) => ipcRenderer.invoke(IPC.encostarNoSom, audioPath, palavras),

  onLibraryProgress: (listener) => {
    const handler = (_event: unknown, mensagem: string): void => listener(mensagem)
    ipcRenderer.on(IPC.libraryProgress, handler)
    return () => {
      ipcRenderer.off(IPC.libraryProgress, handler)
    }
  },

  readNicknames: () =>
    ipcRenderer.invoke(IPC.readNicknames) as Promise<IpcResult<Record<string, Nickname[]>>>,

  saveNicknames: (series, list) =>
    ipcRenderer.invoke(IPC.saveNicknames, series, list) as Promise<
      IpcResult<Record<string, Nickname[]>>
    >,

  suggestNicknames: (series, characters) =>
    ipcRenderer.invoke(IPC.suggestNicknames, series, characters) as Promise<
      IpcResult<NicknameSuggestion[]>
    >,

  scriptBlocks: (request) =>
    ipcRenderer.invoke(IPC.scriptBlocks, request) as Promise<IpcResult<ScriptBlocksResult>>,

  tagLibrary: () =>
    ipcRenderer.invoke(IPC.tagLibrary) as Promise<IpcResult<Record<string, string[]>>>,

  readTags: () => ipcRenderer.invoke(IPC.readTags) as Promise<IpcResult<Record<string, string[]>>>,

  describeLibrary: (anime: string | null, ids?: readonly string[]) =>
    ipcRenderer.invoke(IPC.describeLibrary, anime, ids) as Promise<IpcResult<Record<string, SceneDescription>>>,

  stopDescribe: () => ipcRenderer.invoke(IPC.stopDescribe) as Promise<IpcResult<void>>,

  compararCenas: (consultas: readonly string[], ids: readonly string[]) =>
    ipcRenderer.invoke(IPC.compararCenas, consultas, ids) as Promise<IpcResult<Record<string, number>[]>>,

  readDescriptions: () =>
    ipcRenderer.invoke(IPC.readDescriptions) as Promise<IpcResult<Record<string, SceneDescription>>>,

  readFavorites: () => ipcRenderer.invoke(IPC.readFavorites) as Promise<IpcResult<string[]>>,

  toggleFavorite: (id) =>
    ipcRenderer.invoke(IPC.toggleFavorite, id) as Promise<IpcResult<string[]>>,

  listSfx: () => ipcRenderer.invoke(IPC.listSfx) as Promise<IpcResult<string[]>>,
  somPronto: (som) => ipcRenderer.invoke(IPC.somPronto, som),

  openSfxDir: () => ipcRenderer.invoke(IPC.openSfxDir) as Promise<IpcResult<null>>,

  listFontes: () =>
    ipcRenderer.invoke(IPC.listFontes) as Promise<IpcResult<{ nome: string; url: string }[]>>,

  openFontesDir: () => ipcRenderer.invoke(IPC.openFontesDir) as Promise<IpcResult<null>>,

  fontesDoPc: () => ipcRenderer.invoke(IPC.fontesDoPc) as Promise<IpcResult<FamiliaDeFonteDoPc[]>>,

  continuacaoDaCena: (path) => ipcRenderer.invoke(IPC.continuacaoDaCena, path),
  montarCenaQueFala: (narracao, pedacos) => ipcRenderer.invoke(IPC.montarCenaQueFala, narracao, pedacos),
  narracaoComPausa: (caminho, em, duracao) =>
    ipcRenderer.invoke(IPC.narracaoComPausa, caminho, em, duracao) as Promise<IpcResult<string>>,

  upscaleAssets: (assets, limites) =>
    ipcRenderer.invoke(IPC.upscaleAssets, assets, limites) as Promise<
      IpcResult<Record<string, string> | null>
    >,

  upscaleVideoPronto: (caminho?: string) =>
    ipcRenderer.invoke(IPC.upscaleVideoPronto, caminho) as Promise<IpcResult<string | null>>,
  juntarProjetos: (pedido) => ipcRenderer.invoke(IPC.juntarProjetos, pedido),
  prepararFraseDeLigacao: (arquivo, cadeia) => ipcRenderer.invoke(IPC.prepararFraseDeLigacao, arquivo, cadeia),
  resumoDoProjeto: (caminho) => ipcRenderer.invoke(IPC.resumoDoProjeto, caminho),
  escolherProjetos: () => ipcRenderer.invoke(IPC.escolherProjetos),

  cancelarUpscale: () => ipcRenderer.invoke(IPC.cancelarUpscale) as Promise<IpcResult<null>>,

  onVideoProntoProgress: (listener) => {
    const handler = (_event: unknown, p: { feitos: number; total: number; nome: string }): void => listener(p)
    ipcRenderer.on(IPC.videoProntoProgress, handler)
    return () => {
      ipcRenderer.off(IPC.videoProntoProgress, handler)
    }
  },

  inverterClipe: (asset, invertido) =>
    ipcRenderer.invoke(IPC.inverterClipe, asset, invertido) as Promise<IpcResult<ImageAsset>>,

  imagemInteira: (asset, inteira) =>
    ipcRenderer.invoke(IPC.imagemInteira, asset, inteira) as Promise<IpcResult<ImageAsset>>,

  appVersion: () => ipcRenderer.invoke(IPC.appVersion) as Promise<IpcResult<string>>,

  installUpdate: () => ipcRenderer.invoke(IPC.installUpdate) as Promise<IpcResult<null>>,

  checkUpdate: () => ipcRenderer.invoke(IPC.checkUpdate) as Promise<IpcResult<null>>,

  onUpdateStatus: (listener) => {
    const handler = (_event: unknown, status: UpdateStatus): void => listener(status)
    ipcRenderer.on(IPC.updateStatus, handler)
    return () => {
      ipcRenderer.off(IPC.updateStatus, handler)
    }
  },

  pickFiles: () => ipcRenderer.invoke(IPC.pickFiles) as Promise<IpcResult<string[]>>,

  pickMusic: () => ipcRenderer.invoke(IPC.pickMusic) as Promise<IpcResult<MusicPick | null>>,

  loadMusic: (path) => ipcRenderer.invoke(IPC.loadMusic, path) as Promise<IpcResult<MusicPick>>,

  generateMetadata: (texto) =>
    ipcRenderer.invoke(IPC.generateMetadata, texto) as Promise<IpcResult<Metadata>>,

  testarGemini: (chave) =>
    ipcRenderer.invoke(IPC.testarGemini, chave) as Promise<IpcResult<TesteDoGemini>>,

  copyText: (text) => ipcRenderer.invoke(IPC.copyText, text) as Promise<IpcResult<null>>,
  copiarRelatorio: (tela) => ipcRenderer.invoke(IPC.copiarRelatorio, tela) as Promise<IpcResult<null>>,
  componentesDoDangai: () => ipcRenderer.invoke(IPC.componentesDoDangai) as Promise<IpcResult<ComponenteDoDangai[]>>,
  prepararDangai: () => ipcRenderer.invoke(IPC.prepararDangai) as Promise<IpcResult<ComponenteDoDangai[]>>,
  perfilDoMeuJeito: () => ipcRenderer.invoke(IPC.perfilDoMeuJeito) as Promise<IpcResult<PerfilDoMeuJeito>>,
  seriesDosMangas: () => ipcRenderer.invoke(IPC.seriesDosMangas) as Promise<IpcResult<SerieDoManga[]>>,
  escreverResumoDoManga: (pedido) => ipcRenderer.invoke(IPC.escreverResumoDoManga, pedido) as Promise<IpcResult<ResumoDoManga>>,
  aprenderResumo: (exemplo) => ipcRenderer.invoke(IPC.aprenderResumo, exemplo) as Promise<IpcResult<null>>,
  roteirosDeManga: () => ipcRenderer.invoke(IPC.roteirosDeManga) as Promise<IpcResult<RoteiroDeMangaGuardado[]>>,
  guardarRoteiroDeManga: (roteiro) => ipcRenderer.invoke(IPC.guardarRoteiroDeManga, roteiro) as Promise<IpcResult<null>>,
  casarRoteiroComOsQuadrinhos: (pedido) => ipcRenderer.invoke(IPC.casarRoteiroComOsQuadrinhos, pedido) as Promise<IpcResult<ResumoNoProjeto>>,
  miniaturasDoResumo: (arquivos) => ipcRenderer.invoke(IPC.miniaturasDoResumo, arquivos) as Promise<IpcResult<string[]>>,
  onProgressoDoResumo: (listener) => {
    const handler = (_event: unknown, mensagem: string): void => listener(mensagem)
    ipcRenderer.on(IPC.progressoDoResumo, handler)
    return () => {
      ipcRenderer.off(IPC.progressoDoResumo, handler)
    }
  },
  importImagesPulando: (paths) =>
    ipcRenderer.invoke(IPC.importImagesPulando, paths) as Promise<
      IpcResult<{ imagens: (ImageAsset | null)[]; erros: { indice: number; motivo: string }[] }>
    >,
  onPrepararProgresso: (listener) => {
    const handler = (_event: unknown, p: PreparoDoDangai): void => listener(p)
    ipcRenderer.on(IPC.prepararProgresso, handler)
    return () => {
      ipcRenderer.off(IPC.prepararProgresso, handler)
    }
  },
  renderizarEdicao: (edicao, efeitos) =>
    ipcRenderer.invoke(IPC.renderizarEdicao, edicao, efeitos) as Promise<IpcResult<AudioEditado>>,
  ondaDaEdicao: (edicao, efeitos) =>
    ipcRenderer.invoke(IPC.ondaDaEdicao, edicao, efeitos) as Promise<IpcResult<Record<string, OndaDaGravacao>>>,
  silenciosDaGravacao: (edicao, opcoes) =>
    ipcRenderer.invoke(IPC.silenciosDaGravacao, edicao, opcoes) as Promise<IpcResult<{ de: number; ate: number; fonte: string }[]>>,
  concluirEdicao: (edicao) => ipcRenderer.invoke(IPC.concluirEdicao, edicao) as Promise<IpcResult<string>>,
  exportarEdicao: (edicao) => ipcRenderer.invoke(IPC.exportarEdicao, edicao) as Promise<IpcResult<string | null>>,
  videoDaGravacao: (caminho, som) => ipcRenderer.invoke(IPC.videoDaGravacao, caminho, som),
  copiaLeveDoRosto: (caminho) => ipcRenderer.invoke(IPC.copiaLeveDoRosto, caminho),
  onProgressoDoRosto: (listener) => {
    const handler = (_event: unknown, p: { caminho: string; fracao: number }): void => listener(p)
    ipcRenderer.on(IPC.progressoDoRosto, handler)
    return () => {
      ipcRenderer.off(IPC.progressoDoRosto, handler)
    }
  },
  originalDoRosto: (caminho) => ipcRenderer.invoke(IPC.originalDoRosto, caminho),
  onPreparoDeClipe: (listener) => {
    const handler = (_event: unknown, p: PreparoDeClipe): void => listener(p)
    ipcRenderer.on(IPC.preparoDeClipe, handler)
    return () => {
      ipcRenderer.off(IPC.preparoDeClipe, handler)
    }
  },
  gravarRosto: (edicao, duracao, aspecto, anterior) => ipcRenderer.invoke(IPC.gravarRosto, edicao, duracao, aspecto, anterior),
  enquadrarRosto: (rosto, aspecto) => ipcRenderer.invoke(IPC.enquadrarRosto, rosto, aspecto),
  abrirRosto: (caminho, narracao) => ipcRenderer.invoke(IPC.abrirRosto, caminho, narracao),
  prepararCenaDeAnime: (origem, instante, recortar) => ipcRenderer.invoke(IPC.prepararCenaDeAnime, origem, instante, recortar),
  abrirCenaDeAnime: (imagem) => ipcRenderer.invoke(IPC.abrirCenaDeAnime, imagem),
  fundoSemPersonagem: (imagem) => ipcRenderer.invoke(IPC.fundoSemPersonagem, imagem),
  camadasDoParallax: (origem, instante, deitado) => ipcRenderer.invoke(IPC.camadasDoParallax, origem, instante, deitado),
  lerDesenhos: (pastas) => ipcRenderer.invoke(IPC.lerDesenhos, pastas),
  abrirDesenho: (receita) => ipcRenderer.invoke(IPC.abrirDesenho, receita),
  lerCodigoDoDesenho: (codigo) => ipcRenderer.invoke(IPC.lerCodigoDoDesenho, codigo),
  fotosDoDesenho: (pedido) => ipcRenderer.invoke(IPC.fotosDoDesenho, pedido),
  gravarDesenho: (pedido) => ipcRenderer.invoke(IPC.gravarDesenho, pedido),
  cancelarDesenho: () => ipcRenderer.invoke(IPC.cancelarDesenho),
  onProgressoDoDesenho: (listener) => {
    const handler = (_event: unknown, p: ProgressoDoDesenho): void => listener(p)
    ipcRenderer.on(IPC.progressoDoDesenho, handler)
    return () => {
      ipcRenderer.off(IPC.progressoDoDesenho, handler)
    }
  },
  letraJaponesa: () => ipcRenderer.invoke(IPC.letraJaponesa),
  quadrosParaConferir: (pedidos) => ipcRenderer.invoke(IPC.quadrosParaConferir, pedidos),
  planosDasCenas: (pedidos) => ipcRenderer.invoke(IPC.planosDasCenas, pedidos),
  estadoDoRecorte: () => ipcRenderer.invoke(IPC.estadoDoRecorte),
  baixarRecorte: () => ipcRenderer.invoke(IPC.baixarRecorte),
  onProgressoDoRecorte: (listener) => {
    const handler = (_event: unknown, fracao: number): void => listener(fracao)
    ipcRenderer.on(IPC.progressoDoRecorte, handler)
    return () => {
      ipcRenderer.off(IPC.progressoDoRecorte, handler)
    }
  },
  onPluginAoVivo: (listener) => {
    const handler = (_event: unknown, mudanca: { caminho: string; parametros: Record<string, number> }): void => listener(mudanca)
    ipcRenderer.on(IPC.pluginAoVivo, handler)
    return () => ipcRenderer.removeListener(IPC.pluginAoVivo, handler)
  },
  listarPlugins: () => ipcRenderer.invoke(IPC.listarPlugins) as Promise<IpcResult<PluginInstalado[]>>,
  descreverPlugin: (caminho, estado) =>
    ipcRenderer.invoke(IPC.descreverPlugin, caminho, estado) as Promise<IpcResult<DescricaoDoPlugin>>,
  janelaDoPlugin: (caminho, estado, titulo) =>
    ipcRenderer.invoke(IPC.janelaDoPlugin, caminho, estado, titulo) as Promise<IpcResult<DescricaoDoPlugin>>,
  fecharJanelasDosPlugins: () => ipcRenderer.invoke(IPC.fecharJanelasDosPlugins) as Promise<IpcResult<null>>,
  onProgressoDaEdicao: (listener) => {
    const handler = (_event: unknown, mensagem: string): void => listener(mensagem)
    ipcRenderer.on(IPC.progressoDaEdicao, handler)
    return () => {
      ipcRenderer.off(IPC.progressoDaEdicao, handler)
    }
  },

  // (20/11) O AnCut dentro do Dangai.
  ancutMotor: () => ipcRenderer.invoke(IPC.ancutMotor),
  ancutLerNome: (video) => ipcRenderer.invoke(IPC.ancutLerNome, video),
  ancutPastaDoAnime: (anime) => ipcRenderer.invoke(IPC.ancutPastaDoAnime, anime),
  ancutJaCortado: (pedido) => ipcRenderer.invoke(IPC.ancutJaCortado, pedido),
  ancutEscolherVideos: () => ipcRenderer.invoke(IPC.ancutEscolherVideos),
  ancutCortar: (pedido) => ipcRenderer.invoke(IPC.ancutCortar, pedido),
  ancutCancelar: () => ipcRenderer.invoke(IPC.ancutCancelar),
  onAncutEvento: (listener) => {
    const handler = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e)
    ipcRenderer.on(IPC.ancutEvento, handler)
    return () => {
      ipcRenderer.off(IPC.ancutEvento, handler)
    }
  },
  ancutCena: (clipe) => ipcRenderer.invoke(IPC.ancutCena, clipe),
  ancutLixeira: (clipes) => ipcRenderer.invoke(IPC.ancutLixeira, clipes),
  ancutMarcar: (clipe, personagemId, remover) => ipcRenderer.invoke(IPC.ancutMarcar, clipe, personagemId, remover),
  ancutNovoPersonagem: (clipe, nome) => ipcRenderer.invoke(IPC.ancutNovoPersonagem, clipe, nome),
  ancutApagarEpisodio: (clipe, aplicar) => ipcRenderer.invoke(IPC.ancutApagarEpisodio, clipe, aplicar),
  ancutEsquecerSemPasta: (id) => ipcRenderer.invoke(IPC.ancutEsquecerSemPasta, id),
  ancutLinkListar: (url) => ipcRenderer.invoke(IPC.ancutLinkListar, url),
  ancutLinkBaixar: (pedido) => ipcRenderer.invoke(IPC.ancutLinkBaixar, pedido),
  ancutLinkCancelar: () => ipcRenderer.invoke(IPC.ancutLinkCancelar),
  ancutRuntimeEstado: () => ipcRenderer.invoke(IPC.ancutRuntimeEstado),
  ancutRuntimeInstalar: (pedido) => ipcRenderer.invoke(IPC.ancutRuntimeInstalar, pedido),
  ancutRuntimeCancelar: () => ipcRenderer.invoke(IPC.ancutRuntimeCancelar),
  ancutRuntimePasta: (padrao) => ipcRenderer.invoke(IPC.ancutRuntimePasta, padrao),
  ancutRuntimeRemover: () => ipcRenderer.invoke(IPC.ancutRuntimeRemover),
  onAncutRuntime: (listener) => {
    const handler = (_event: unknown, estado: Parameters<typeof listener>[0]): void => listener(estado)
    ipcRenderer.on(IPC.ancutRuntimeMudou, handler)
    return () => {
      ipcRenderer.off(IPC.ancutRuntimeMudou, handler)
    }
  },
  ancutConfig: () => ipcRenderer.invoke(IPC.ancutConfig),
  ancutGravarConfig: (mudancas) => ipcRenderer.invoke(IPC.ancutGravarConfig, mudancas),
  ancutEscolherSaida: () => ipcRenderer.invoke(IPC.ancutEscolherSaida),
  ancutResponderBatismo: (resposta) => ipcRenderer.invoke(IPC.ancutResponderBatismo, resposta),
  ancutEpisodio: (clipe) => ipcRenderer.invoke(IPC.ancutEpisodio, clipe),
  ancutAnimesVizinhos: (clipe) => ipcRenderer.invoke(IPC.ancutAnimesVizinhos, clipe),
  ancutJuntarAnimes: (clipe, destino, aplicar) => ipcRenderer.invoke(IPC.ancutJuntarAnimes, clipe, destino, aplicar),
  ancutTemporada: (clipes, temporada, aplicar) => ipcRenderer.invoke(IPC.ancutTemporada, clipes, temporada, aplicar),
  ancutParaBroll: (clipes, aplicar) => ipcRenderer.invoke(IPC.ancutParaBroll, clipes, aplicar),
  ancutTirarPersonagem: (clipe, personagemId) => ipcRenderer.invoke(IPC.ancutTirarPersonagem, clipe, personagemId),
  ancutReforcar: (clipe) => ipcRenderer.invoke(IPC.ancutReforcar, clipe),
  ancutRepescar: (clipes) => ipcRenderer.invoke(IPC.ancutRepescar, clipes),
  acervoLer: () => ipcRenderer.invoke(IPC.acervoLer),
  acervoPersonagens: () => ipcRenderer.invoke(IPC.acervoPersonagens),
  acervoCenasDoPersonagem: (ids, anime) => ipcRenderer.invoke(IPC.acervoCenasDoPersonagem, ids, anime),
  acervoEpisodio: (episodioId) => ipcRenderer.invoke(IPC.acervoEpisodio, episodioId),
  acervoCenasDoEpisodio: (episodioId, pasta, personagemId) => ipcRenderer.invoke(IPC.acervoCenasDoEpisodio, episodioId, pasta, personagemId),
  acervoMarcar: (cenaIds, personagemId, remover) => ipcRenderer.invoke(IPC.acervoMarcar, cenaIds, personagemId, remover),
  acervoMarcarComNome: (cenaIds, nome) => ipcRenderer.invoke(IPC.acervoMarcarComNome, cenaIds, nome),
  acervoLixeira: (porEpisodio) => ipcRenderer.invoke(IPC.acervoLixeira, porEpisodio),
  acervoJuntarPersonagem: (de, para) => ipcRenderer.invoke(IPC.acervoJuntarPersonagem, de, para),
  acervoExportarElenco: (episodioIds, nome) => ipcRenderer.invoke(IPC.acervoExportarElenco, episodioIds, nome),
  acervoEscolherPacote: () => ipcRenderer.invoke(IPC.acervoEscolherPacote),
  acervoLerPacote: (arquivo) => ipcRenderer.invoke(IPC.acervoLerPacote, arquivo),
  acervoImportarPacote: (arquivo, titulo) => ipcRenderer.invoke(IPC.acervoImportarPacote, arquivo, titulo),
  onAcervo: (listener) => {
    const handler = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e)
    ipcRenderer.on(IPC.acervoEvento, handler)
    return () => {
      ipcRenderer.off(IPC.acervoEvento, handler)
    }
  },
  onAncutOrganizar: (listener) => {
    const handler = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e)
    ipcRenderer.on(IPC.ancutOrganizarEvento, handler)
    return () => {
      ipcRenderer.off(IPC.ancutOrganizarEvento, handler)
    }
  },
  onAncutLinkEvento: (listener) => {
    const handler = (_event: unknown, e: Parameters<typeof listener>[0]): void => listener(e)
    ipcRenderer.on(IPC.ancutLinkEvento, handler)
    return () => {
      ipcRenderer.off(IPC.ancutLinkEvento, handler)
    }
  },

  startRender: (args: StartRenderArgs) =>
    ipcRenderer.invoke(IPC.startRender, args) as Promise<IpcResult<string | null>>,

  verPrevia: (pedido) => ipcRenderer.invoke(IPC.verPrevia, pedido) as ReturnType<DangaiBridge['verPrevia']>,

  cancelRender: () => ipcRenderer.invoke(IPC.cancelRender) as Promise<IpcResult<null>>,
  cancelAnalyze: () => ipcRenderer.invoke(IPC.cancelAnalyze) as Promise<IpcResult<null>>,
  faceAt: (path, instantes) =>
    ipcRenderer.invoke(IPC.faceAt, path, instantes) as ReturnType<DangaiBridge['faceAt']>,
  setFormato: (formato) =>
    ipcRenderer.invoke(IPC.setFormato, formato) as Promise<IpcResult<null>>,
  trackBox: (path, inicio, duracao, caixa, como) =>
    ipcRenderer.invoke(IPC.trackBox, path, inicio, duracao, caixa, como) as ReturnType<
      DangaiBridge['trackBox']
    >,

  revealFile: (path) => ipcRenderer.invoke(IPC.revealFile, path) as Promise<IpcResult<null>>,

  analyze: (args: AnalyzeArgs) =>
    ipcRenderer.invoke(IPC.analyze, args) as Promise<IpcResult<AnalysisResult>>,

  saveProject: (args: SaveProjectArgs) =>
    ipcRenderer.invoke(IPC.saveProject, args) as Promise<IpcResult<string | null>>,

  openProject: (path) =>
    ipcRenderer.invoke(IPC.openProject, path) as Promise<IpcResult<OpenedProject | null>>,

  autosaveProject: (file: ProjectFile, projectPath) =>
    ipcRenderer.invoke(IPC.autosaveProject, file, projectPath) as Promise<IpcResult<null>>,

  readAutosave: () =>
    ipcRenderer.invoke(IPC.readAutosave) as Promise<IpcResult<OpenedProject | null>>,

  clearAutosave: () => ipcRenderer.invoke(IPC.clearAutosave) as Promise<IpcResult<null>>,
  pastaDosProjetos: () => ipcRenderer.invoke(IPC.pastaDosProjetos) as Promise<IpcResult<string>>,
  abrirPastaDosProjetos: () => ipcRenderer.invoke(IPC.abrirPastaDosProjetos) as Promise<IpcResult<null>>,
  criarProjeto: (nome: string, file: ProjectFile) =>
    ipcRenderer.invoke(IPC.criarProjeto, nome, file) as Promise<IpcResult<string>>,
  gravarProjeto: (path: string, file: ProjectFile) =>
    ipcRenderer.invoke(IPC.gravarProjeto, path, file) as Promise<IpcResult<boolean>>,
  limparDepoisDoRender: (edicao, emUso) =>
    ipcRenderer.invoke(IPC.limparDepoisDoRender, edicao, emUso) as Promise<IpcResult<number>>,

  getSettings: () => ipcRenderer.invoke(IPC.getSettings) as Promise<IpcResult<PublicSettings>>,

  saveSettings: (patch: SettingsPatch) =>
    ipcRenderer.invoke(IPC.saveSettings, patch) as Promise<IpcResult<PublicSettings>>,

  onRenderProgress: (listener) => {
    const handler = (_event: unknown, progress: RenderProgress): void => listener(progress)
    ipcRenderer.on(IPC.renderProgress, handler)
    return () => {
      ipcRenderer.off(IPC.renderProgress, handler)
    }
  },

  onAnalyzeProgress: (listener) => {
    const handler = (_event: unknown, message: string): void => listener(message)
    ipcRenderer.on(IPC.analyzeProgress, handler)
    return () => {
      ipcRenderer.off(IPC.analyzeProgress, handler)
    }
  },

  listarModulos: () => ipcRenderer.invoke('modulos:listar') as Promise<IpcResult<ModuloPublico[]>>,
  ligarModulo: (id, ligado) =>
    ipcRenderer.invoke('modulos:ligar', id, ligado) as Promise<IpcResult<ModuloPublico[]>>,
  onConfiguracoesMudaram: (listener) => {
    const handler = (): void => listener()
    ipcRenderer.on('nucleo:configuracoes-mudaram', handler)
    return () => {
      ipcRenderer.off('nucleo:configuracoes-mudaram', handler)
    }
  },
  modulos: pontesDosModulos(),
}

/**
 * A PONTE DE CADA MODULO, montada aqui porque o `exposeInMainWorld('dangai')`
 * so aceita a chave uma vez. Cada fabrica recebe um invocar e um assinar que
 * so alcancam os canais do prefixo dela -- o ipcRenderer cru nunca chega ao
 * modulo.
 */
function pontesDosModulos(): DangaiBridge['modulos'] {
  const pontes: Record<string, object> = {}
  for (const [id, criar] of Object.entries(PONTES) as [string, CriarPonte][]) {
    const prefixo = prefixoDoModulo(id)
    const conferir = (canal: string): void => {
      if (!canal.startsWith(prefixo)) throw new Error(`O módulo "${id}" só pode usar canais "${prefixo}...".`)
    }
    try {
      pontes[id] = criar({
        invocar: (canal, ...args) => {
          conferir(canal)
          return ipcRenderer.invoke(canal, ...args)
        },
        assinar: (canal, ouvinte) => {
          conferir(canal)
          const handler = (_event: unknown, dados: unknown): void => ouvinte(dados as never)
          ipcRenderer.on(canal, handler)
          return () => {
            ipcRenderer.off(canal, handler)
          }
        },
      })
    } catch (err) {
      // Uma ponte que quebra fica de fora; a do nucleo sobe do mesmo jeito.
      console.error(`[modulo:${id}] a ponte nao montou:`, err)
    }
  }
  return pontes as DangaiBridge['modulos']
}

contextBridge.exposeInMainWorld('dangai', bridge)

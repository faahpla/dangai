import { app, BrowserWindow, clipboard, dialog, ipcMain, net, shell } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync, readdirSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import {
  AUDIO_EXTENSIONS,
  IMAGE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  IPC,
  type AnalyzeArgs,
  type ScriptBlocksResult,
  type IpcResult,
  type MusicPick,
  type PublicSettings,
  type DropExpansion,
  type LibraryIndex,
  type Nickname,
  type NicknameSuggestion,
  type ReframeArgs,
  type SaveProjectArgs,
  type SceneDescription,
  type SettingsPatch,
  type PedidoDaPrevia,
  type CamadasProntas,
  type FundoPronto,
  type QuadroDaPrevia,
  type StartRenderArgs,
  type TesteDoGemini,
  type TiraDaCena,
  type LegendasSincronizadas,
  type TempoFalado,
  type ArquivoDaBin,
  classifyFile,
} from '@shared/channels'
import type {
  AnalysisResult,
  AudioAnalysis,
  ImageAsset,
  Metadata,
  RenderProgress,
  Transcript,
} from '@shared/contract'
import {
  PROJECT_EXTENSION,
  PROJECT_EXTENSIONS_ABRIR,
  ehProjetoDoStudio,
  semExtensaoDeProjeto,
  type OpenedProject,
  type ProjectFile,
} from '@shared/project-file'
import { analyzeAudio, esquecerEscuta, ondaDetalhada, urlDeEscuta } from './services/audio'
import { medirSom } from './services/medir-som'
import type { MedidaDoSom } from '@shared/loudness'
import { publish } from './services/media-server'
import {
  alternarInteira,
  avisarPreparos,
  importImages,
  importImagesPulando,
  montagemDaInteira,
  reframeImage,
  cabecasNosInstantes,
  type ImportFocus,
  type ImportSection,
} from './services/assets'
import { perseguir, type ComoPerseguir, type Perseguicao } from './services/tracker'
import { definirFormato } from './services/formato'
import type { Formato } from '@shared/contract'
import { expandDrop } from './services/folders'
import { escanearRaizes, raizesDaBiblioteca } from './services/library'
import { readNicknames, saveNicknames, suggestNicknames } from './services/nicknames'
import { scriptBlocks } from './services/trechos'
import { readFavorites, toggleFavorite } from './services/favorites'
import { describeClips, readDescriptions, stopDescribe } from './services/describe'
import { compararCenas } from './services/visao'
import { readTags, tagClips } from './services/tagger'
import {
  clearAutosave,
  criarProjetoNaPasta,
  gravarProjetoSozinho,
  openProjectFile,
  pastaDosProjetos,
  readAutosave,
  saveProjectFile,
  writeAutosave,
} from './services/project'
import { juntarProjetosNoDisco, prepararFraseDeLigacao, resumoDoProjeto } from './services/juntar-projetos'
import {
  ancutInstalado,
  cancelarCorte,
  caminhoDaConfig,
  configDoMotor,
  motorOcupado,
  cortar as cortarNoAncut,
  esquecerMotor,
  estadoDoMotor,
  gravarConfigDoMotor,
  lerNome,
  pastaDeSaida,
  jaCortado,
  pastaDoAnime,
  responderBatismo,
  cortando,
} from './services/ancut/motor'
import {
  animesVizinhos,
  episodioDoAncut,
  juntarAnimes,
  mudarTemporada,
  passarParaBroll,
  reforcar,
  repescar,
  tirarPersonagem,
} from './services/ancut/organizar'
import {
  acervo,
  cenasDoEpisodio,
  cenasDoPersonagem,
  exportarElenco,
  importarPacote,
  juntarPersonagem,
  lerPacote,
  esquecerEpisodioSemPasta,
  lixeiraDasCenas,
  marcarCenas,
  marcarCenasComNome,
  pacoteValido,
  personagensDoAcervo,
  personagensDoEpisodio,
} from './services/ancut/acervo'
import type { Acervo, CenaDoAcervo, InfoDoPacote, PersonagemDoAcervo, PersonagemDoEpisodioAberto, ResultadoDoPacote } from '@shared/acervo'
import {
  cancelarMotorRuntime,
  definirAoMudarORuntime,
  definirAvisoDoMotorRuntime,
  definirFetchDoMotorRuntime,
  definirMotorEmUso,
  estadoDoMotorRuntime,
  instalarMotorRuntime,
  removerMotorRuntime,
  usarPastaDoMotorRuntime,
} from './services/ancut/runtime'
import { pastaDoRuntime } from './services/ancut/runtime/pastas'
import type { FetchDoMotor } from './services/ancut/runtime/baixar'
import { pedidoDeInstalacaoSchema, type EstadoDoMotorRuntime } from '@shared/runtime-do-motor'
import { apagarEpisodio, cenaNoAncut, mandarParaALixeira, marcarNovoPersonagem, marcarPersonagem } from './services/ancut/revisar'
import { baixarLink, cancelarDownload, listarLink } from './services/ancut/baixar'
import type {
  CenaNoAncut,
  ConfigDoMotor,
  EpisodioNoAncut,
  FimDaRepescagem,
  FimDoReforco,
  PlanoDeJuntarAnimes,
  PlanoDeRenomear,
  RespostaDoBatismo,
  EventoDoCorte,
  MotorDoAncut,
  JaCortado,
  NomeLido,
  PedidoDeCorte,
  PedidoDeDownload,
  PlanoDeApagarEpisodio,
  VideoBaixado,
  VideoDoLink,
} from '@shared/ancut'
import { aoComecarRender, cancelRender, RenderCancelled, renderVideo } from './services/render'
import { camadasDoParallax, fundoSemPersonagem } from './services/pecas'
import { fecharPrevia, verPrevia } from './services/previa-do-video'
import { abrirReceita, cancelarDesenho, esperarDesenho, fotosDoDesenho, gravarDesenho, lerCodigo, lerDesenhos } from './services/desenhos'
import { encerrarWhisper } from './services/whisper'
import { analyze } from './services/transcribe'
import { generateMetadata } from './services/metadata'
import { iaDisponivel, testarGemini } from './services/llm'
import { getSettings, getSettingsForRenderer, saveSettings } from './services/settings'
import { ensureSfxDir, listSfx, sfxDir, somPronto } from './services/sfx'
import type { SomPronto } from '../shared/texto'
import { caminhoDaFonte, ensureFontesDir, fontesDir, listFontes } from './services/fontes'
import { fontesDoPc } from './services/fontes-do-pc'
import { narracaoComPausa } from './services/pausa'
import { continuacaoDaCena, montarCenaQueFala } from './services/cena-fala'
import type { ContinuacaoDaCena, PedacoDaCena } from '../shared/cena-fala'
import {
  ampliarVideoPronto,
  cancelarUpscale,
  UpscaleCancelado,
  upscaleAssets,
  upscaleReady,
} from './services/upscale'
import { inverterAsset } from './services/assets'
import { caixaDoConteudo, prepararSobreposicao } from './services/sobreposicao'
import { sondarVideoPronto, tiraDoClipe } from './services/clips'
import { mesclarClipes, type ResultadoDaMescla } from './services/mesclar'
import { alinharAoAudio, encostarNoAudio } from './services/alinhador'
import { checkForUpdateNow, installUpdate } from './services/updater'
import { handle } from './handle'
import { montarRelatorio } from './services/registro'
import { componentesDoDangai, prepararDangai } from './services/preparar'
import { concluirEdicao, exportarEdicao, limparTrabalhoDaEdicao, ondaDaEdicao, renderizarEdicao, silenciosDaGravacao } from './services/edicao-de-audio'
import { descreverPlugin, fecharJanelasDosPlugins, janelaDoPlugin, listarPlugins, prepararPlugins } from './services/vst'
import type { AudioEditado, DescricaoDoPlugin, FamiliaDeFonteDoPc, OndaDaGravacao, PluginInstalado } from '@shared/channels'
import type { CadeiaDeAudio, EdicaoDeAudio, OpcoesDosSilencios } from '@shared/edicao-de-audio'
import type { RostoDoProjeto } from '@shared/rosto'
import type { CenaDeAnimePronta, EstadoDoRecorte, ImagemDoAnime } from '@shared/anime'
import type { DesenhoGravado, DesenhoNoDisco, FotosDoDesenho, PedidoDeFotos, PedidoDeGravacao, ReceitaAberta } from '@shared/desenho'
import { planosDasCenas, type PedidoDePlano } from './services/planos'
import type { PlanoDaCena } from '@shared/plano-da-cena'
import { quadrosParaConferir, type PedidoDeQuadro } from './services/conferir-quadros'
import type { QuadroVisto } from '@shared/conferir'
import { abrirCenaDeAnime, abrirLetraJaponesa, baixarRecorte, estadoDoRecorte, prepararCenaDeAnime } from './services/cena-de-anime'
import { abrirRosto, copiaLeveDoRosto, enquadrarRostoSozinho, gravarRosto, videoDaGravacao } from './services/rosto'
import { aprenderDoProjeto, perfilDoMeuJeito } from './services/meu-jeito'
import type { ComponenteDoDangai, PerfilDoMeuJeito } from '@shared/channels'
import type { FraseDeLigacaoPronta, PedidoDeJuntar, ResumoDeProjeto } from '@shared/channels'
import { motivoParaNaoAtualizar } from './modulos'
import { aprenderResumo, casarRoteiroComOsQuadrinhos, escreverResumoDoManga, guardarRoteiroDeManga, roteirosDeManga, seriesDosMangas } from './services/resumo-de-manga'
import type { PedidoDoResumo, ResumoDoManga, ResumoNoProjeto, RoteiroDeMangaGuardado, SerieDoManga } from '@shared/resumo-de-manga'


function broadcast(progress: RenderProgress): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.renderProgress, progress)
  }
}

function broadcastAnalyze(message: string): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.analyzeProgress, message)
  }
}

function broadcastLibrary(message: string): void {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(IPC.libraryProgress, message)
  }
}

export function registerIpc(): void {
  handle<[string], AudioAnalysis>(IPC.analyzeAudio, (path) => analyzeAudio(path))
  handle<[string], { peaks: number[]; rms: number[]; durationSec: number }>(IPC.ondaDetalhada, (path) =>
    ondaDetalhada(path),
  )
  handle<[string], MedidaDoSom>(IPC.medirSom, (path) => medirSom(path))

  handle<
    [
      readonly string[],
      readonly ImportFocus[] | undefined,
      readonly (ImportSection | null)[] | undefined,
      readonly (readonly string[])[] | undefined,
    ],
    ImageAsset[]
  >(IPC.importImages, (paths, focus, sections, citados) =>
    /*
     * O andamento vai pelo mesmo canal da analise: quem esta olhando a tela ve
     * uma frase mudando, e nao dois indicadores disputando o mesmo canto.
     */
    importImages(paths, focus, sections, (feitos, total) => {
      if (total > 1) broadcastAnalyze(`Preparando cena ${feitos} de ${total}...`)
    }, citados),
  )

  handle<[readonly string[]], { imagens: (ImageAsset | null)[]; erros: { indice: number; motivo: string }[] }>(
    IPC.importImagesPulando,
    async (paths) => {
      const r = await importImagesPulando(paths, (feitos, total) => {
        if (total > 1) broadcastAnalyze(`Preparando cena ${feitos} de ${total}...`)
      })
      return { imagens: r.imagens, erros: r.erros.map((e) => ({ indice: e.indice, motivo: e.erro.message })) }
    },
  )

  handle<[string, number, number], string>(IPC.montagemDaInteira, (path, x, y) => montagemDaInteira(path, x, y))
  handle<[ReframeArgs], string>(IPC.reframeImage, ({ id, path, focusX, focusY, inteira }) =>
    reframeImage(id, path, focusX, focusY, inteira === true),
  )

  handle<[readonly string[]], DropExpansion>(IPC.expandDrop, (paths) =>
    Promise.resolve(expandDrop(paths)),
  )

  /*
   * O roteiro nao passa por nenhum parser: e texto puro. Le em utf-8 e derruba
   * o BOM, que o Bloco de Notas grava e viraria um caractere invisivel na
   * primeira palavra -- justo a que o alinhamento usa como ancora inicial.
   */
  handle<[string], string>(IPC.readScript, async (path) => {
    const raw = await readFile(path, 'utf8')
    return semGrifo(raw.replace(/^\ufeff/, ''))
  })

  // ---------------------------------------------------------------- biblioteca

  /*
   * A biblioteca do AnCut e so leitura, e a varredura e sincrona de proposito:
   * sao 27 arquivos de texto, 300ms no pior caso e 100ms com cache. Jogar isso
   * num worker custaria mais em complexidade do que economiza em tempo.
   */
  /*
   * Todo leitor da biblioteca percorre a MESMA lista (raizesDaBiblioteca): a
   * libraryDir e as raizes registradas por modulo. Ler so a libraryDir aqui e
   * a lista toda la deixaria a grade e as sugestoes vendo cenas diferentes.
   */
  handle<[], LibraryIndex>(IPC.scanLibrary, async () => {
    const raizes = raizesDaBiblioteca()
    if (raizes.length === 0) {
      throw new Error(
        'Nenhuma biblioteca escolhida. Abra as configurações (Ctrl+,) e aponte a pasta onde o AnCut grava as cenas.',
      )
    }
    return escanearRaizes(raizes, publish, broadcastLibrary)
  })

  handle<[], string | null>(IPC.pickLibraryDir, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Escolher a pasta da biblioteca de cenas',
      properties: ['openDirectory'],
    })
    if (result.canceled || result.filePaths.length === 0) return null
    const escolhida = result.filePaths[0]!
    saveSettings({ libraryDir: escolhida })
    return escolhida
  })

  // So o clipe que vai realmente tocar entra no servidor. Publicar os 9 mil de
  // uma vez encheria o mapa de ids para 99% de coisa que ninguem vai abrir.
  handle<[string], string>(IPC.libraryClipUrl, async (path) => {
    if (!existsSync(path)) {
      throw new Error(`Essa cena não está mais no disco: ${basename(path)}`)
    }
    return publish(path)
  })

  handle<[string], TiraDaCena>(IPC.libraryClipStrip, async (path) => {
    if (!existsSync(path)) {
      throw new Error(`Essa cena não está mais no disco: ${basename(path)}`)
    }
    const { arquivo, ...resto } = await tiraDoClipe(path)
    return { ...resto, url: publish(arquivo) }
  })

  /*
   * Ressincronizar as legendas de um projeto que ja existe, sem refazer a
   * analise: so o alinhamento forcado sobre as palavras que ele ja tem. Os
   * avisos vao pelo mesmo canal da analise, que a barra ja mostra.
   */
  handle<[string, TempoFalado[]], TempoFalado[]>(IPC.encostarNoSom, async (audioPath, palavras) => {
    if (!existsSync(audioPath)) throw new Error('A narração não está mais no disco.')
    return (await encostarNoAudio(audioPath, palavras)).map(({ start, end }) => ({ start, end }))
  })

  handle<[string, string[]], LegendasSincronizadas>(
    IPC.sincronizarLegendas,
    async (audioPath, palavras) => {
      if (!existsSync(audioPath)) throw new Error('A narração não está mais no disco.')
      const r = await alinharAoAudio(audioPath, palavras, broadcastAnalyze)
      if (!r) throw new Error('Não deu para alinhar este texto a narração.')
      return { tempos: r.tempos.map(({ start, end }) => ({ start, end })), score: r.score }
    },
  )

  handle<
    [string],
    { url: string; tipo: 'video' | 'image' | 'som'; durationSec: number; aspecto: number }
  >(IPC.prepararSobreposicao, async (path) => {
    if (!existsSync(path)) throw new Error(`Esse arquivo não está mais no disco: ${basename(path)}`)
    const pronta = await prepararSobreposicao(path)
    return { url: publish(pronta.arquivo), tipo: pronta.tipo, durationSec: pronta.durationSec, aspecto: pronta.aspecto }
  })

  handle<[string], { x0: number; y0: number; x1: number; y1: number } | null>(IPC.caixaDoConteudo, (path) =>
    caixaDoConteudo(path),
  )

  handle<[string], string | null>(IPC.escolherPasta, async (titulo) => {
    const r = await dialog.showOpenDialog({ title: titulo, properties: ['openDirectory'] })
    return r.canceled || r.filePaths.length === 0 ? null : r.filePaths[0]!
  })

  /*
   * EXPORTAR E IMPORTAR um arquivo de texto pequeno -- os presets que ele
   * passa para outra pessoa. So o que ele escolhe no dialogo, nada mais.
   */
  handle<[{ titulo: string; nome: string; extensao: string; descricao: string; conteudo: string }], string | null>(
    IPC.exportarTexto,
    async ({ titulo, nome, extensao, descricao, conteudo }) => {
      const limpo = nome.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 60) || 'preset'
      const r = await dialog.showSaveDialog({
        title: titulo,
        defaultPath: `${limpo}.${extensao}`,
        filters: [{ name: descricao, extensions: [extensao] }],
      })
      if (r.canceled || !r.filePath) return null
      await writeFile(r.filePath, conteudo, 'utf8')
      return r.filePath
    },
  )

  handle<[{ titulo: string; extensoes: string[]; descricao: string }], { nome: string; conteudo: string } | null>(
    IPC.importarTexto,
    async ({ titulo, extensoes, descricao }) => {
      const r = await dialog.showOpenDialog({
        title: titulo,
        properties: ['openFile'],
        filters: [{ name: descricao, extensions: extensoes }, { name: 'JSON', extensions: ['json'] }],
      })
      if (r.canceled || r.filePaths.length === 0) return null
      const caminho = r.filePaths[0]!
      const conteudo = await readFile(caminho, 'utf8')
      if (conteudo.length > 1_000_000) throw new Error('Arquivo grande demais para ser um preset.')
      return { nome: basename(caminho, extname(caminho)), conteudo }
    },
  )

  /*
   * A pasta de uma Power Bin: os arquivos de midia dela e das subpastas, ate
   * tres niveis e 3 mil arquivos. Pasta de SFX costuma ser organizada em
   * subpastas (whoosh/, impacto/...), e a bin mostra tudo de uma vez.
   */
  handle<[string[]], boolean[]>(IPC.existemArquivos, async (paths) =>
    paths.map((p) => typeof p === 'string' && existsSync(p)),
  )

  handle<[string[]], ResultadoDaMescla>(IPC.mesclarClipes, async (paths) => mesclarClipes(paths))

  handle<[], { video: string; roteiro: string | null } | null>(IPC.escolherVideo, async () => {
    const r = await dialog.showOpenDialog({
      title: 'Escolher o vídeo pronto (e o roteiro, se tiver)',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Vídeo e roteiro', extensions: [...VIDEO_EXTENSIONS, 'txt', 'md'] },
        { name: 'Vídeos', extensions: [...VIDEO_EXTENSIONS] },
      ],
    })
    if (r.canceled) return null
    const video = r.filePaths.find((p) => classifyFile(p) === 'video')
    if (!video) return null
    return { video, roteiro: r.filePaths.find((p) => classifyFile(p) === 'script') ?? null }
  })

  handle<[string], { width: number; height: number; durationSec: number; temAudio: boolean; celular: boolean }>(
    IPC.sondarVideo,
    async (path) => sondarVideoPronto(path),
  )

  handle<[string], ArquivoDaBin[]>(IPC.listarPasta, async (pasta) => {
    if (!existsSync(pasta)) throw new Error('Essa pasta não existe mais.')
    const achados: ArquivoDaBin[] = []
    const andar = (dir: string, nivel: number): void => {
      if (nivel > 3 || achados.length >= 3000) return
      let itens: import('node:fs').Dirent[]
      try {
        itens = readdirSync(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const item of itens) {
        if (achados.length >= 3000) return
        const caminho = join(dir, item.name)
        if (item.isDirectory()) andar(caminho, nivel + 1)
        else {
          const tipo = classifyFile(caminho)
          if (tipo === 'audio' || tipo === 'video' || tipo === 'image') {
            achados.push({ path: caminho, nome: item.name, tipo })
          }
        }
      }
    }
    andar(pasta, 0)
    return achados.sort((a, b) => a.path.localeCompare(b.path, 'pt-BR', { numeric: true }))
  })

  // ----------------------------------------------------------------- apelidos

  handle<[], Record<string, Nickname[]>>(IPC.readNicknames, async () => readNicknames())

  handle<[string, readonly Nickname[]], Record<string, Nickname[]>>(
    IPC.saveNicknames,
    async (series, list) => saveNicknames(series, list),
  )

  handle<[string, readonly string[]], NicknameSuggestion[]>(
    IPC.suggestNicknames,
    (series, characters) => suggestNicknames(series, characters),
  )

  handle<
    [
      {
        audioPath: string
        subtitlePath: string | null
        script: string | null
        transcript: Transcript | null
      },
    ],
    ScriptBlocksResult
  >(IPC.scriptBlocks, (request) => scriptBlocks(request, publish, broadcastAnalyze))

  handle<[], Record<string, string[]>>(IPC.readTags, async () => readTags())

  handle<[], Record<string, string[]>>(IPC.tagLibrary, async () => {
    const raizes = raizesDaBiblioteca()
    if (raizes.length === 0) {
      throw new Error('Escolha a pasta das cenas nas configurações antes de etiquetar.')
    }
    // A varredura e cacheada: pedir o indice de novo aqui custa quase nada e
    // garante que episodio recem-adicionado tambem seja etiquetado.
    const library = await escanearRaizes(raizes, publish, broadcastLibrary)
    return tagClips(library.clips, broadcastLibrary)
  })

  handle<[], Record<string, SceneDescription>>(IPC.readDescriptions, async () => readDescriptions())

  handle<[string | null, (readonly string[])?], Record<string, SceneDescription>>(IPC.describeLibrary, async (anime, ids) => {
    const raizes = raizesDaBiblioteca()
    if (raizes.length === 0) {
      throw new Error('Escolha a pasta das cenas nas configurações antes de ler as cenas.')
    }
    const library = await escanearRaizes(raizes, publish, broadcastLibrary)
    /*
     * Pouco e o que importa: sao ~3,3s por cena, entao o acervo inteiro passa
     * de dois dias. `ids` sao os episodios do B-roll do video de hoje; o anime
     * e o botao da Biblioteca. null le tudo, para quem quiser deixar rodando.
     */
    const querem = ids ? new Set(ids) : null
    const alvo = querem
      ? library.clips.filter((c) => querem.has(c.id))
      : anime
        ? library.clips.filter((c) => c.anime === anime)
        : library.clips
    if (alvo.length === 0) {
      throw new Error(`Nenhuma cena encontrada${anime ? ` em "${anime}"` : ''}.`)
    }
    return describeClips(alvo, broadcastLibrary)
  })

  handle<[], void>(IPC.stopDescribe, async () => stopDescribe())

  handle<[readonly string[], readonly string[]], Record<string, number>[]>(IPC.compararCenas, async (consultas, ids) =>
    compararCenas(consultas, ids),
  )

  handle<[], string[]>(IPC.readFavorites, async () => readFavorites())
  handle<[string], string[]>(IPC.toggleFavorite, async (id) => toggleFavorite(id))

  handle<[], string[]>(IPC.listSfx, async () => listSfx())
  handle<[SomPronto], string>(IPC.somPronto, async (som) => somPronto(som))

  handle<[], null>(IPC.openSfxDir, async () => {
    ensureSfxDir()
    await shell.openPath(sfxDir())
    return null
  })

  handle<[], { nome: string; url: string }[]>(IPC.listFontes, async () =>
    listFontes().flatMap((nome) => {
      const caminho = caminhoDaFonte(nome)
      return caminho ? [{ nome, url: publish(caminho) }] : []
    }),
  )

  handle<[], FamiliaDeFonteDoPc[]>(IPC.fontesDoPc, async () =>
    (await fontesDoPc()).map(({ familia, arquivos }) => ({
      familia,
      // publish so registra o caminho (sem ler nada): centenas sao baratas.
      variantes: Object.fromEntries(Object.entries(arquivos).map(([k, caminho]) => [k, publish(caminho)])),
    })),
  )

  handle<[string], ContinuacaoDaCena>(IPC.continuacaoDaCena, (path) => continuacaoDaCena(path, publish))
  handle<[string, readonly PedacoDaCena[]], { path: string; durationSec: number }>(IPC.montarCenaQueFala, (narracao, pedacos) => montarCenaQueFala(narracao, pedacos))
  handle<[string, number, number], string>(IPC.narracaoComPausa, (caminho, em, duracao) => narracaoComPausa(caminho, em, duracao))

  handle<[], null>(IPC.openFontesDir, async () => {
    ensureFontesDir()
    await shell.openPath(fontesDir())
    return null
  })

  /*
   * Melhorar as cenas leva MINUTOS, entao o andamento vai pelo mesmo canal do
   * render -- e la que o olho dele ja esta quando aperta Renderizar.
   */
  handle<[ImageAsset[], Record<string, number>], Record<string, string> | null>(
    IPC.upscaleAssets,
    async (assets, limites) => {
    if (!upscaleReady()) {
      throw new Error('O modelo de upscale não veio com esta instalação do app.')
    }
    let mapa: Record<string, string>
    try {
      mapa = await upscaleAssets(assets, limites, (feitos, total, nome) => {
      broadcast({
        /*
         * A fracao e das CENAS, e nao metade da barra.
         *
         * Antes isto era `(feitos / total) * 0.5`, para o upscale ocupar a
         * primeira metade e o render a segunda. A conta fechava, mas a barra
         * mora EM CIMA dos blocos da linha do tempo -- e ali toda faixa pintada
         * se le como "e aqui que estou". Melhorando a cena 50 de 57, a barra
         * parava no bloco 25 e parecia travada. Palavras dele: "ela nao
         * acompanha as cenas q ela realmente esta melhorando".
         *
         * Agora ela anda junto com a cena que esta sendo melhorada. A barra
         * enche duas vezes num render com upscale -- uma por fase -- e cada
         * passada diz a verdade sobre a sua. Qual fase e, quem diz e a mensagem
         * logo acima dela.
         */
        progress: total === 0 ? 0 : feitos / total,
        stage: 'bundling',
        message: nome
          ? `Melhorando as cenas (${feitos + 1} de ${total}) -- ${nome}`
          : 'Cenas melhoradas.',
      })
    })
    } catch (erro) {
      // Cancelar nao e falha: o render para, sem mensagem vermelha.
      if (erro instanceof UpscaleCancelado) {
        broadcast({ progress: 0, stage: 'cancelled' })
        return null
      }
      throw erro
    }
    // O render le por URL do servidor local, como todo o resto.
    return Object.fromEntries(Object.entries(mapa).map(([id, caminho]) => [id, publish(caminho)]))
    },
  )

  handle<[], string>(IPC.appVersion, async () => app.getVersion())

  handle<[], null>(IPC.installUpdate, async () => {
    // Um modulo no meio de algo que nao pode ser cortado (um download, um
    // motor trabalhando) segura a troca: o recado volta para a barra.
    const motivo = motivoParaNaoAtualizar()
    if (motivo) throw new Error(motivo)
    // (30/11) Atualizar fecha o Dangai e mata o motor: o Black Clover 115
    // parou esperando o batismo e nunca gravou a lista de cenas.
    if (cortando()) throw new Error('Tem um episódio sendo cortado (ou esperando o batismo). Termine ou cancele o corte antes de atualizar.')
    await installUpdate()
    return null
  })

  handle<[], null>(IPC.checkUpdate, async () => {
    await checkForUpdateNow()
    return null
  })

  handle<[], string[]>(IPC.pickFiles, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Selecionar áudio, imagens e roteiro',
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Tudo que o Dangai abre',
          extensions: [
            ...AUDIO_EXTENSIONS,
            ...IMAGE_EXTENSIONS,
            // Clipes e os .mov de sobreposicao -- as Power Bins usam este dialogo.
            ...VIDEO_EXTENSIONS,
            'srt',
            'txt',
            'md',
            ...PROJECT_EXTENSIONS_ABRIR,
          ],
        },
        // Varios projetos de uma vez entram na fila de render.
        { name: 'Projetos do Dangai', extensions: [...PROJECT_EXTENSIONS_ABRIR] },
        { name: 'Roteiro', extensions: ['txt', 'md'] },
        { name: 'Áudio', extensions: [...AUDIO_EXTENSIONS] },
        { name: 'Imagens', extensions: [...IMAGE_EXTENSIONS] },
        { name: 'Vídeos', extensions: [...VIDEO_EXTENSIONS] },
      ],
    })
    return result.canceled ? [] : result.filePaths
  })

  handle<[], MusicPick | null>(IPC.pickMusic, async () => {
    const result = await dialog.showOpenDialog({
      title: 'Escolher a música de fundo',
      properties: ['openFile'],
      filters: [{ name: 'Áudio', extensions: [...AUDIO_EXTENSIONS] }],
    })
    const picked = result.canceled ? undefined : result.filePaths[0]
    return picked ? { path: picked, fileName: basename(picked), url: await urlDeEscuta(picked) } : null
  })

  // Republica uma faixa vinda de projeto salvo: o .dangai guarda o caminho, mas
  // a URL do servidor local morre junto com a sessao que a criou.
  handle<[string], MusicPick>(IPC.loadMusic, async (path) => {
    if (!existsSync(path)) {
      throw new Error(`A música "${basename(path)}" não está mais nesse lugar.`)
    }
    return { path, fileName: basename(path), url: await urlDeEscuta(path) }
  })

  // Devolve null quando o usuario cancelou -- cancelar nao e falha, entao nao
  // vira { ok: false }. Sem isso a interface mostra erro para uma acao pedida.
  handle<[StartRenderArgs], string | null>(IPC.startRender, async (args) => {
    try {
      // A pasta de SFX e escolha das configuracoes, nao do renderer.
      return await renderVideo({ ...args, sfxDir: sfxDir() }, broadcast)
    } catch (err) {
      if (err instanceof RenderCancelled) {
        broadcast({ progress: 0, stage: 'cancelled' })
        return null
      }
      // O renderer precisa saber que o render morreu mesmo quando a chamada
      // falha, senao a timeline fica presa preenchida pela metade.
      const message = err instanceof Error ? err.message : String(err)
      broadcast({ progress: 0, stage: 'failed', message })
      throw err
    }
  })

  // (2.33) O quadro final de alguns instantes, sem mexer na janela (services/previa-do-video.ts).
  aoComecarRender(fecharPrevia)
  // (2.33) Um desenho pela metade acaba antes: sao segundos, e os dois juntos se atrapalham.
  aoComecarRender(esperarDesenho)
  handle<[PedidoDaPrevia], QuadroDaPrevia[]>(IPC.verPrevia, (pedido) => verPrevia(pedido))

  /*
   * Cancelar a leitura e MATAR o whisper-cli, e nao apenas parar de esperar.
   *
   * Uma promessa abandonada no renderer deixaria o processo comendo memoria ate
   * o fim -- que e exatamente o estado do qual o usuario esta tentando sair.
   */
  handle<
    [string, readonly number[]],
    ({ centroX: number; centroY: number; area: number } | null)[]
  >(IPC.faceAt, (path, instantes) => cabecasNosInstantes(path, instantes))

  handle<[Formato], null>(IPC.setFormato, async (formato) => {
    definirFormato(formato)
    return null
  })

  handle<
    [string, number, number, { x: number; y: number; width: number; height: number }, ComoPerseguir | undefined],
    Perseguicao
  >(IPC.trackBox, (path, inicio, duracao, caixa, como) => perseguir(path, inicio, duracao, caixa, como))

  handle<[], null>(IPC.cancelAnalyze, async () => {
    encerrarWhisper()
    return null
  })

  handle<[], null>(IPC.cancelRender, async () => {
    // O render COMECA pelo upscale: cancelar nessa fase tem que parar ele.
    cancelarUpscale()
    cancelRender()
    return null
  })

  handle<[], null>(IPC.cancelarUpscale, async () => {
    cancelarUpscale()
    return null
  })

  /*
   * Um MP4 pronto, fora de projeto. O dialogo mora aqui pelo mesmo motivo do
   * da musica: o caminho escolhido nunca precisa passar pela interface. Sai ao
   * lado do original, com "-upscale" no nome, sem sobrescrever nada.
   */
  // ------------------------------------------------------ juntar projetos (16/11)
  handle<[PedidoDeJuntar], string>(IPC.juntarProjetos, (pedido) => juntarProjetosNoDisco(pedido, broadcastAnalyze))
  handle<[string, CadeiaDeAudio], FraseDeLigacaoPronta>(IPC.prepararFraseDeLigacao, (arquivo, cadeia) =>
    prepararFraseDeLigacao(arquivo, cadeia, broadcastAnalyze),
  )
  handle<[string], ResumoDeProjeto>(IPC.resumoDoProjeto, async (caminho) => resumoDoProjeto(caminho))
  handle<[], string[]>(IPC.escolherProjetos, async () => {
    const r = await dialog.showOpenDialog({
      title: 'Escolher os projetos para juntar',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Projeto do Dangai', extensions: ['dangai'] }],
    })
    return r.canceled ? [] : r.filePaths
  })

  // ---------------------------------------------------------- o AnCut (20/11)

  const enviarAoAncut = (canal: string, e: unknown): void => {
    for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(canal, e)
  }
  handle<[], MotorDoAncut>(IPC.ancutMotor, () => estadoDoMotor())
  handle<[string], NomeLido | null>(IPC.ancutLerNome, (video) => lerNome(String(video)))
  handle<[string], { pasta: string; existentes: string[] } | null>(IPC.ancutPastaDoAnime, (anime) => pastaDoAnime(String(anime ?? '')))
  handle<[PedidoDeCorte], JaCortado | null>(IPC.ancutJaCortado, (pedido) => jaCortado(pedido))
  handle<[], string[]>(IPC.ancutEscolherVideos, async () => {
    const r = await dialog.showOpenDialog({
      title: 'Escolher os episódios para cortar',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Vídeo', extensions: ['mkv', 'mp4', 'avi', 'mov', 'webm', 'm4v', 'ts', 'm2ts'] }],
    })
    return r.canceled ? [] : r.filePaths
  })
  handle<[PedidoDeCorte], EventoDoCorte>(IPC.ancutCortar, (pedido) => cortarNoAncut(pedido, (e) => enviarAoAncut(IPC.ancutEvento, e)))
  handle<[], null>(IPC.ancutCancelar, async () => {
    cancelarCorte()
    return null
  })
  handle<[string], CenaNoAncut | null>(IPC.ancutCena, async (clipe) => cenaNoAncut(String(clipe)))
  handle<[readonly string[]], { apagadas: number; erro?: string }>(IPC.ancutLixeira, (clipes) =>
    mandarParaALixeira(Array.isArray(clipes) ? clipes.filter((c): c is string => typeof c === 'string') : []),
  )
  handle<[string, number, boolean], CenaNoAncut | null>(IPC.ancutMarcar, (clipe, personagemId, remover) =>
    marcarPersonagem(String(clipe), Number(personagemId), remover === true),
  )
  handle<[string, string], CenaNoAncut | null>(IPC.ancutNovoPersonagem, (clipe, nome) => marcarNovoPersonagem(String(clipe), String(nome ?? '')))
  handle<[string, boolean], PlanoDeApagarEpisodio | null>(IPC.ancutApagarEpisodio, (clipe, aplicar) => apagarEpisodio(String(clipe), aplicar === true))
  handle<[number], void>(IPC.ancutEsquecerSemPasta, (id) => esquecerEpisodioSemPasta(Number(id)))
  handle<[string], { itens: VideoDoLink[]; erro?: string }>(IPC.ancutLinkListar, (url) =>
    listarLink(String(url ?? ''), (e) => enviarAoAncut(IPC.ancutLinkEvento, e)),
  )
  handle<[PedidoDeDownload], VideoBaixado | { erro: string }>(IPC.ancutLinkBaixar, (pedido) =>
    baixarLink(pedido, (e) => enviarAoAncut(IPC.ancutLinkEvento, e)),
  )
  handle<[], null>(IPC.ancutLinkCancelar, async () => {
    cancelarDownload()
    return null
  })

  // ---------------------------------------------- o motor de cortes do Dangai (23/11)

  definirAvisoDoMotorRuntime((estado: EstadoDoMotorRuntime) => enviarAoAncut(IPC.ancutRuntimeMudou, estado))
  // net.fetch: a pilha de rede do Chromium respeita o proxy e os certificados do sistema.
  definirFetchDoMotorRuntime(((url, init) => net.fetch(url, init)) as FetchDoMotor)
  // Instalou, atualizou ou removeu: o proximo pedido procura o motor de novo.
  definirAoMudarORuntime(() => esquecerMotor())
  // Reinstalar com um corte rodando apagaria o venv debaixo dele.
  definirMotorEmUso(() => motorOcupado())
  handle<[], EstadoDoMotorRuntime>(IPC.ancutRuntimeEstado, () => estadoDoMotorRuntime())
  handle<[unknown], EstadoDoMotorRuntime>(IPC.ancutRuntimeInstalar, (pedido) => instalarMotorRuntime(pedidoDeInstalacaoSchema.parse(pedido ?? {})))
  handle<[], null>(IPC.ancutRuntimeCancelar, async () => {
    await cancelarMotorRuntime()
    return null
  })
  handle<[unknown], EstadoDoMotorRuntime>(IPC.ancutRuntimePasta, async (padrao) => {
    if (padrao === true) return usarPastaDoMotorRuntime(null)
    const janela = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Pasta do motor de cortes (~5 GB)',
      defaultPath: pastaDoRuntime().pasta,
      properties: ['openDirectory', 'createDirectory'],
    }
    const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    if (r.canceled || !r.filePaths[0]) return estadoDoMotorRuntime()
    return usarPastaDoMotorRuntime(r.filePaths[0])
  })
  handle<[], EstadoDoMotorRuntime>(IPC.ancutRuntimeRemover, () => removerMotorRuntime())
  handle<[], { config: ConfigDoMotor; caminho: string; ancutInstalado: boolean }>(IPC.ancutConfig, async () => ({
    config: { ...configDoMotor(), output_dir: pastaDeSaida() ?? undefined },
    caminho: caminhoDaConfig(),
    ancutInstalado: await ancutInstalado(),
  }))
  handle<[Partial<ConfigDoMotor>], ConfigDoMotor>(IPC.ancutGravarConfig, async (mudancas) => {
    const m = mudancas && typeof mudancas === 'object' ? mudancas : {}
    // So os campos que a tela muda: as chaves de IA e o resto do AnCut ficam como estao.
    const permitidos: (keyof ConfigDoMotor)[] = [
      'output_dir',
      'default_threshold',
      'argmax_margin',
      'min_shots_per_character',
      'use_danbooru',
      'render_export_mode',
      'pular_capitulos',
    ]
    const limpo: Partial<ConfigDoMotor> = {}
    for (const k of permitidos) if (k in m) (limpo as Record<string, unknown>)[k] = (m as Record<string, unknown>)[k]
    return gravarConfigDoMotor(limpo)
  })
  // ---------------------------------------------- o batismo e o organizar (23/11)

  const clipesDe = (v: unknown): string[] => (Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string') : [])
  handle<[RespostaDoBatismo], boolean>(IPC.ancutResponderBatismo, async (r) =>
    responderBatismo({ nomes: r?.nomes ?? {}, removidos: r?.removidos ?? {} }),
  )
  handle<[string], EpisodioNoAncut | null>(IPC.ancutEpisodio, (clipe) => episodioDoAncut(String(clipe)))
  handle<[string], string[]>(IPC.ancutAnimesVizinhos, async (clipe) => animesVizinhos(String(clipe)))
  handle<[string, string, boolean], PlanoDeJuntarAnimes>(IPC.ancutJuntarAnimes, (clipe, destino, aplicar) =>
    juntarAnimes(String(clipe), String(destino), aplicar === true),
  )
  handle<[readonly string[], number, boolean], PlanoDeRenomear>(IPC.ancutTemporada, (clipes, temporada, aplicar) =>
    mudarTemporada(clipesDe(clipes), Number(temporada) || 1, aplicar === true),
  )
  handle<[readonly string[], boolean], PlanoDeRenomear>(IPC.ancutParaBroll, (clipes, aplicar) => passarParaBroll(clipesDe(clipes), aplicar === true))
  handle<[string, number], EpisodioNoAncut | null>(IPC.ancutTirarPersonagem, (clipe, id) => tirarPersonagem(String(clipe), Number(id)))
  handle<[string], FimDoReforco>(IPC.ancutReforcar, (clipe) => reforcar(String(clipe), (e) => enviarAoAncut(IPC.ancutOrganizarEvento, e)))
  handle<[readonly string[]], FimDaRepescagem>(IPC.ancutRepescar, (clipes) => repescar(clipesDe(clipes), (e) => enviarAoAncut(IPC.ancutOrganizarEvento, e)))

  // ---------------------------------------------------------- o acervo (25/11)

  const numeros = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : [])
  handle<[], Acervo>(IPC.acervoLer, () => acervo())
  handle<[], PersonagemDoAcervo[]>(IPC.acervoPersonagens, () => personagensDoAcervo())
  handle<[readonly number[], string | undefined], CenaDoAcervo[]>(IPC.acervoCenasDoPersonagem, (ids, anime) =>
    cenasDoPersonagem(numeros(ids), typeof anime === 'string' ? anime : undefined),
  )
  handle<[number], { personagens: PersonagemDoEpisodioAberto[]; cenas: number; semNinguem: number; video: string; videoExiste: boolean }>(
    IPC.acervoEpisodio,
    (id) => personagensDoEpisodio(Number(id)),
  )
  handle<[number, string, number], CenaDoAcervo[]>(IPC.acervoCenasDoEpisodio, (id, pasta, personagemId) =>
    cenasDoEpisodio(Number(id), String(pasta ?? ''), Number(personagemId)),
  )
  handle<[readonly number[], number, boolean], number>(IPC.acervoMarcar, (ids, personagemId, remover) => marcarCenas(numeros(ids), Number(personagemId), remover === true))
  handle<[readonly number[], string], number>(IPC.acervoMarcarComNome, (ids, nome) => marcarCenasComNome(numeros(ids), String(nome ?? '')))
  handle<[readonly { episodioId: number; cenaIds: number[] }[]], number>(IPC.acervoLixeira, (grupos) =>
    lixeiraDasCenas(
      Array.isArray(grupos)
        ? grupos.flatMap((g) => (g && typeof g === 'object' ? [{ episodioId: Number(g.episodioId), cenaIds: numeros(g.cenaIds) }] : []))
        : [],
    ),
  )
  handle<[{ ids: number[]; anime: string }, { id: number }], { cenas: number; episodios: number }>(IPC.acervoJuntarPersonagem, (de, para) => {
    const origem = { ids: numeros(de?.ids), anime: String(de?.anime ?? '') }
    if (origem.ids.length === 0 || !origem.anime) throw new Error('Escolha o personagem que vai sair.')
    const id = Number(para?.id)
    if (!Number.isInteger(id) || id <= 0) throw new Error('Escolha o personagem que fica.')
    return juntarPersonagem(origem, { id }, (feitos, total) => enviarAoAncut(IPC.acervoEvento, { tipo: 'juntar', feitos, total }))
  })
  handle<[readonly number[], string], ResultadoDoPacote | null>(IPC.acervoExportarElenco, async (ids, nome) => {
    const janela = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const seguro = String(nome || 'anime').replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'anime'
    const opcoes: Electron.SaveDialogOptions = {
      title: 'Exportar o elenco',
      defaultPath: join(app.getPath('desktop'), `${seguro} - personagens AnCut.zip`),
      filters: [{ name: 'Pacote de personagens do AnCut', extensions: ['zip'] }],
    }
    const r = janela ? await dialog.showSaveDialog(janela, opcoes) : await dialog.showSaveDialog(opcoes)
    if (r.canceled || !r.filePath) return null
    return exportarElenco(r.filePath, numeros(ids), String(nome ?? ''))
  })
  handle<[], string | null>(IPC.acervoEscolherPacote, async () => {
    const janela = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Importar um elenco',
      properties: ['openFile'],
      filters: [{ name: 'Pacote de personagens do AnCut', extensions: ['zip'] }],
    }
    const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    return r.canceled || !r.filePaths[0] ? null : r.filePaths[0]
  })
  handle<[string], InfoDoPacote>(IPC.acervoLerPacote, async (arquivo) => {
    if (!pacoteValido(String(arquivo ?? ''))) throw new Error('Esse arquivo não é um pacote de elenco (.zip).')
    return lerPacote(String(arquivo))
  })
  handle<[string, string], ResultadoDoPacote>(IPC.acervoImportarPacote, async (arquivo, titulo) => {
    if (!pacoteValido(String(arquivo ?? ''))) throw new Error('Esse arquivo não é um pacote de elenco (.zip).')
    if (!String(titulo ?? '').trim()) throw new Error('Escolha a qual anime ligar o elenco.')
    return importarPacote(String(arquivo), String(titulo))
  })

  handle<[], string | null>(IPC.ancutEscolherSaida, async () => {
    const janela = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Onde guardar as cenas cortadas (a pasta dos animes)',
      defaultPath: pastaDeSaida() ?? app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
    }
    const r = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    if (r.canceled || !r.filePaths[0]) return null
    gravarConfigDoMotor({ output_dir: r.filePaths[0] })
    return r.filePaths[0]
  })

  handle<[string | undefined], string | null>(IPC.upscaleVideoPronto, async (caminhoDado) => {
    if (!upscaleReady()) {
      throw new Error('O modelo de upscale não veio com esta instalação do app.')
    }
    /*
     * O video solto em cima do botao vem pronto; sem ele, o dialogo. O que
     * chega da janela e conferido: precisa ser um video que existe.
     */
    let entrada: string | undefined
    if (caminhoDado !== undefined) {
      if (typeof caminhoDado !== 'string' || classifyFile(caminhoDado) !== 'video' || !existsSync(caminhoDado)) {
        throw new Error('Esse arquivo não é um vídeo que dê para melhorar.')
      }
      entrada = caminhoDado
    } else {
      const escolha = await dialog.showOpenDialog({
        title: 'Escolher o vídeo para melhorar',
        properties: ['openFile'],
        filters: [{ name: 'Vídeo', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v'] }],
      })
      entrada = escolha.canceled ? undefined : escolha.filePaths[0]
    }
    if (!entrada) return null

    const base = entrada.slice(0, entrada.length - extname(entrada).length)
    let destino = `${base}-upscale.mp4`
    for (let n = 2; existsSync(destino); n++) destino = `${base}-upscale-${n}.mp4`

    const nome = basename(entrada)
    const avisar = (feitos: number, total: number): void => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send(IPC.videoProntoProgress, { feitos, total, nome })
      }
    }
    avisar(0, 1)
    try {
      await ampliarVideoPronto(entrada, destino, avisar)
    } catch (erro) {
      if (erro instanceof UpscaleCancelado) return null
      throw erro
    }
    return destino
  })

  handle<[ImageAsset, boolean], ImageAsset>(IPC.inverterClipe, async (asset, invertido) => {
    if (!existsSync(asset.path)) {
      throw new Error(`Esse clipe não está mais no disco: ${basename(asset.path)}`)
    }
    return inverterAsset(asset, invertido)
  })

  handle<[ImageAsset, boolean], ImageAsset>(IPC.imagemInteira, async (asset, inteira) => {
    if (!existsSync(asset.path)) {
      throw new Error(`Essa imagem não está mais no disco: ${basename(asset.path)}`)
    }
    return alternarInteira(asset, inteira)
  })

  handle<[string], null>(IPC.revealFile, async (path) => {
    shell.showItemInFolder(path)
    return null
  })

  handle<[AnalyzeArgs], AnalysisResult>(IPC.analyze, (args) =>
    analyze(args, broadcastAnalyze, publish),
  )

  // ------------------------------------------------------------------ projeto

  // null de volta = o usuario fechou o dialogo. Cancelar nao e falha, entao nao
  // vira { ok: false } nem mensagem vermelha na barra.
  handle<[SaveProjectArgs], string | null>(
    IPC.saveProject,
    async ({ path, file, suggestedName }) => {
      let alvo = path

      /*
       * Um .anirecap (o projeto do AniRecap Studio) nunca e regravado daqui: o
       * Studio ainda abre esse arquivo, e este app pode gravar coisa que ele
       * nao entende. O "Salvar" vira "Salvar como", sugerindo um .dangai com
       * o mesmo nome, na mesma pasta.
       */
      const doStudio = alvo !== null && ehProjetoDoStudio(alvo)
      if (!alvo || doStudio) {
        const result = await dialog.showSaveDialog({
          title: 'Salvar projeto',
          // Projeto novo nasce na pasta dos projetos (ver pastaDosProjetos).
          defaultPath:
            doStudio && alvo
              ? `${semExtensaoDeProjeto(alvo)}.${PROJECT_EXTENSION}`
              : join(pastaDosProjetos(getSettings().pastaDeProjetos), `${suggestedName}.${PROJECT_EXTENSION}`),
          filters: [{ name: 'Projeto do Dangai', extensions: [PROJECT_EXTENSION] }],
        })
        if (result.canceled || !result.filePath) return null
        alvo = result.filePath
      }

      saveProjectFile(alvo, file)
      // O "Do meu jeito" aprende com o que ele acabou de salvar.
      aprenderDoProjeto(alvo, file)
      // O projeto salvo passa a ser a verdade; o autosave existia so para cobrir
      // o intervalo ate aqui.
      clearAutosave()
      return alvo
    },
  )

  handle<[string | null], OpenedProject | null>(IPC.openProject, async (path) => {
    let alvo = path

    if (!alvo) {
      const result = await dialog.showOpenDialog({
        title: 'Abrir projeto',
        defaultPath: pastaDosProjetos(getSettings().pastaDeProjetos),
        properties: ['openFile'],
        filters: [{ name: 'Projeto do Dangai', extensions: [...PROJECT_EXTENSIONS_ABRIR] }],
      })
      if (result.canceled || result.filePaths.length === 0) return null
      alvo = result.filePaths[0]!
    }

    const aberto = await openProjectFile(alvo)
    if (aberto?.path) aprenderDoProjeto(aberto.path, aberto.file)
    return aberto
  })

  handle<[], PerfilDoMeuJeito>(IPC.perfilDoMeuJeito, async () => perfilDoMeuJeito())
  handle<[], SerieDoManga[]>(IPC.seriesDosMangas, async () => seriesDosMangas())
  handle<[{ titulo: string; texto: string }], null>(IPC.aprenderResumo, async (exemplo) => {
    aprenderResumo(exemplo)
    return null
  })
  handle<[], RoteiroDeMangaGuardado[]>(IPC.roteirosDeManga, async () => roteirosDeManga())
  handle<[RoteiroDeMangaGuardado], null>(IPC.guardarRoteiroDeManga, async (roteiro) => {
    guardarRoteiroDeManga(roteiro)
    return null
  })
  handle<[{ dirs: string[]; texto: string }], ResumoNoProjeto>(IPC.casarRoteiroComOsQuadrinhos, (pedido) =>
    casarRoteiroComOsQuadrinhos(pedido.dirs, pedido.texto, publish, (mensagem) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDoResumo, mensagem)
    }),
  )
  handle<[string[]], string[]>(IPC.miniaturasDoResumo, async (arquivos) => arquivos.map((a) => (existsSync(a) ? publish(a) : '')))
  handle<[PedidoDoResumo], ResumoDoManga>(IPC.escreverResumoDoManga, (pedido) =>
    escreverResumoDoManga(pedido, publish, (mensagem) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDoResumo, mensagem)
    }),
  )

  handle<[ProjectFile, string | null], null>(
    IPC.autosaveProject,
    async (file, projectPath) => {
      writeAutosave(file, projectPath)
      return null
    },
  )

  handle<[], OpenedProject | null>(IPC.readAutosave, async () => readAutosave())

  handle<[], null>(IPC.clearAutosave, async () => {
    clearAutosave()
    return null
  })

  handle<[], string>(IPC.pastaDosProjetos, async () => pastaDosProjetos(getSettings().pastaDeProjetos))
  handle<[], null>(IPC.abrirPastaDosProjetos, async () => {
    const erro = await shell.openPath(pastaDosProjetos(getSettings().pastaDeProjetos))
    if (erro) throw new Error(erro)
    return null
  })

  // Soltou a narracao, deu o nome: o projeto ja nasce salvo na pasta dos projetos.
  handle<[string, ProjectFile], string>(IPC.criarProjeto, async (nome, file) => {
    const alvo = criarProjetoNaPasta(pastaDosProjetos(getSettings().pastaDeProjetos), nome, file)
    clearAutosave()
    return alvo
  })

  /*
   * O AUTO SAVE: no proprio arquivo. Sem o "Do meu jeito" (ele aprende no
   * Ctrl+S e ao abrir, nao a cada 1,2 s de edicao). Nao gravou (perda grande)?
   * O estado vai para a copia de seguranca, como antes.
   */
  handle<[string, ProjectFile], boolean>(IPC.gravarProjeto, async (path, file) => {
    if (gravarProjetoSozinho(path, file)) {
      clearAutosave()
      return true
    }
    writeAutosave(file, path)
    return false
  })

  /*
   * DEPOIS DO RENDER: "exclui esse cache mantendo so o projeto salvo". O trabalho
   * da etapa de audio e as copias de escuta da gravacao crua (a narracao agora e
   * a pronta). O que o preview esta tocando (`emUso`) nao e tocado.
   */
  handle<[EdicaoDeAudio | null, string[]], number>(IPC.limparDepoisDoRender, async (edicao, emUso) => {
    if (!edicao) return 0
    let liberado = limparTrabalhoDaEdicao(edicao)
    const tocando = new Set(emUso.map((p) => p.toLowerCase()))
    for (const caminho of [edicao.bruto, ...edicao.correcoes.map((c) => c.caminho)]) {
      if (!tocando.has(caminho.toLowerCase())) liberado += esquecerEscuta(caminho)
    }
    return liberado
  })

  // A chave e o provedor (Gemini ou Anthropic) vem das configuracoes, pelo llm.ts.
  handle<[string], Metadata>(IPC.generateMetadata, async (texto) => {
    if (!iaDisponivel()) {
      throw new Error(
        'Sem chave de IA. Abra as configurações (Ctrl+,) e cole a do Gemini (grátis) ou a da Anthropic para gerar os textos.',
      )
    }
    return generateMetadata({ texto })
  })

  // A chave digitada vem do renderer; a salva fica aqui e nunca vai para la.
  handle<[string | null], TesteDoGemini>(IPC.testarGemini, async (chave) => {
    const settings = getSettings()
    const usada = (typeof chave === 'string' ? chave.trim() : '') || settings.geminiApiKey
    if (!usada) {
      throw new Error('Cole a chave do Gemini antes de testar. Ela sai de graca em aistudio.google.com/apikey.')
    }
    return testarGemini(usada, settings.geminiModelo)
  })

  handle<[string], null>(IPC.copyText, async (text) => {
    clipboard.writeText(text)
    return null
  })

  handle<[], ComponenteDoDangai[]>(IPC.componentesDoDangai, async () => componentesDoDangai())

  handle<[], ComponenteDoDangai[]>(IPC.prepararDangai, async () =>
    prepararDangai((p) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.prepararProgresso, p)
    }),
  )

  // ---------------------------------------------------------- etapa de audio

  const progressoDaEdicao = (mensagem: string): void => {
    for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDaEdicao, mensagem)
  }
  handle<[EdicaoDeAudio, boolean], AudioEditado>(IPC.renderizarEdicao, (edicao, efeitos) =>
    renderizarEdicao(edicao, efeitos, progressoDaEdicao),
  )
  handle<[EdicaoDeAudio, boolean], Record<string, OndaDaGravacao>>(IPC.ondaDaEdicao, (edicao, efeitos) =>
    ondaDaEdicao(edicao, efeitos, progressoDaEdicao),
  )
  handle<[EdicaoDeAudio, OpcoesDosSilencios], { de: number; ate: number; fonte: string }[]>(IPC.silenciosDaGravacao, (edicao, opcoes) =>
    silenciosDaGravacao(edicao, opcoes, progressoDaEdicao),
  )
  handle<[EdicaoDeAudio], string>(IPC.concluirEdicao, (edicao) => concluirEdicao(edicao, progressoDaEdicao))
  handle<[EdicaoDeAudio], string | null>(IPC.exportarEdicao, async (edicao) => {
    const nome = basename(edicao.bruto, extname(edicao.bruto))
    const r = await dialog.showSaveDialog({
      title: 'Exportar o áudio editado',
      defaultPath: join(dirname(edicao.bruto), `${nome} (editado).wav`),
      filters: [
        { name: 'WAV (sem perda)', extensions: ['wav'] },
        { name: 'MP3 (320 kbps)', extensions: ['mp3'] },
      ],
    })
    if (r.canceled || !r.filePath) return null
    return exportarEdicao(edicao, r.filePath, progressoDaEdicao)
  })
  // (15/12) O rosto dele: o video anda com os cortes do som (services/rosto.ts).
  handle(IPC.videoDaGravacao, (caminho: string, som: string | null) => videoDaGravacao(caminho, som))
  handle<[string], string>(IPC.copiaLeveDoRosto, (caminho) =>
    copiaLeveDoRosto(caminho, (fracao) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDoRosto, { caminho, fracao })
    }),
  )
  handle<[string], string>(IPC.originalDoRosto, async (caminho) => {
    if (!existsSync(caminho)) throw new Error(`Não achei o vídeo: "${basename(caminho)}".`)
    return publish(caminho)
  })
  avisarPreparos((p) => {
    for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.preparoDeClipe, p)
  })
  handle<[EdicaoDeAudio, number, number, RostoDoProjeto | null], RostoDoProjeto | null>(IPC.gravarRosto, (edicao, duracao, aspecto, anterior) =>
    gravarRosto(edicao, duracao, aspecto, anterior, progressoDaEdicao),
  )
  handle<[RostoDoProjeto, number], RostoDoProjeto['enquadramento'] | null>(IPC.enquadrarRosto, (rosto, aspecto) => enquadrarRostoSozinho(rosto, aspecto))
  handle<[string, string | null], { url: string; caminho: string } | null>(IPC.abrirRosto, async (caminho, narracao) => abrirRosto(caminho, narracao))
  // (2.25) As cenas de anime (services/cena-de-anime.ts).
  handle<[string, number, boolean], CenaDeAnimePronta>(IPC.prepararCenaDeAnime, (origem, instante, recortar) => prepararCenaDeAnime(origem, instante, recortar))
  handle<[ImagemDoAnime], CenaDeAnimePronta>(IPC.abrirCenaDeAnime, (imagem) => abrirCenaDeAnime(imagem))
  handle<[Parameters<typeof fundoSemPersonagem>[0]], FundoPronto>(IPC.fundoSemPersonagem, (imagem) => fundoSemPersonagem(imagem))
  handle<[string, number, boolean], CamadasProntas | null>(IPC.camadasDoParallax, (origem, instante, deitado) => camadasDoParallax(origem, instante, deitado))
  handle<[readonly string[]], DesenhoNoDisco[]>(IPC.lerDesenhos, async (pastas) => lerDesenhos(pastas))
  handle<[string], ReceitaAberta>(IPC.abrirDesenho, async (receita) => abrirReceita(receita))
  handle<[string], string>(IPC.lerCodigoDoDesenho, async (codigo) => lerCodigo(codigo))
  handle<[PedidoDeFotos], FotosDoDesenho>(IPC.fotosDoDesenho, (pedido) => fotosDoDesenho(pedido))
  handle<[PedidoDeGravacao], DesenhoGravado>(IPC.gravarDesenho, (pedido) =>
    gravarDesenho(pedido, (p) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDoDesenho, p)
    }),
  )
  handle<[], null>(IPC.cancelarDesenho, async () => {
    cancelarDesenho()
    return null
  })
  handle<[], string | null>(IPC.letraJaponesa, () => abrirLetraJaponesa())
  handle<[readonly PedidoDeQuadro[]], (QuadroVisto | null)[]>(IPC.quadrosParaConferir, (pedidos) => quadrosParaConferir(pedidos))
  handle<[readonly PedidoDePlano[]], (PlanoDaCena | null)[]>(IPC.planosDasCenas, (pedidos) => planosDasCenas(pedidos))
  handle<[], EstadoDoRecorte>(IPC.estadoDoRecorte, async () => estadoDoRecorte())
  handle<[], void>(IPC.baixarRecorte, () => {
    let ultimo = -1
    return baixarRecorte((f) => {
      const pct = Math.floor(f * 100)
      if (pct === ultimo) return
      ultimo = pct
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.progressoDoRecorte, f)
    })
  })
  handle<[], PluginInstalado[]>(IPC.listarPlugins, async () => {
    await prepararPlugins(progressoDaEdicao)
    return listarPlugins()
  })
  handle<[string, string | null], DescricaoDoPlugin>(IPC.descreverPlugin, async (caminho, estado) => {
    await prepararPlugins(progressoDaEdicao)
    return descreverPlugin(caminho, estado)
  })
  handle<[string, string | null, string], DescricaoDoPlugin>(IPC.janelaDoPlugin, async (caminho, estado, titulo) => {
    await prepararPlugins(progressoDaEdicao)
    return janelaDoPlugin(caminho, estado, titulo, (parametros) => {
      for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send(IPC.pluginAoVivo, { caminho, parametros })
    })
  })
  handle<[], null>(IPC.fecharJanelasDosPlugins, async () => {
    fecharJanelasDosPlugins()
    return null
  })

  handle<[Record<string, string>], null>(IPC.copiarRelatorio, async (tela) => {
    clipboard.writeText(textoDoRelatorio(tela))
    return null
  })

  handle<[], PublicSettings>(IPC.getSettings, async () => getSettingsForRenderer())

  handle<[SettingsPatch], PublicSettings>(IPC.saveSettings, async (patch) => {
    saveSettings(patch)
    return getSettingsForRenderer()
  })
}

/**
 * Tira o GRIFO de markdown do roteiro, sem tocar no texto.
 *
 * Ele escreve o roteiro com destaque (`**todas as mortes dele.**`) para saber o
 * que enfatizar ao gravar, e a TTS nunca leu os asteriscos -- sao anotacao
 * dele, nao fala.
 *
 * Deixar passar quebrava tres coisas de uma vez, e a primeira em silencio:
 * `dele.**` nao termina em ponto, entao a frase NAO FECHAVA e emendava na
 * seguinte. No roteiro de Re:Zero dele isso virou um bloco de 10,5 segundos
 * com tres frases dentro. Alem disso a legenda sairia com `**todas` queimado
 * no video, e o alinhamento tentaria casar `**todas` com o `todas` que o
 * Whisper ouviu.
 *
 * So os marcadores que envolvem palavra -- asterisco, til e crase. O sublinhado
 * fica de fora de proposito: ele aparece em nome de arquivo e de episodio, e
 * tirar seria estragar texto de verdade para consertar um grifo que ele quase
 * nunca usa.
 */
function semGrifo(texto: string): string {
  return texto.replace(/[*~`]/g, '')
}

/**
 * O relatorio para o suporte, com o que importa das configuracoes -- nunca as
 * chaves, so se existem. Tambem usado pela janela de erro do main.
 */
export function textoDoRelatorio(tela: Record<string, string>): string {
  const s = getSettings()
  const temChave = [s.geminiApiKey ? 'gemini' : null, s.anthropicApiKey ? 'anthropic' : null].filter(Boolean)
  return montarRelatorio({
    versao: app.getVersion(),
    modulos: Object.entries(s.modulosLigados).filter(([, ligado]) => ligado).map(([id]) => id),
    configuracoes: {
      ia: `${s.iaProvedor} (chaves: ${temChave.length > 0 ? temChave.join(', ') : 'nenhuma'})`,
      whisper: s.whisperModel,
      biblioteca: s.libraryDir ? 'configurada' : 'não configurada',
    },
    tela,
  })
}

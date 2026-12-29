import type {
  AnalysisResult,
  AudioAnalysis,
  ImageAsset,
  Metadata,
  RegrasDaLegenda,
  RenderProgress,
  RenderProps,
  Transcript,
  VarianteDaFonte,
} from './contract'
import type { PontoDeGanho } from './ducking'
import type {
  CenaNoAncut,
  ConfigDoMotor,
  EpisodioNoAncut,
  EventoDeOrganizar,
  EventoDoCorte,
  FimDaRepescagem,
  FimDoReforco,
  PlanoDeJuntarAnimes,
  PlanoDeRenomear,
  RespostaDoBatismo,
  EventoDoDownload,
  MotorDoAncut,
  JaCortado,
  NomeLido,
  PedidoDeCorte,
  PedidoDeDownload,
  PlanoDeApagarEpisodio,
  VideoBaixado,
  VideoDoLink,
} from './ancut'
import type { EstadoDoMotorRuntime, PedidoDeInstalacao } from './runtime-do-motor'
import type { Acervo, CenaDoAcervo, InfoDoPacote, PersonagemDoAcervo, PersonagemDoEpisodioAberto, ResultadoDoPacote } from './acervo'
import type { MedidaDoSom } from './loudness'
import type { OpenedProject, ProjectFile } from './project-file'
import type { ModuloPublico } from './modulos'
import type { PontesDosModulos } from '../modulos/registro.preload'

/**
 * Valores de runtime que o preload precisa, sem dependencias.
 *
 * Isto vive separado de contract.ts de proposito: contract.ts importa zod, e
 * qualquer valor importado dele arrasta zod para dentro do bundle. O preload
 * roda antes de cada pagina carregar, entao ele fica pequeno.
 */

/**
 * Todo handler de IPC devolve isto. Erro nunca vira excecao atravessando a
 * ponte: vira um valor com mensagem pronta para a interface. A copy do erro
 * explica o que aconteceu e como resolver -- nunca pede desculpa.
 */

/** Uma familia de fonte instalada no PC: a URL de cada estilo que ela tem. */
export interface FamiliaDeFonteDoPc {
  familia: string
  variantes: Partial<Record<VarianteDaFonte, string>>
}

export type IpcResult<T> = { ok: true; value: T } | { ok: false; error: string }

/** Canais de IPC, centralizados para nao existir string solta nos dois lados. */
export const IPC = {
  analyzeAudio: 'audio:analyze',
  ondaDetalhada: 'audio:onda-detalhada',
  medirSom: 'som:medir',
  importImages: 'images:import',
  encostarNoSom: 'captions:encostar',
  expandDrop: 'drop:expand',
  reframeImage: 'images:reframe',
  montagemDaInteira: 'images:montagem-da-inteira',
  readScript: 'script:read',
  listSfx: 'sfx:list',
  somPronto: 'sfx:som-pronto',
  listFontes: 'fontes:list',
  /** (26/11) As familias de fonte instaladas no Windows, para a legenda. */
  fontesDoPc: 'fontes:pc',
  /** (02/12) A narracao com um silencio no meio: a pausa para o meme. */
  narracaoComPausa: 'audio:narracao-com-pausa',
  continuacaoDaCena: 'cena-fala:continuacao',
  montarCenaQueFala: 'cena-fala:montar',
  upscaleAssets: 'upscale:assets',
  upscaleVideoPronto: 'upscale:video-pronto',
  /** (16/11) Juntar projetos de ~30 s num video de 60 s+ (ver shared/juntar-projetos.ts). */
  juntarProjetos: 'projeto:juntar',
  prepararFraseDeLigacao: 'projeto:frase-de-ligacao',
  resumoDoProjeto: 'projeto:resumo',
  escolherProjetos: 'projeto:escolher-varios',
  /** (20/11) O AnCut dentro do Dangai (ver shared/ancut.ts e electron/services/ancut). */
  ancutMotor: 'ancut:motor',
  ancutLerNome: 'ancut:ler-nome',
  ancutPastaDoAnime: 'ancut:pasta-do-anime',
  ancutJaCortado: 'ancut:ja-cortado',
  ancutEscolherVideos: 'ancut:escolher-videos',
  ancutCortar: 'ancut:cortar',
  ancutCancelar: 'ancut:cancelar',
  ancutEvento: 'ancut:evento',
  ancutCena: 'ancut:cena',
  ancutLixeira: 'ancut:lixeira',
  ancutMarcar: 'ancut:marcar',
  ancutNovoPersonagem: 'ancut:novo-personagem',
  ancutApagarEpisodio: 'ancut:apagar-episodio',
  ancutEsquecerSemPasta: 'ancut:esquecer-sem-pasta',
  ancutLinkListar: 'ancut:link-listar',
  ancutLinkBaixar: 'ancut:link-baixar',
  ancutLinkCancelar: 'ancut:link-cancelar',
  ancutLinkEvento: 'ancut:link-evento',
  /** (23/11) O motor de cortes do proprio Dangai: baixar, continuar, remover (electron/services/ancut/runtime). */
  ancutRuntimeEstado: 'ancut:runtime-estado',
  ancutRuntimeInstalar: 'ancut:runtime-instalar',
  ancutRuntimeCancelar: 'ancut:runtime-cancelar',
  ancutRuntimePasta: 'ancut:runtime-pasta',
  ancutRuntimeRemover: 'ancut:runtime-remover',
  ancutRuntimeMudou: 'ancut:runtime-mudou',
  /** As configuracoes do motor (o config.json do AnCut): pasta de saida, sensibilidade. */
  ancutConfig: 'ancut:config',
  ancutGravarConfig: 'ancut:gravar-config',
  ancutEscolherSaida: 'ancut:escolher-saida',
  /** (23/11) O batismo (Modo Descoberta) e o organizar da Biblioteca (electron/services/ancut/organizar.ts). */
  ancutResponderBatismo: 'ancut:responder-batismo',
  ancutEpisodio: 'ancut:episodio',
  ancutAnimesVizinhos: 'ancut:animes-vizinhos',
  ancutJuntarAnimes: 'ancut:juntar-animes',
  ancutTemporada: 'ancut:temporada',
  ancutParaBroll: 'ancut:para-broll',
  ancutTirarPersonagem: 'ancut:tirar-personagem',
  ancutReforcar: 'ancut:reforcar',
  ancutRepescar: 'ancut:repescar',
  ancutOrganizarEvento: 'ancut:organizar-evento',
  /** (25/11) O Acervo: a Biblioteca do AnCut no Dangai (electron/services/ancut/acervo.ts). */
  acervoLer: 'acervo:ler',
  acervoPersonagens: 'acervo:personagens',
  acervoCenasDoPersonagem: 'acervo:cenas-do-personagem',
  acervoEpisodio: 'acervo:episodio',
  acervoCenasDoEpisodio: 'acervo:cenas-do-episodio',
  acervoMarcar: 'acervo:marcar',
  acervoMarcarComNome: 'acervo:marcar-com-nome',
  acervoLixeira: 'acervo:lixeira',
  acervoJuntarPersonagem: 'acervo:juntar-personagem',
  acervoExportarElenco: 'acervo:exportar-elenco',
  acervoEscolherPacote: 'acervo:escolher-pacote',
  acervoLerPacote: 'acervo:ler-pacote',
  acervoImportarPacote: 'acervo:importar-pacote',
  acervoEvento: 'acervo:evento',
  videoProntoProgress: 'upscale:video-pronto-progress',
  cancelarUpscale: 'upscale:cancel',
  inverterClipe: 'assets:inverter',
  imagemInteira: 'assets:inteira',
  openFontesDir: 'fontes:open',
  openSfxDir: 'sfx:open',
  pickFiles: 'dialog:pick-files',
  pickMusic: 'dialog:pick-music',
  loadMusic: 'music:load',
  generateMetadata: 'metadata:generate',
  testarGemini: 'ia:testar-gemini',
  copyText: 'clipboard:write',
  copiarRelatorio: 'app:copiar-relatorio',
  componentesDoDangai: 'preparar:estado',
  prepararDangai: 'preparar:baixar',
  prepararProgresso: 'preparar:progresso',
  // A etapa de audio (shared/edicao-de-audio.ts).
  renderizarEdicao: 'audio-edicao:renderizar',
  ondaDaEdicao: 'audio-edicao:onda',
  silenciosDaGravacao: 'audio-edicao:silencios',
  concluirEdicao: 'audio-edicao:concluir',
  exportarEdicao: 'audio-edicao:exportar',
  // (15/12) O rosto dele no video (shared/rosto.ts).
  videoDaGravacao: 'rosto:video-da-gravacao',
  copiaLeveDoRosto: 'rosto:copia-leve',
  progressoDoRosto: 'rosto:progresso',
  preparoDeClipe: 'clipe:preparo',
  originalDoRosto: 'rosto:original',
  gravarRosto: 'rosto:gravar',
  enquadrarRosto: 'rosto:enquadrar',
  abrirRosto: 'rosto:abrir',
  // (2.25) As cenas de anime (shared/anime.ts).
  prepararCenaDeAnime: 'anime:preparar',
  abrirCenaDeAnime: 'anime:abrir',
  letraJaponesa: 'anime:letra-japonesa',
  /** (2.33) A cena parada sem o personagem (electron/services/pecas.ts). */
  fundoSemPersonagem: 'anime:fundo',
  /** (2.33) O personagem e o fundo, no tamanho da tela (shared/parallax.ts). */
  camadasDoParallax: 'anime:camadas',
  /** (2.33) Os desenhos animados gravados pelo Dangai (shared/desenho.ts). */
  lerDesenhos: 'desenho:ler',
  abrirDesenho: 'desenho:abrir',
  lerCodigoDoDesenho: 'desenho:codigo',
  fotosDoDesenho: 'desenho:fotos',
  gravarDesenho: 'desenho:gravar',
  cancelarDesenho: 'desenho:cancelar',
  progressoDoDesenho: 'desenho:progresso',
  /** O plano (close, meio, aberto) e a barra preta das cenas da Biblioteca. */
  planosDasCenas: 'biblioteca:planos',
  /** (2.30) O Conferir: um quadro de cada cena, com as cabecas e a barra preta. */
  quadrosParaConferir: 'conferir:quadros',
  estadoDoRecorte: 'anime:estado-do-recorte',
  baixarRecorte: 'anime:baixar-recorte',
  progressoDoRecorte: 'anime:progresso-do-recorte',
  pluginAoVivo: 'audio-edicao:plugin-ao-vivo',
  listarPlugins: 'audio-edicao:plugins',
  descreverPlugin: 'audio-edicao:descrever-plugin',
  janelaDoPlugin: 'audio-edicao:janela-do-plugin',
  fecharJanelasDosPlugins: 'audio-edicao:fechar-janelas-dos-plugins',
  /** main -> renderer: o que a etapa de audio esta fazendo agora. */
  progressoDaEdicao: 'audio-edicao:progresso',
  perfilDoMeuJeito: 'meu-jeito:perfil',
  // O resumo de manga (shared/resumo-de-manga.ts).
  seriesDosMangas: 'resumo-de-manga:series',
  escreverResumoDoManga: 'resumo-de-manga:escrever',
  miniaturasDoResumo: 'resumo-de-manga:miniaturas',
  aprenderResumo: 'resumo-de-manga:aprender',
  roteirosDeManga: 'resumo-de-manga:roteiros',
  guardarRoteiroDeManga: 'resumo-de-manga:guardar-roteiro',
  casarRoteiroComOsQuadrinhos: 'resumo-de-manga:casar',
  /** main -> renderer: o que o resumo de manga esta fazendo agora. */
  progressoDoResumo: 'resumo-de-manga:progresso',
  importImagesPulando: 'images:import-pulando',
  startRender: 'render:start',
  verPrevia: 'render:previa',
  cancelRender: 'render:cancel',
  cancelAnalyze: 'plan:cancel',
  faceAt: 'faces:at',
  trackBox: 'track:box',
  setFormato: 'formato:set',
  revealFile: 'shell:reveal',
  analyze: 'plan:analyze',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  saveProject: 'project:save',
  openProject: 'project:open',
  autosaveProject: 'project:autosave',
  readAutosave: 'project:autosave-read',
  clearAutosave: 'project:autosave-clear',
  pastaDosProjetos: 'project:folder',
  abrirPastaDosProjetos: 'project:folder-open',
  criarProjeto: 'project:create',
  gravarProjeto: 'project:write',
  limparDepoisDoRender: 'project:clean-after-render',
  /** main -> renderer, evento de progresso */
  renderProgress: 'render:progress',
  /** main -> renderer, texto de andamento da analise */
  analyzeProgress: 'plan:progress',
  /** main -> renderer, andamento da atualizacao do app */
  updateStatus: 'update:status',
  installUpdate: 'update:install',
  checkUpdate: 'update:check',
  appVersion: 'app:version',
  scanLibrary: 'library:scan',
  pickLibraryDir: 'library:pick-dir',
  libraryClipUrl: 'library:clip-url',
  libraryClipStrip: 'library:clip-strip',
  sincronizarLegendas: 'captions:sync',
  escolherPasta: 'dialog:pasta',
  exportarTexto: 'dialog:exportar-texto',
  importarTexto: 'dialog:importar-texto',
  prepararSobreposicao: 'timeline:sobreposicao',
  caixaDoConteudo: 'timeline:caixa-do-conteudo',
  listarPasta: 'bins:listar-pasta',
  existemArquivos: 'arquivos:existem',
  escolherVideo: 'dialog:escolher-video',
  mesclarClipes: 'biblioteca:mesclar',
  sondarVideo: 'video:sondar',
  readNicknames: 'nicknames:read',
  saveNicknames: 'nicknames:save',
  suggestNicknames: 'nicknames:suggest',
  scriptBlocks: 'automount:blocks',
  tagLibrary: 'tagger:run',
  readTags: 'tagger:read',
  describeLibrary: 'describe:run',
  readDescriptions: 'describe:read',
  stopDescribe: 'describe:stop',
  compararCenas: 'describe:comparar',
  readFavorites: 'favorites:read',
  toggleFavorite: 'favorites:toggle',
  /** main -> renderer, andamento da varredura da biblioteca */
  libraryProgress: 'library:progress',
} as const

export const AUDIO_EXTENSIONS = ['mp3', 'wav', 'm4a', 'aac', 'flac', 'ogg'] as const
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const
/** A copia de um clipe longo, sendo feita enquanto ele ja edita com o original. */
export interface PreparoDeClipe {
  /** O endereco que a janela esta usando no lugar (a `urlSource` provisoria e ele com "&inteiro"). */
  provisoria: string
  nome: string
  fracao: number
  pronto?: { url: string; urlSource: string }
  erro?: string
}

export const VIDEO_EXTENSIONS = ['mp4', 'mov', 'webm', 'mkv'] as const

export function classifyFile(
  fileName: string,
): 'audio' | 'image' | 'video' | 'subtitle' | 'script' | 'project' | 'unknown' {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  if ((AUDIO_EXTENSIONS as readonly string[]).includes(ext)) return 'audio'
  if ((IMAGE_EXTENSIONS as readonly string[]).includes(ext)) return 'image'
  if ((VIDEO_EXTENSIONS as readonly string[]).includes(ext)) return 'video'
  if (ext === 'srt') return 'subtitle'
  if (ext === 'txt' || ext === 'md') return 'script'
  // .anirecap: o projeto do AniRecap Studio, no mesmo formato.
  if (ext === 'dangai' || ext === 'anirecap') return 'project'
  return 'unknown'
}

/**
 * Print e clipe ocupam o MESMO lugar no app: a mesma lista, a mesma ordem, o
 * mesmo bloco. Quem decide quanto tempo cada um fica na tela continua sendo a
 * narracao.
 *
 * Por isso quase todo lugar que hoje pergunta "isso e imagem?" na verdade quer
 * perguntar "isso entra na esteira?" -- e essa e a pergunta certa.
 */
export function isVisual(fileName: string): boolean {
  const kind = classifyFile(fileName)
  return kind === 'image' || kind === 'video'
}

/** (2.33) Quadros avulsos do video, desenhados como no MP4 (electron/services/previa-do-video.ts). */
export interface PedidoDaPrevia {
  props: RenderProps
  quadros: readonly number[]
  durationInFrames: number
  /** 1 = o tamanho do MP4. */
  escala: number
}
export interface CamadasProntas {
  camadas: Camadas
}
/** (2.33) A cena parada sem o personagem. */
export interface FundoPronto {
  caminho: string
  url: string
}
export interface QuadroDaPrevia {
  quadro: number
  /** JPEG. */
  jpeg: Uint8Array
}

export interface StartRenderArgs {
  props: RenderProps
  audioPath: string
  durationInFrames: number
  /** Vazio quando o usuario mutou os SFX. */
  sfxCues: readonly {
    at: number
    sound: string
    /** Ganho em dB sobre o nivel padrao dos SFX. Ausente = 0. */
    gainDb?: number
    /** Quanto do som toca. Ausente = o arquivo inteiro. */
    durationSec?: number | null
  }[]
  /** Cama de musica, quando ha uma escolhida. */
  music: { path: string; gainDb: number } | null
  /** Os trechos das faixas de audio, ja com o pedaco que toca. */
  trilhas?: readonly {
    path: string
    at: number
    inicioSec: number
    duracaoSec: number
    gainDb: number
    fadeInSec: number
    fadeOutSec: number
    /**
     * Ducking: o envelope de ganho em TEMPO DO VIDEO, dB sobre gainDb, ja
     * recortado no trecho (trilhaParaMixar, shared/ducking.ts). Ausente = volume fixo.
     */
    envelope?: readonly PontoDeGanho[]
  }[]
}

/** Uma faixa de musica escolhida pelo usuario. */
export interface MusicPick {
  path: string
  fileName: string
  /** URL do servidor de midia local, para o preview conseguir tocar a faixa. */
  url: string
}

/** Uma parte do roteiro e o material que o usuario pos nela. */
export interface DropSection {
  name: string
  files: string[]
}

export interface DropExpansion {
  /** Material sem parte. E o caminho de sempre. */
  files: string[]
  /** Partes na ordem das pastas. Vazio quando ninguem soltou pasta. */
  sections: DropSection[]
}

/**
 * Uma cena da biblioteca de clipes -- a que o AnCut HUB ja cortou e identificou.
 *
 * O Dangai so LE essa pasta. Tudo aqui ja existia no disco antes dele: quem
 * corta a cena, acha o personagem e extrai o keyframe e o outro programa.
 */
/** Uma tira de quadros pronta para o cartao, ja publicada no servidor local. */
/**
 * O tempo de cada palavra, medido pelo alinhamento forcado. Mesma ordem das
 * palavras pedidas. `score` e a confianca media: abaixo de ~0,35 o texto nao e
 * o que se ouve neste audio.
 */
export interface LegendasSincronizadas {
  tempos: { start: number; end: number }[]
  score: number
}

/** Um arquivo de midia, como as Power Bins o listam. */
export interface ArquivoDaBin {
  path: string
  nome: string
  tipo: 'audio' | 'video' | 'image'
}

export interface TiraDaCena {
  url: string
  quadros: number
  colunas: number
  linhas: number
  /** Largura/altura da fonte. */
  aspecto: number
}

export interface LibraryClip {
  /** Caminho relativo a raiz. Estavel entre varreduras. */
  id: string
  /** Caminho absoluto do mp4, que e o que o importador do projeto recebe. */
  path: string
  /** Keyframe publicado no servidor local, para a grade desenhar. */
  thumbUrl: string
  /**
   * O mesmo keyframe como caminho de arquivo, para quem le do disco.
   *
   * Aponta para a miniatura de 320px que o Dangai guarda no perfil, e nao para
   * a da biblioteca -- e a que continua a mao no dia em que os clipes forem
   * para a nuvem.
   */
  thumbPath: string
  /**
   * O keyframe ORIGINAL do AnCut, em resolucao cheia. Vazio quando sumiu.
   *
   * O etiquetador prefere este quando existe: medido, ele e a miniatura
   * concordam em 84% das etiquetas, e o detalhe fino que so aparece aqui
   * (`cloud` num ceu) e justamente o que a busca por cenario quer.
   */
  keyframe: string
  /** A pasta da serie. E o que agrupa, porque e o nome que o usuario escolheu. */
  anime: string
  /**
   * O titulo que o AnCut gravou no shots.json. Serve de detalhe e de alvo de
   * busca -- nao de agrupador: ele varia por temporada e as vezes vem errado.
   */
  animeTitle: string
  season: number
  episode: number
  /** Numero da cena no episodio. "0164-0167" quando o usuario juntou cenas. */
  shot: string
  /** Segundo em que a cena comeca no episodio original. */
  start: number
  duration: number
  /** Vazio na maioria: quase dois tercos das cenas nao tem rosto identificado. */
  characters: string[]
  /**
   * Quadrinho (ou pagina) de MANGA, e nao cena do AnCut. Ver
   * electron/services/manga.ts.
   *
   * Entra na mesma grade porque escolher e o mesmo gesto, e na timeline e uma
   * imagem como um print -- camera livre, movimento, giro, tudo igual. O que
   * muda: nao tem duracao (`duration` 0), nem tira de quadros, nem mescla; e
   * nunca entra sozinho na montagem automatica.
   */
  /**
   * Video de B-ROLL do AnCut HUB -- trailer, gameplay, teaser, clipe baixado
   * para edicao --, e nao cena de episodio. O AnCut grava em
   * "<serie>/B-roll 03 - Titulo/" com `kind: "BROLL"` no shots.json.
   *
   * Como o manga: entra na grade e na busca, mas nunca sozinho na montagem
   * automatica. Temporada e episodio vem 0, que nenhum roteiro cita -- antes
   * o "B-roll 01" chegava como S01E01 e o recap podia usar cena de trailer
   * como se fosse do episodio 1.
   */
  broll?: {
    /** O nome do video ("Official Launch Trailer"). */
    titulo: string
    /** O numero da pasta ("B-roll 03" = 3). So ordena. */
    numero: number
  }
  /**
   * (18/11) ARQUIVO SOLTO numa pasta da biblioteca, sem passar pelo AnCut:
   * "criei a pasta D:\Animes\BUGs GTA 6 pra fazer um video de GTA, por que
   * isso nao aparece na biblioteca". O video baixado entra INTEIRO, como uma
   * cena so (o trecho ele escolhe no editor, pelo ponto de entrada); a imagem
   * entra como imagem, como o quadrinho de manga. Temporada e episodio 0, como
   * o B-roll: nenhum roteiro cita. Sem mesclar (nao existe no banco do AnCut).
   */
  solto?: {
    /** O nome do arquivo, sem a extensao e sem o [codigo] do download ("Cae debajo del mapa"). */
    titulo: string
    imagem: boolean
    /** A subpasta abaixo da serie ("Baixados"); null = os arquivos estao na pasta da serie. */
    pasta: string | null
  }
  /**
   * Cena de FILME cortado pelo AnCut ("<titulo>/Filme (2010)/"), da pasta de
   * filmes (electron/services/filmes.ts). O AnCut grava o ANO no lugar do
   * episodio ("episode": 2010), e lido assim o filme virava "S01E2010". Como o
   * B-roll: temporada e episodio 0, que nenhum roteiro de anime cita.
   */
  filme?: {
    /** O nome da pasta do filme ("Enrolados"). */
    titulo: string
    /** O ano, da pasta "Filme (2010)" ou do json; null se nenhum diz. */
    ano: number | null
  }
  manga?: {
    /** A pasta do capitulo, como ele chamou: "Capítulo 45", "Cap. Especial - ...". */
    capitulo: string
    /** Posicao da pagina no capitulo, a partir de 1. */
    pagina: number
    /** Posicao do quadro na pagina, a partir de 1; null = a pagina inteira. */
    quadro: number | null
  }
}

export interface LibraryIndex {
  root: string
  clips: LibraryClip[]
  /** Facetas prontas, para a interface nao varrer milhares de itens para montar filtro. */
  animes: string[]
  characters: string[]
  episodes: number
  /** Episodios lidos do zero nesta varredura. O resto veio do cache. */
  scanned: number
}

/**
 * Como o usuario chama um personagem quando escreve o roteiro.
 *
 * "o slime" e o Rimuru; "uma Lorde Demonio" e a Luminous. O leitor de roteiro
 * resolve nome escrito e pronome com regra -- apelido nao da, porque nao esta
 * no texto: e conhecimento da serie.
 */
export interface Nickname {
  /** Como ele escreve no roteiro. Comparado sem acento e sem caixa. */
  term: string
  /** Nome do personagem na biblioteca, ja unificado. */
  character: string
}

/** Uma sugestao do modelo local. So vale depois que ele confirmar. */
export interface NicknameSuggestion {
  term: string
  character: string
}

/**
 * Uma frase do roteiro, com o tempo que ela ocupa na narracao.
 *
 * Frase INTEIRA, e nao o bloco de 3s da montagem automatica: aqui quem decide
 * quantas cenas cada frase tem e ele. Palavras dele sobre o gancho -- "nessa
 * parte eu usaria 3 cenas provavelmente".
 */
/** Um trecho como a pontuacao o cortou, antes de qualquer juncao. */
export interface PedacoDoTrecho {
  text: string
  start: number
  end: number
  sentence: number
}

/** De quando a quando uma palavra soa, em segundos. */
export interface TempoFalado {
  start: number
  end: number
}

export interface ScriptBlock {
  /**
   * Os trechos originais, quando este e a JUNCAO de dois ou mais.
   *
   * Existe para desfazer. A pontuacao corta onde corta, e as vezes corta curto
   * demais para caber um clipe -- "Veldora," sozinho sao 0,3s. Ele junta com o
   * vizinho; e se juntou errado, estes pedacos sao o que permite separar de
   * volta sem reler o roteiro inteiro.
   */
  partes?: PedacoDoTrecho[]
  text: string
  start: number
  end: number
  /**
   * A qual FRASE este trecho pertence, contando do zero.
   *
   * O bloco deixou de ser a frase e passou a ser o TRECHO entre pontuacoes --
   * "Isso acontece quando Subaru abre o Livro dos Mortos de Reid e," e um,
   * "em vez de encontrar as memorias dele," e outro. A frase continua existindo
   * como agrupamento na tela, e este numero e o que permite remonta-la sem
   * trocar a lista de blocos por uma arvore.
   */
  sentence: number
  /** (15/12) Onde o rosto dele fica enquanto esta frase toca. Sem: com cena, so o anime; sem cena, so ele. */
  rosto?: LugarDoRosto
}

/** Um dos downloads da primeira vez (electron/services/preparar.ts). */
export interface ComponenteDoDangai {
  id: 'whisper' | 'sincronizador' | 'navegador' | 'limpeza'
  nome: string
  /** Para que serve, em uma linha. */
  para: string
  /** Tamanho aproximado do download. */
  mb: number
  pronto: boolean
}

/** Como vai o "Preparar o Dangai". */
export interface PreparoDoDangai {
  id: ComponenteDoDangai['id']
  mensagem: string
  /** Qual dos que faltavam (1, 2, 3) e de quantos. */
  passo: number
  de: number
}

export type { PerfilDoMeuJeito } from './meu-jeito'
import type { PerfilDoMeuJeito } from './meu-jeito'
import type { CadeiaDeAudio, EdicaoDeAudio, OpcoesDosSilencios, VideoDaGravacao } from './edicao-de-audio'
import type { LugarDoRosto, RostoDoProjeto } from './rosto'
import type { PlanoDaCena } from './plano-da-cena'
import type { QuadroVisto } from './conferir'
import type { CenaDeAnimePronta, EstadoDoRecorte, ImagemDoAnime } from './anime'
import type { Camadas } from './parallax'
import type { DesenhoGravado, DesenhoNoDisco, FotosDoDesenho, PedidoDeFotos, PedidoDeGravacao, ProgressoDoDesenho, ReceitaAberta } from './desenho'
import type { PedidoDoResumo, ResumoDoManga, ResumoNoProjeto, RoteiroDeMangaGuardado, SerieDoManga } from './resumo-de-manga'

// ------------------------------------------------- juntar projetos (16/11)

/** Um .dangai na lista do "Juntar projetos": o que da para saber sem abrir no editor. */
export interface ResumoDeProjeto {
  caminho: string
  nome: string
  duracaoSec: number
  formato: 'short' | 'long'
  cenas: number
}

/** A frase de ligacao ja com os efeitos dele (para ouvir antes de juntar). */
export interface FraseDeLigacaoPronta {
  arquivo: string
  url: string
  duracao: number
}

/** A ligacao entre duas partes, como a tela pede. */
export type LigacaoPedida =
  | { tipo: 'som'; /** O som do corte; null = so a emenda. */ som: string | null }
  | {
      tipo: 'frase'
      /** O arquivo gravado (cru): os efeitos entram no juntar. */
      arquivo: string
      /** O que ele falou: a legenda e o roteiro. */
      texto: string
      /** Os efeitos e a velocidade, como na etapa de Audio. */
      cadeia: CadeiaDeAudio
      /** A cena escolhida na Biblioteca; null = a primeira da parte seguinte. */
      cena: string | null
    }

export interface PedidoDeJuntar {
  /** O nome do projeto novo (e da narracao juntada). */
  nome: string
  /** Os .dangai, na ordem do video. */
  partes: string[]
  /** Uma por emenda (partes.length - 1). */
  ligacoes: LigacaoPedida[]
  /** As regras da legenda de agora (a frase de ligacao sai com elas). */
  regras: RegrasDaLegenda
}

/** O audio que a etapa de audio gerou (electron/services/edicao-de-audio.ts). */
export interface AudioEditado {
  arquivo: string
  url: string
  durationSec: number
  lufs: number | null
}

/** A onda da gravacao INTEIRA, 100 picos por segundo: a tela corta pelos trechos. */
export interface OndaDaGravacao {
  peaks: number[]
  rms: number[]
  durationSec: number
}

/** Um plugin VST3 de efeito instalado na maquina. */
export interface PluginInstalado {
  nome: string
  fabricante: string
  caminho: string
}

/** O que o plugin diz de si: o estado inteiro e os botoes, com o texto dele. */
export interface DescricaoDoPlugin {
  nome: string
  estado: string
  parametros: Record<string, number>
  textos: Record<string, string>
}

export interface ScriptBlocksResult {
  blocks: ScriptBlock[]
  /** A mesma transcricao, para o projeto nao ter que ouvir o audio de novo. */
  transcript: Transcript | null
  scriptNote: string | null
}

export interface ReframeArgs {
  id: string
  path: string
  /** 0 = esquerda/topo, 1 = direita/base. */
  focusX: number
  focusY: number
  /** A imagem inteira sobre ela mesma desfocada (ImageAsset.inteira): o recorte sai dessa montagem. */
  inteira?: boolean
}

export interface SaveProjectArgs {
  /** null abre o dialogo de "salvar como". */
  path: string | null
  file: ProjectFile
  /** Nome sugerido no dialogo, sem extensao. */
  suggestedName: string
}

export interface AnalyzeArgs {
  audioPath: string
  subtitlePath: string | null
  images: readonly ImageAsset[]
  durationSec: number
  /** Roteiro escrito, quando o usuario forneceu. */
  script: string | null
  /**
   * TRANSCRICAO TRAVADA: os tempos ja sao os certos (a voz gerada do recap
   * vem com eles) e o Whisper nao passa de novo. O roteiro, se mudou, e
   * casado por TEXTO sobre estes tempos.
   */
  transcript?: Transcript | null
}

/**
 * Andamento da atualizacao automatica.
 *
 * 'baixando' cobre desde "achei uma versao nova" ate o download terminar, com
 * percent indo de 0 a 1. A interface nao precisa distinguir os dois momentos.
 */
export type UpdateStatus =
  | { state: 'procurando' }
  | { state: 'atual' }
  | { state: 'baixando'; version?: string; percent: number }
  | { state: 'pronta'; version: string }
  /**
   * Baixou, conferiu, e o WINDOWS nao deixou instalar.
   *
   * Separado de `erro` porque e um caso completamente diferente: nao falta
   * nada e nada quebrou -- o instalador esta no disco, inteiro e com o hash
   * certo, e o sistema recusou executa-lo. O Smart App Control barra
   * executavel novo sem assinatura, e o instalador e exatamente isso a cada
   * versao.
   *
   * Existe porque isto ja aconteceu em silencio: ele clicou em "Atualizar"
   * seis vezes seguidas (23/09/2026, 15:40 as 15:42), o botao voltou a ser o
   * numero da versao e nenhuma mensagem apareceu em lugar nenhum. A conclusao
   * dele foi "meu dangai nao ta atualizando", que e o que qualquer um
   * concluiria.
   */
  | { state: 'bloqueada'; version: string; message: string }
  | { state: 'erro'; message: string }

/**
 * De onde vem as versoes.
 *
 * Mora aqui, junto do estado da atualizacao, porque os dois lados precisam: o
 * main monta a URL do pacote para baixar, e a tela monta o link da release
 * para quando algo der errado.
 */
export const REPO = 'faahpla/dangai'
export const RELEASES_URL = `https://github.com/${REPO}/releases`

/** O que a interface pode ver das configuracoes. A chave nunca volta inteira. */
export interface PublicSettings {
  /** A IA preferida. Sem a chave dela, o main usa a outra que tiver chave. */
  iaProvedor: 'gemini' | 'anthropic'
  /** Modelo do Gemini. Vazio = automatico. */
  geminiModelo: string
  anthropicModelo: string
  whisperModel: 'base' | 'small' | 'medium'
  sfxDir: string
  /** Raiz da biblioteca do AnCut. Vazio = o usuario ainda nao escolheu. */
  libraryDir: string
  /** Pasta dos mangas. Vazio = a "Mangás" ao lado da biblioteca, se existir. */
  mangaDir: string
  /** Pasta dos filmes cortados. Vazio = a "Filmes\Corte de Filmes" ao lado da biblioteca, se existir. */
  filmesDir: string
  /** Onde os projetos sao gravados. Vazio = Documentos\Dangai\Projetos. */
  pastaDeProjetos: string
  /** O som que entra sozinho quando ele poe a transicao Pan. '' = nenhum. */
  somDoPan: string
  /** O barulhinho quando o render termina. */
  somAoRenderizar: boolean
  /** Soltar uma gravacao pula a etapa de Audio: ela ja vem tratada. */
  audioJaTratado: boolean
  /** Chave da Anthropic: so se existe e os quatro ultimos caracteres. */
  hasApiKey: boolean
  apiKeyHint: string
  hasGeminiKey: boolean
  geminiKeyHint: string
  /** As chaves estao cifradas no disco (safeStorage). false = texto puro. */
  chavesProtegidas: boolean
  /** Curvas de movimento que ele guardou, para reusar em outros videos. */
  curvePresets: { nome: string; pontos: [number, number, number, number] }[]
  /** O estilo de legenda que ele deixou por ultimo. Ponto de partida do proximo video. */
  captionStyle: Record<string, unknown> | null
  /** A cadeia da etapa de audio salva como padrao (ver shared/edicao-de-audio.ts). */
  cadeiaDeAudio: Record<string, unknown> | null
  /** Estilos de legenda guardados com nome. Conferidos pelo captionPresetSchema. */
  captionPresets: Record<string, unknown>[]
  /** As Power Bins. Conferidas pelo binSchema. */
  bins: Record<string, unknown>[]
  /** Curvas da entrada da legenda guardadas. Conferidas pelo curvaGuardadaSchema. */
  curvasDeEntrada: Record<string, unknown>[]
  /** Os atalhos que ele configurou: acao -> combinacoes. null = os de fabrica. */
  atalhos: Record<string, unknown> | null
  /** Os projetos abertos ou salvos por ultimo, o mais novo primeiro. */
  recentes: Record<string, unknown>[]
  /** Presets de correcao de cor da camada de ajuste. Conferidos no renderer. */
  presetsDeCor: Record<string, unknown>[]
  /** Transicoes configuradas e guardadas com nome. Conferidas no renderer. */
  presetsDeTransicao: Record<string, unknown>[]
  /** As marcas d'agua, uma por canal (shared/marca-dagua.ts). */
  marcasDagua: Record<string, unknown>[]
  /** A ultima marca escolhida: o proximo video nasce com ela. '' = nenhuma. */
  marcaDaguaPadrao: string
}

export interface SettingsPatch {
  anthropicApiKey?: string
  geminiApiKey?: string
  iaProvedor?: 'gemini' | 'anthropic'
  /** Vazio = automatico. */
  geminiModelo?: string
  anthropicModelo?: string
  whisperModel?: 'base' | 'small' | 'medium'
  sfxDir?: string
  libraryDir?: string
  mangaDir?: string
  filmesDir?: string
  pastaDeProjetos?: string
  somDoPan?: string
  somAoRenderizar?: boolean
  audioJaTratado?: boolean
  curvePresets?: { nome: string; pontos: [number, number, number, number] }[]
  captionStyle?: Record<string, unknown>
  cadeiaDeAudio?: Record<string, unknown>
  captionPresets?: Record<string, unknown>[]
  bins?: Record<string, unknown>[]
  curvasDeEntrada?: Record<string, unknown>[]
  atalhos?: Record<string, unknown> | null
  recentes?: Record<string, unknown>[]
  presetsDeCor?: Record<string, unknown>[]
  presetsDeTransicao?: Record<string, unknown>[]
  marcasDagua?: Record<string, unknown>[]
  marcaDaguaPadrao?: string
}

/** O resultado do botao "Testar" da chave do Gemini. */
export interface TesteDoGemini {
  /** Os modelos Gemini de texto que a chave enxerga, para o dropdown. */
  modelos: string[]
  /** O modelo que a chamada de teste usou: o escolhido ou o automatico. */
  modelo: string
  /**
   * A chave vale (listar deu certo), mas a chamada falhou -- cota do dia, modelo
   * sem cota gratis. null = tudo certo.
   */
  aviso: string | null
}

/**
 * A superficie que o preload expoe. O renderer nao conhece nada alem disto.
 * O import de contract aqui e `import type`, entao e apagado na compilacao.
 */
/**
 * O que uma cena mostra, em portugues.
 *
 * Curto e em portugues de proposito: o roteiro dele e em portugues, entao
 * casar "raiva" com "raiva" dispensa a tabela de traducao que as etiquetas em
 * ingles exigiram. Campo vazio significa que a cena foi lida e o modelo nao
 * soube dizer -- diferente de nao estar no mapa, que significa nao lida.
 */
export interface SceneDescription {
  /**
   * O que acontece, numa frase: "homem de oculos entrega um objeto a um rapaz".
   * E o que casa com o B-roll e com a frase do roteiro (shared/visao.ts).
   */
  cena: string
  /** O sentimento dominante, uma palavra. */
  emocao: string
  /** O que acontece, poucas palavras. */
  acao: string
  /** Onde se passa, poucas palavras. */
  cenario: string
  /** close, medio, aberto ou detalhe. */
  plano: string
}

export interface DangaiBridge {
  /** Resolve o caminho real de um File soltado na janela (Electron >= 32). */
  pathForFile(file: File): string
  analyzeAudio(path: string): Promise<IpcResult<AudioAnalysis>>
  /**
   * A onda FINA de um arquivo de audio, para a linha do tempo com zoom: 100
   * picos (e RMS) por segundo. Nao vai para o projeto -- e refeita ao abrir.
   */
  ondaDetalhada(path: string): Promise<IpcResult<{ peaks: number[]; rms: number[]; durationSec: number }>>
  /** Loudness (BS.1770) e canais de um arquivo de som; o preview usa para tocar no equilibrio do render. */
  medirSom(path: string): Promise<IpcResult<MedidaDoSom>>
  /** `focus` so vem preenchido ao abrir projeto salvo, para o recorte sair certo de primeira. */
  importImages(
    paths: readonly string[],
    focus?: readonly { focusX: number; focusY: number; focusAuto?: boolean; inteira?: boolean }[],
    /** A parte de cada arquivo, quando o usuario soltou pastas. null = sem parte. */
    sections?: readonly ({ index: number; name: string } | null)[],
    /** Quem a frase de cada arquivo cita: com varios na cena, o enquadramento segue essa pessoa. */
    citados?: readonly (readonly string[])[],
  ): Promise<IpcResult<ImageAsset[]>>
  /** Recorta de novo com outro enquadramento. Resolve com a URL da nova versao. */
  reframeImage(args: ReframeArgs): Promise<IpcResult<string>>
  /** A montagem da imagem inteira no lugar que ele escolheu (a fonte da camera livre). */
  montagemDaInteira(path: string, focusX: number, focusY: number): Promise<IpcResult<string>>
  /**
   * Resolve o que foi solto: pasta vira parte, arquivo continua arquivo.
   *
   * Mora no main porque so ele pode olhar o disco -- o renderer recebe caminhos
   * como texto e nao tem como saber se um deles e uma pasta.
   */
  expandDrop(paths: readonly string[]): Promise<IpcResult<DropExpansion>>
  /** Le um .txt de roteiro do disco. */
  readScript(path: string): Promise<IpcResult<string>>
  /**
   * Le a biblioteca de cenas do AnCut e devolve o indice inteiro.
   *
   * Le, nunca escreve. Episodio ja conhecido sai do cache, entao chamar isto de
   * novo custa quase nada -- e por isso que "sincronizar" e um botao e nao um
   * vigia de pasta rodando o tempo todo em cima de milhares de arquivos.
   */
  scanLibrary(): Promise<IpcResult<LibraryIndex>>
  /** Dialogo para apontar a raiz da biblioteca. null = fechou sem escolher. */
  pickLibraryDir(): Promise<IpcResult<string | null>>
  /** Publica um clipe no servidor local, so quando ele vai mesmo ser tocado. */
  libraryClipUrl(path: string): Promise<IpcResult<string>>
  /**
   * A tira de quadros que o cartao percorre com o mouse. Gerada uma vez por
   * clipe e guardada; ver `tiraDoClipe` em electron/services/clips.ts.
   */
  libraryClipStrip(path: string): Promise<IpcResult<TiraDaCena>>
  sincronizarLegendas(audioPath: string, palavras: readonly string[]): Promise<IpcResult<LegendasSincronizadas>>
  /** (2.30) O comeco de cada palavra encostado na subida do som. Sem modelo: menos de um segundo. */
  encostarNoSom(audioPath: string, palavras: readonly TempoFalado[]): Promise<IpcResult<TempoFalado[]>>
  /**
   * Prepara um arquivo para a faixa de video: devolve a URL que toca (o .mov
   * vira WebM com transparencia), o tipo, a duracao e o aspecto.
   */
  prepararSobreposicao(path: string): Promise<
    IpcResult<{ url: string; tipo: 'video' | 'image' | 'som'; durationSec: number; aspecto: number }>
  >
  /**
   * Onde esta o que se ve no arquivo (a parte nao transparente), em fracao da
   * largura e da altura dele. null = nao deu para medir.
   */
  caixaDoConteudo(path: string): Promise<IpcResult<{ x0: number; y0: number; x1: number; y1: number } | null>>
  /** Dialogo de escolher pasta. null = fechou sem escolher. */
  escolherPasta(titulo: string): Promise<IpcResult<string | null>>
  /** Salva um arquivo de texto onde ele escolher. null = fechou o dialogo. */
  exportarTexto(args: { titulo: string; nome: string; extensao: string; descricao: string; conteudo: string }): Promise<IpcResult<string | null>>
  /** Abre um arquivo de texto que ele escolher (ate 1 MB). null = fechou o dialogo. */
  importarTexto(args: { titulo: string; extensoes: string[]; descricao: string }): Promise<IpcResult<{ nome: string; conteudo: string } | null>>
  /** Os arquivos de midia (audio, video, imagem) de uma pasta e das subpastas. */
  listarPasta(pasta: string): Promise<IpcResult<ArquivoDaBin[]>>
  /** Quais destes caminhos ainda existem no disco. */
  existemArquivos(paths: readonly string[]): Promise<IpcResult<boolean[]>>
  /**
   * Dialogo do "video pronto": UM video e, se ele marcar junto, o roteiro
   * (.txt/.md). null = fechou.
   */
  escolherVideo(): Promise<IpcResult<{ video: string; roteiro: string | null } | null>>
  /**
   * Junta cenas SEGUIDAS de um episodio num clipe so, como o AnCut faz (e
   * atualiza o banco dele). Os pedacos vao para a _lixeira do episodio.
   */
  mesclarClipes(paths: readonly string[]): Promise<
    IpcResult<{ path: string; pedacos: string[]; ancut: 'atualizado' | 'sem-banco' | 'episodio-nao-encontrado'; segundos: number }>
  >
  /** Medidas, duracao e se o video tem audio. */
  sondarVideo(path: string): Promise<IpcResult<{ width: number; height: number; durationSec: number; temAudio: boolean; celular: boolean }>>
  /**
   * Andamento da varredura. So fala quando ha episodio novo para preparar --
   * a primeira varredura de um acervo grande leva perto de um minuto gerando as
   * miniaturas locais, e um minuto sem sinal na tela parece travamento.
   */
  onLibraryProgress(listener: (mensagem: string) => void): () => void
  /** Apelidos cadastrados, por serie. */
  readNicknames(): Promise<IpcResult<Record<string, Nickname[]>>>
  /** Grava a lista INTEIRA de uma serie. Lista vazia apaga a serie. */
  saveNicknames(series: string, list: readonly Nickname[]): Promise<IpcResult<Record<string, Nickname[]>>>
  /**
   * Pede sugestoes ao modelo local, se houver um.
   *
   * Sugestao, nunca decisao: medido, ele acerta o apelido famoso e erra o menos
   * famoso. Errar aqui nao custa nada porque o usuario confirma item a item.
   */
  suggestNicknames(series: string, characters: readonly string[]): Promise<IpcResult<NicknameSuggestion[]>>
  /**
   * Quebra a narracao em frases com tempo medido, sem escolher cena nenhuma.
   *
   * E o que deixa a Biblioteca mostrar o roteiro ao vivo: ele le a frase, marca
   * as cenas dela e ve na hora quanto tempo cada uma vai durar.
   */
  /**
   * Descobre o que aparece em cada cena e guarda.
   *
   * Incremental: so etiqueta o que ainda nao tem etiqueta, entao o episodio da
   * semana custa segundos. O andamento vem pelo mesmo canal da varredura.
   */
  tagLibrary(): Promise<IpcResult<Record<string, string[]>>>
  /** As etiquetas ja guardadas. Vazio antes da primeira etiquetagem. */
  readTags(): Promise<IpcResult<Record<string, string[]>>>
  /**
   * Le o que cada cena mostra: a frase do que acontece, emocao, acao, cenario e plano.
   *
   * Passe o nome do anime para ler so ele, ou `ids` para ler so essas cenas (os
   * episodios do B-roll). O acervo inteiro leva dias -- null le tudo que falta.
   */
  describeLibrary(anime: string | null, ids?: readonly string[]): Promise<IpcResult<Record<string, SceneDescription>>>
  /** Para a leitura em andamento. O que ja foi lido fica guardado. */
  stopDescribe(): Promise<IpcResult<void>>
  /**
   * O quanto cada cena lida PARECE com cada consulta (o texto de um trecho do
   * roteiro, ver shared/visao.ts). Uma entrada por consulta: id -> nota, so as
   * que se destacam. Vazio quando o comparador nao esta no Ollama.
   */
  compararCenas(consultas: readonly string[], ids: readonly string[]): Promise<IpcResult<Record<string, number>[]>>
  /** O que ja foi lido. Vazio antes da primeira leitura. */
  readDescriptions(): Promise<IpcResult<Record<string, SceneDescription>>>
  /** Ids das cenas favoritadas. O anime esta dentro do proprio id. */
  readFavorites(): Promise<IpcResult<string[]>>
  /** Liga ou desliga um favorito. Devolve a lista inteira depois da troca. */
  toggleFavorite(id: string): Promise<IpcResult<string[]>>
  scriptBlocks(request: {
    audioPath: string
    subtitlePath: string | null
    script: string | null
    /**
     * A transcricao que a tela JA tem, quando tem.
     *
     * A importacao ja ouviu esta narracao inteira. Sem este campo, abrir a
     * Biblioteca mandava o Whisper passar de novo pelo mesmo audio para chegar
     * ao mesmo texto -- minutos de espera por nada, que e o que ele reclamou.
     */
    transcript: Transcript | null
  }): Promise<IpcResult<ScriptBlocksResult>>
  /** Nomes dos arquivos de som na pasta de SFX em uso. */
  listSfx(): Promise<IpcResult<string[]>>
  /** (2.31) O arquivo de um som que vem no app (o do texto na palavra). */
  somPronto(som: import('./texto').SomPronto): Promise<IpcResult<string>>
  /** Abre a pasta de SFX no explorador, para o usuario largar os arquivos dele. */
  openSfxDir(): Promise<IpcResult<null>>
  /**
   * As fontes que ele largou na pasta, ja publicadas no servidor local.
   *
   * A URL vem junto porque o Chrome do render nao enxerga as fontes do Windows
   * nem o disco: ele busca o arquivo pelo mesmo 127.0.0.1 que serve os clipes.
   */
  listFontes(): Promise<IpcResult<{ nome: string; url: string }[]>>
  /**
   * As familias de fonte INSTALADAS no Windows (26/11), cada uma com a URL de
   * cada estilo que tem (normal, negrito, italico, negrito italico) -- o mesmo
   * 127.0.0.1 das fontes da pasta, para o render achar o arquivo.
   */
  fontesDoPc(): Promise<IpcResult<FamiliaDeFonteDoPc[]>>
  /**
   * A PAUSA PARA O MEME (02/12): grava, ao lado da narracao, uma copia com
   * `duracao` segundos de silencio em `em` e devolve o caminho dela. A de
   * agora nao e tocada (o Ctrl+Z volta para ela).
   */
  narracaoComPausa(caminho: string, em: number, duracao: number): Promise<IpcResult<string>>
  /** (2.31) A cena do bloco, as seguintes do mesmo episodio e o que eles dizem ali. So le. */
  continuacaoDaCena(path: string): Promise<IpcResult<import('./cena-fala').ContinuacaoDaCena>>
  /** (2.31) Junta os pedacos num video COM som, ao lado da narracao. */
  montarCenaQueFala(narracao: string, pedacos: readonly import('./cena-fala').PedacoDaCena[]): Promise<IpcResult<{ path: string; durationSec: number }>>
  /** Abre a pasta de fontes no explorador. */
  openFontesDir(): Promise<IpcResult<null>>
  /**
   * Melhora as cenas antes do render e devolve, por id, a URL do arquivo novo.
   *
   * O arquivo sai com as MESMAS medidas do recorte de sempre, entao quem chama
   * so precisa trocar a `url` do asset e seguir o caminho de sempre.
   */
  upscaleAssets(
    assets: readonly ImageAsset[],
    /** Ate que segundo de cada clipe o video chega, por id do asset. */
    limites: Readonly<Record<string, number>>,
    /** null = cancelado no meio pelo usuario. */
  ): Promise<IpcResult<Record<string, string> | null>>
  /**
   * Passa um MP4 pronto inteiro pelo upscale. Sem `caminho`, abre o dialogo de
   * escolher; com ele (o video solto em cima do botao), vai direto. Devolve o
   * caminho do arquivo novo; null se ele fechou o dialogo ou cancelou no meio.
   */
  upscaleVideoPronto(caminho?: string): Promise<IpcResult<string | null>>
  /** (16/11) Junta os projetos num novo, na pasta dos projetos. Devolve o caminho do .dangai novo. */
  juntarProjetos(pedido: PedidoDeJuntar): Promise<IpcResult<string>>
  /** (16/11) A frase de ligacao com os efeitos (para ouvir antes de juntar). */
  prepararFraseDeLigacao(arquivo: string, cadeia: CadeiaDeAudio): Promise<IpcResult<FraseDeLigacaoPronta>>
  /** (16/11) Nome, duracao e formato de um .dangai, sem abrir no editor. */
  resumoDoProjeto(caminho: string): Promise<IpcResult<ResumoDeProjeto>>
  /** (16/11) O dialogo de escolher varios .dangai (vazio = desistiu). */
  escolherProjetos(): Promise<IpcResult<string[]>>
  /** (20/11) O motor do AnCut nesta maquina (achado, versao, pasta de saida). */
  ancutMotor(): Promise<IpcResult<MotorDoAncut>>
  /** Anime, temporada e episodio pelo nome do arquivo (null = o motor nao respondeu). */
  ancutLerNome(video: string): Promise<IpcResult<NomeLido | null>>
  /** Em que pasta da saida o anime cai, e as que ja existem. */
  ancutPastaDoAnime(anime: string): Promise<IpcResult<{ pasta: string; existentes: string[] } | null>>
  /** O episodio que ja esta cortado no lugar deste pedido (null = livre). */
  ancutJaCortado(pedido: PedidoDeCorte): Promise<IpcResult<JaCortado | null>>
  /** O dialogo de escolher os episodios (videos) para cortar (vazio = desistiu). */
  ancutEscolherVideos(): Promise<IpcResult<string[]>>
  /** Corta um episodio; volta como acabou (o andamento chega por onAncutEvento). */
  ancutCortar(pedido: PedidoDeCorte): Promise<IpcResult<EventoDoCorte>>
  ancutCancelar(): Promise<IpcResult<null>>
  onAncutEvento(listener: (e: EventoDoCorte) => void): () => void
  /** A cena de um clipe da Biblioteca no AnCut (null = nao e de um episodio do AnCut). */
  ancutCena(clipe: string): Promise<IpcResult<CenaNoAncut | null>>
  /** Manda as cenas para a lixeira do episodio (a _lixeira dentro da pasta dele). */
  ancutLixeira(clipes: readonly string[]): Promise<IpcResult<{ apagadas: number; erro?: string }>>
  ancutMarcar(clipe: string, personagemId: number, remover: boolean): Promise<IpcResult<CenaNoAncut | null>>
  ancutNovoPersonagem(clipe: string, nome: string): Promise<IpcResult<CenaNoAncut | null>>
  /** Apagar o episodio do clipe: sem `aplicar`, so o plano. */
  ancutApagarEpisodio(clipe: string, aplicar: boolean): Promise<IpcResult<PlanoDeApagarEpisodio | null>>
  /** (2.23) Tira do historico um episodio cuja pasta nao existe mais (so o registro). */
  ancutEsquecerSemPasta(episodioId: number): Promise<IpcResult<void>>
  ancutLinkListar(url: string): Promise<IpcResult<{ itens: VideoDoLink[]; erro?: string }>>
  ancutLinkBaixar(pedido: PedidoDeDownload): Promise<IpcResult<VideoBaixado | { erro: string }>>
  ancutLinkCancelar(): Promise<IpcResult<null>>
  onAncutLinkEvento(listener: (e: EventoDoDownload) => void): () => void
  /** (23/11) O motor de cortes do Dangai (o Python dele, baixado so por quem quiser). */
  ancutRuntimeEstado(): Promise<IpcResult<EstadoDoMotorRuntime>>
  ancutRuntimeInstalar(pedido: PedidoDeInstalacao): Promise<IpcResult<EstadoDoMotorRuntime>>
  ancutRuntimeCancelar(): Promise<IpcResult<null>>
  /** Troca a pasta do motor (o dialogo); `padrao` volta para a de sempre. */
  ancutRuntimePasta(padrao: boolean): Promise<IpcResult<EstadoDoMotorRuntime>>
  ancutRuntimeRemover(): Promise<IpcResult<EstadoDoMotorRuntime>>
  onAncutRuntime(listener: (e: EstadoDoMotorRuntime) => void): () => void
  /** O config.json do motor (o mesmo do AnCut) e onde ele fica. */
  ancutConfig(): Promise<IpcResult<{ config: ConfigDoMotor; caminho: string; ancutInstalado: boolean }>>
  ancutGravarConfig(mudancas: Partial<ConfigDoMotor>): Promise<IpcResult<ConfigDoMotor>>
  /** O dialogo da pasta onde as cenas cortadas ficam (grava no config do motor). null = desistiu. */
  ancutEscolherSaida(): Promise<IpcResult<string | null>>
  /** Os nomes do batismo: o corte que parou no Modo Descoberta continua. false = o motor ja tinha saido. */
  ancutResponderBatismo(resposta: RespostaDoBatismo): Promise<IpcResult<boolean>>
  /** O episodio de um clipe no AnCut (personagens, cenas sem ninguem, o video). null = nao e do AnCut. */
  ancutEpisodio(clipe: string): Promise<IpcResult<EpisodioNoAncut | null>>
  /** As outras pastas de anime ao lado da do clipe (para onde juntar). */
  ancutAnimesVizinhos(clipe: string): Promise<IpcResult<string[]>>
  ancutJuntarAnimes(clipe: string, destino: string, aplicar: boolean): Promise<IpcResult<PlanoDeJuntarAnimes>>
  ancutTemporada(clipes: readonly string[], temporada: number, aplicar: boolean): Promise<IpcResult<PlanoDeRenomear>>
  ancutParaBroll(clipes: readonly string[], aplicar: boolean): Promise<IpcResult<PlanoDeRenomear>>
  ancutTirarPersonagem(clipe: string, personagemId: number): Promise<IpcResult<EpisodioNoAncut | null>>
  /** Reforca as fotos do elenco com este episodio (o andamento por onAncutOrganizar). */
  ancutReforcar(clipe: string): Promise<IpcResult<FimDoReforco>>
  /** Repesca quem ficou sem marcacao nos episodios destes clipes. */
  ancutRepescar(clipes: readonly string[]): Promise<IpcResult<FimDaRepescagem>>
  onAncutOrganizar(listener: (e: EventoDeOrganizar) => void): () => void
  /** (25/11) O Acervo: os episodios cortados, o que falta cortar e os sem pasta. */
  acervoLer(): Promise<IpcResult<Acervo>>
  /** Os personagens do acervo inteiro, com o rosto. */
  acervoPersonagens(): Promise<IpcResult<PersonagemDoAcervo[]>>
  /** As cenas de um personagem (os ids do grupo); `anime` = so as daquela pasta. */
  acervoCenasDoPersonagem(ids: readonly number[], anime?: string): Promise<IpcResult<CenaDoAcervo[]>>
  /** Os personagens de um episodio aberto (quantas cenas cada um, sem ninguem, o video). */
  acervoEpisodio(episodioId: number): Promise<IpcResult<{ personagens: PersonagemDoEpisodioAberto[]; cenas: number; semNinguem: number; video: string; videoExiste: boolean }>>
  /** As cenas de um episodio: de um personagem, todas (0) ou sem ninguem (-2). */
  acervoCenasDoEpisodio(episodioId: number, pasta: string, personagemId: number): Promise<IpcResult<CenaDoAcervo[]>>
  acervoMarcar(cenaIds: readonly number[], personagemId: number, remover: boolean): Promise<IpcResult<number>>
  acervoMarcarComNome(cenaIds: readonly number[], nome: string): Promise<IpcResult<number>>
  acervoLixeira(porEpisodio: readonly { episodioId: number; cenaIds: number[] }[]): Promise<IpcResult<number>>
  /** Junta um personagem no outro, so dentro do anime. O andamento por onAcervo. */
  acervoJuntarPersonagem(de: { ids: number[]; anime: string }, para: { id: number }): Promise<IpcResult<{ cenas: number; episodios: number }>>
  /** O "Salvar como" e o .zip do elenco destes episodios. null = desistiu. */
  acervoExportarElenco(episodioIds: readonly number[], nome: string): Promise<IpcResult<ResultadoDoPacote | null>>
  /** O "Abrir" de um pacote de elenco. null = desistiu. */
  acervoEscolherPacote(): Promise<IpcResult<string | null>>
  acervoLerPacote(arquivo: string): Promise<IpcResult<InfoDoPacote>>
  acervoImportarPacote(arquivo: string, titulo: string): Promise<IpcResult<ResultadoDoPacote>>
  onAcervo(listener: (e: { tipo: 'juntar'; feitos: number; total: number }) => void): () => void
  /** Interrompe o upscale que estiver rodando, do render ou do video pronto. */
  cancelarUpscale(): Promise<IpcResult<null>>
  onVideoProntoProgress(listener: (p: { feitos: number; total: number; nome: string }) => void): () => void
  /** Liga ou desliga o tocar de tras para frente de um clipe. Devolve o asset novo. */
  inverterClipe(asset: ImageAsset, invertido: boolean): Promise<IpcResult<ImageAsset>>
  /** Liga ou desliga a imagem inteira (sobre ela mesma desfocada) de um print ja importado. */
  imagemInteira(asset: ImageAsset, inteira: boolean): Promise<IpcResult<ImageAsset>>
  /** Versao instalada, para a interface mostrar. */
  appVersion(): Promise<IpcResult<string>>
  /** Fecha e instala a atualizacao ja baixada. */
  installUpdate(): Promise<IpcResult<null>>
  /** Procura atualizacao agora, a pedido do usuario. O resultado vem por onUpdateStatus. */
  checkUpdate(): Promise<IpcResult<null>>
  onUpdateStatus(listener: (status: UpdateStatus) => void): () => void
  pickFiles(): Promise<IpcResult<string[]>>
  /** Escolhe a faixa de fundo. null se o usuario fechou o dialogo. */
  pickMusic(): Promise<IpcResult<MusicPick | null>>
  /** Republica no servidor local uma faixa que veio de projeto salvo. */
  loadMusic(path: string): Promise<IpcResult<MusicPick>>
  /** Titulo, descricao e hashtags a partir do roteiro. Precisa de uma chave de IA. */
  generateMetadata(texto: string): Promise<IpcResult<Metadata>>
  /**
   * Confere a chave do Gemini: lista os modelos e faz uma chamada minima.
   * `chave` null testa a que ja esta salva -- a salva nunca volta para ca.
   */
  testarGemini(chave: string | null): Promise<IpcResult<TesteDoGemini>>
  /** Copia texto para a area de transferencia pelo Electron. */
  copyText(text: string): Promise<IpcResult<null>>
  /**
   * Copia o relatorio para o suporte: versao, maquina, o que esta na tela (o
   * que a janela manda aqui) e o fim do registro do app (electron/services/registro.ts).
   */
  copiarRelatorio(tela: Record<string, string>): Promise<IpcResult<null>>
  /** O que o Dangai baixa na primeira vez, e o que ja esta aqui. */
  componentesDoDangai(): Promise<IpcResult<ComponenteDoDangai[]>>
  /** Baixa tudo o que falta, um de cada vez; devolve como ficou. */
  prepararDangai(): Promise<IpcResult<ComponenteDoDangai[]>>
  onPrepararProgresso(listener: (p: PreparoDoDangai) => void): () => void
  /** O audio da edicao: so os cortes (`efeitos` false) ou com a cadeia inteira. */
  renderizarEdicao(edicao: EdicaoDeAudio, efeitos: boolean): Promise<IpcResult<AudioEditado>>
  /** A onda de cada gravacao inteira (a principal e as correcoes, pelo id), com ou sem os efeitos. */
  ondaDaEdicao(edicao: EdicaoDeAudio, efeitos: boolean): Promise<IpcResult<Record<string, OndaDaGravacao>>>
  /** Os silencios de cada gravacao, em segundos dela, com o id dela. */
  silenciosDaGravacao(edicao: EdicaoDeAudio, opcoes: OpcoesDosSilencios): Promise<IpcResult<{ de: number; ate: number; fonte: string }[]>>
  /** Grava a narracao final ao lado da gravacao e devolve o caminho. */
  concluirEdicao(edicao: EdicaoDeAudio): Promise<IpcResult<string>>
  /** Pergunta onde (WAV ou MP3) e grava a narracao editada la. null = cancelou. */
  exportarEdicao(edicao: EdicaoDeAudio): Promise<IpcResult<string | null>>
  /**
   * O rosto de uma gravacao: o video dela, ou (com `som`) um video filmado junto
   * com aquele audio, ja casado pela voz. `video` null = o arquivo so tem som.
   */
  videoDaGravacao(caminho: string, som: string | null): Promise<IpcResult<{ video: VideoDaGravacao | null; confianca: number; temAudio: boolean }>>
  /** A copia leve da gravacao para a etapa de audio mostrar o rosto. Devolve a URL. */
  copiaLeveDoRosto(caminho: string): Promise<IpcResult<string>>
  onProgressoDoRosto(listener: (p: { caminho: string; fracao: number }) => void): () => void
  /** A URL da gravacao como ela veio: o Chrome toca HEVC, 60 quadros e HDR sem copia nenhuma. */
  originalDoRosto(caminho: string): Promise<IpcResult<string>>
  /** Um clipe longo, que entrou com o original, esta ganhando a copia dele por tras. */
  onPreparoDeClipe(listener: (p: PreparoDeClipe) => void): () => void
  /** Corta o video do rosto como a narracao, ao lado da gravacao. null = nenhum trecho tem video. */
  gravarRosto(edicao: EdicaoDeAudio, duracao: number, aspecto: number, anterior: RostoDoProjeto | null): Promise<IpcResult<RostoDoProjeto | null>>
  /** Procura o rosto no quadro de novo. null = nao achou. */
  enquadrarRosto(rosto: RostoDoProjeto, aspecto: number): Promise<IpcResult<RostoDoProjeto['enquadramento'] | null>>
  /** A URL do video do rosto nesta sessao. null = o arquivo sumiu. */
  abrirRosto(caminho: string, narracao: string | null): Promise<IpcResult<{ url: string; caminho: string } | null>>
  /** (2.25) O quadro do clipe naquele instante, com o personagem sem o fundo quando o modelo esta no PC. */
  prepararCenaDeAnime(origem: string, instante: number, recortar: boolean): Promise<IpcResult<CenaDeAnimePronta>>
  /** As imagens de um projeto reaberto; refaz as que sumiram. */
  abrirCenaDeAnime(imagem: ImagemDoAnime): Promise<IpcResult<CenaDeAnimePronta>>
  /** (2.33) A mesma cena sem ele, com o buraco tapado. */
  fundoSemPersonagem(imagem: Pick<ImagemDoAnime, 'placa' | 'recorte' | 'caixa' | 'largura' | 'altura'>): Promise<IpcResult<FundoPronto>>
  /** (2.33) As duas camadas do parallax. null = nao ha quem recortar nesta imagem (ou nao ha o modelo). */
  camadasDoParallax(origem: string, instante: number, deitado: boolean): Promise<IpcResult<CamadasProntas | null>>
  /** (2.33) As receitas ao lado dos clipes destas pastas. So le: nenhum codigo roda. */
  lerDesenhos(pastas: readonly string[]): Promise<IpcResult<DesenhoNoDisco[]>>
  /** O codigo e as imagens de uma receita, para gravar. */
  abrirDesenho(receita: string): Promise<IpcResult<ReceitaAberta>>
  /** O codigo mandado, ou o do arquivo .js/.html apontado. */
  lerCodigoDoDesenho(codigo: string): Promise<IpcResult<string>>
  fotosDoDesenho(pedido: PedidoDeFotos): Promise<IpcResult<FotosDoDesenho>>
  gravarDesenho(pedido: PedidoDeGravacao): Promise<IpcResult<DesenhoGravado>>
  cancelarDesenho(): Promise<IpcResult<null>>
  onProgressoDoDesenho(listener: (p: ProgressoDoDesenho) => void): () => void
  /** A URL da letra com kanji, tirada do Windows. null = este PC nao tem. */
  letraJaponesa(): Promise<IpcResult<string | null>>
  /** Uma resposta por pedido, na ordem; null = nao deu para olhar. Guardado no perfil. */
  quadrosParaConferir(pedidos: readonly { path: string; instante: number; duracao?: number }[]): Promise<IpcResult<(QuadroVisto | null)[]>>
  planosDasCenas(pedidos: readonly { quadro: string; marca: string }[]): Promise<IpcResult<(PlanoDaCena | null)[]>>
  estadoDoRecorte(): Promise<IpcResult<EstadoDoRecorte>>
  baixarRecorte(): Promise<IpcResult<void>>
  onProgressoDoRecorte(listener: (fracao: number) => void): () => void
  /** Os botoes do plugin mudaram com a janela dele aberta (o Fresh Air ao vivo). */
  onPluginAoVivo(listener: (mudanca: { caminho: string; parametros: Record<string, number> }) => void): () => void
  listarPlugins(): Promise<IpcResult<PluginInstalado[]>>
  descreverPlugin(caminho: string, estado: string | null): Promise<IpcResult<DescricaoDoPlugin>>
  /** Abre a janela do plugin (com o nome dele no titulo); resolve quando ela fecha, com o estado novo. */
  janelaDoPlugin(caminho: string, estado: string | null, titulo: string): Promise<IpcResult<DescricaoDoPlugin>>
  /** Fecha as janelas de plugin abertas: cada janelaDoPlugin pendente resolve com o estado dela. */
  fecharJanelasDosPlugins(): Promise<IpcResult<null>>
  onProgressoDaEdicao(listener: (mensagem: string) => void): () => void
  /** O jeito dele de editar som e cor, aprendido dos projetos (shared/meu-jeito.ts). */
  perfilDoMeuJeito(): Promise<IpcResult<PerfilDoMeuJeito>>
  /** Os capitulos da pasta dos mangas, por serie. */
  seriesDosMangas(): Promise<IpcResult<SerieDoManga[]>>
  /** Recorta, le com a IA (guardado por capitulo) e escreve o roteiro do resumo. */
  escreverResumoDoManga(pedido: PedidoDoResumo): Promise<IpcResult<ResumoDoManga>>
  onProgressoDoResumo(listener: (mensagem: string) => void): () => void
  /** Publica de novo as miniaturas de um rascunho reaberto (o endereco muda a cada sessao). */
  miniaturasDoResumo(arquivos: string[]): Promise<IpcResult<string[]>>
  /** O roteiro que ele gravou (ja corrigido) vira exemplo para os proximos resumos. */
  aprenderResumo(exemplo: { titulo: string; texto: string }): Promise<IpcResult<null>>
  /** Os roteiros que o Resumo de mangá escreveu (para reconhecer o .txt e para escolher na etapa do Roteiro). */
  roteirosDeManga(): Promise<IpcResult<RoteiroDeMangaGuardado[]>>
  guardarRoteiroDeManga(roteiro: RoteiroDeMangaGuardado): Promise<IpcResult<null>>
  /** Um roteiro pronto (escrito fora) casado com os quadrinhos dos capitulos, pela IA. Andamento em onProgressoDoResumo. */
  casarRoteiroComOsQuadrinhos(pedido: { dirs: string[]; texto: string }): Promise<IpcResult<ResumoNoProjeto>>
  /**
   * Importa os clipes da montagem automatica: o que nao abre volta null, com o
   * motivo em `erros` (pelo indice), em vez de derrubar a leva inteira.
   */
  importImagesPulando(paths: readonly string[]): Promise<IpcResult<{ imagens: (ImageAsset | null)[]; erros: { indice: number; motivo: string }[] }>>
  /** Resolve com o caminho do MP4, ou com null se o usuario cancelou. */
  startRender(args: StartRenderArgs): Promise<IpcResult<string | null>>
  /** (2.33) Quadros avulsos do video, como saem no MP4. Nao mexe na janela; recusa durante um render. */
  verPrevia(pedido: PedidoDaPrevia): Promise<IpcResult<QuadroDaPrevia[]>>
  cancelRender(): Promise<IpcResult<null>>
  /**
   * Interrompe a leitura da narracao em andamento.
   *
   * Existe porque ate 12/09/2026 nao havia saida: com o Whisper preso, a unica
   * forma de recuperar a maquina era o Gerenciador de Tarefas -- e o app
   * morria junto, levando o que ainda nao tinha sido salvo.
   */
  cancelAnalyze(): Promise<IpcResult<null>>
  /**
   * Onde o rosto esta, em cada instante pedido de um clipe.
   *
   * Uma entrada por instante, com null onde nao houve rosto confiavel -- a
   * posicao importa, porque achar so no comeco ainda serve para metade do
   * trabalho e a tela precisa poder dizer isso.
   */
  faceAt(
    path: string,
    instantes: readonly number[],
  ): Promise<IpcResult<({ centroX: number; centroY: number; area: number } | null)[]>>
  /**
   * Segue uma caixa do clipe ao longo de um trecho, por fluxo optico.
   *
   * `caixa` e `centroX`/`centroY` estao em fracao do quadro. `ateOnde` diz ate
   * que fracao do trecho a perseguicao se sustentou -- ela PARA quando perde o
   * alvo em vez de continuar chutando, e quem chamou precisa poder dizer isso.
   */
  /**
   * Avisa ao main qual e o formato do projeto aberto.
   *
   * O recorte das imagens, a janela do upscale e a geometria do rosto acontecem
   * la, e todos precisam saber o quadro. Sem isto o main assumiria vertical em
   * silencio e devolveria recorte 9:16 num projeto horizontal.
   */
  setFormato(formato: 'short' | 'long'): Promise<IpcResult<null>>
  trackBox(
    path: string,
    inicio: number,
    duracao: number,
    caixa: { x: number; y: number; width: number; height: number },
    /** (2.33) `conferir` mede a confianca de cada ponto; sem isto, a conta de sempre. */
    como?: { porSegundo?: number; conferir?: boolean },
  ): Promise<
    IpcResult<{
      caminho: { t: number; centroX: number; centroY: number; pontos: number; confianca?: number }[]
      ateOnde: number
      quadros: number
    }>
  >
  revealFile(path: string): Promise<IpcResult<null>>
  analyze(args: AnalyzeArgs): Promise<IpcResult<AnalysisResult>>
  /** Grava o .dangai. Resolve com o caminho usado, ou null se cancelou o dialogo. */
  saveProject(args: SaveProjectArgs): Promise<IpcResult<string | null>>
  /** Abre um .dangai. `path` null abre o dialogo; null de volta significa cancelado. */
  openProject(path: string | null): Promise<IpcResult<OpenedProject | null>>
  /** Rede de seguranca silenciosa no userData. Guarda de qual .dangai o trabalho veio. */
  autosaveProject(file: ProjectFile, projectPath: string | null): Promise<IpcResult<null>>
  /** O que sobrou da ultima sessao, se ainda abrir. */
  readAutosave(): Promise<IpcResult<OpenedProject | null>>
  clearAutosave(): Promise<IpcResult<null>>
  /** A pasta onde os projetos nascem (a das Configuracoes, ou Documentos\Dangai\Projetos). */
  pastaDosProjetos(): Promise<IpcResult<string>>
  /** Abre a pasta dos projetos no Explorer. */
  abrirPastaDosProjetos(): Promise<IpcResult<null>>
  /** Cria <pasta dos projetos>/<nome>.dangai, sem dialogo. Com o nome tomado, "<nome> (2)". */
  criarProjeto(nome: string, file: ProjectFile): Promise<IpcResult<string>>
  /**
   * O auto save: grava no proprio .dangai, sem dialogo. false = nao gravou (o
   * projeto perderia muito de uma vez; o estado fica na copia de seguranca ate o Ctrl+S).
   */
  gravarProjeto(path: string, file: ProjectFile): Promise<IpcResult<boolean>>
  /** Depois do render: o trabalho da etapa de audio sai do cache. Devolve os bytes liberados. */
  limparDepoisDoRender(edicao: EdicaoDeAudio | null, emUso: string[]): Promise<IpcResult<number>>
  getSettings(): Promise<IpcResult<PublicSettings>>
  saveSettings(patch: SettingsPatch): Promise<IpcResult<PublicSettings>>
  /** Assina o progresso do render. Devolve a funcao para cancelar a assinatura. */
  onRenderProgress(listener: (progress: RenderProgress) => void): () => void
  onAnalyzeProgress(listener: (message: string) => void): () => void
  /** Os modulos instalados (o Gerar recap), com o ligado e a config publica de cada um. */
  listarModulos(): Promise<IpcResult<ModuloPublico[]>>
  /** Liga ou desliga um modulo. Devolve a lista de novo. */
  ligarModulo(id: string, ligado: boolean): Promise<IpcResult<ModuloPublico[]>>
  /** As configuracoes foram gravadas (por qualquer um). Devolve a funcao que para. */
  onConfiguracoesMudaram(listener: () => void): () => void
  /** A ponte de cada modulo, por id. Ver modulos/registro.preload.ts. */
  modulos: PontesDosModulos
}

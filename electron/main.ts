import { app, BrowserWindow, clipboard, dialog, Menu, shell } from 'electron'
import { join } from 'node:path'
import { readdirSync } from 'node:fs'
import { registerIpc, textoDoRelatorio } from './ipc'
import { iniciarRegistro, registrar } from './services/registro'
import { aprenderDasPastas, configureMeuJeito } from './services/meu-jeito'
import { configureResumoDeManga } from './services/resumo-de-manga'
import { startMediaServer } from './services/media-server'
import { configureProjects } from './services/project'
import { configureRender } from './services/render'
import { aoMudarAsConfiguracoes, configureSettings } from './services/settings'
import { configureLibrary } from './services/library'
import { configureManga } from './services/manga'
import { configureFilmes } from './services/filmes'
import { configureNicknames } from './services/nicknames'
import { configureFavorites } from './services/favorites'
import { configureDescribe } from './services/describe'
import { configureTagger } from './services/tagger'
import { configureAlinhador } from './services/alinhador'
import { configureInverter } from './services/inverter'
import { configureSobreposicao } from './services/sobreposicao'
import { configureEdicaoDeAudio } from './services/edicao-de-audio'
import { configureVst, fecharJanelasDosPlugins } from './services/vst'
import { encerrarAncut } from './services/ancut/motor'
import { configurarMotorRuntime, encerrarMotorRuntime, iniciarMotorRuntime } from './services/ancut/runtime'
import { cancelarDownload } from './services/ancut/baixar'
import { configureAudio } from './services/audio'
import { configureSfx, ensureSfxDir } from './services/sfx'
import { configureFontes, ensureFontesDir } from './services/fontes'
import { configureUpscale, configureUpscaleCache } from './services/upscale'
import { configurarFaxina, limparAoSair } from './services/faxina'
import { cacheDir as cacheDoRender } from './services/assets'
import { encerrarPreparos } from './services/clips'
import { encerrarRosto } from './services/rosto'
import { startUpdater } from './services/updater'
import { configureWhisper, encerrarWhisper } from './services/whisper'
import { configureCabecas } from './services/cabecas'
import { configureFaces } from './services/faces'
import { configurePlanos } from './services/planos'
import { configureCenaDeAnime } from './services/cena-de-anime'
import { ligarModulosNoInicio, prepararModulos, registrarIpcDosModulos, segurarSaida } from './modulos'
import { MODULOS_DO_MAIN } from '../modulos/registro.main'

const isDev = !app.isPackaged

/*
 * TESTE EM DEV COM O DANGAI DELE ABERTO: outra pasta de dados, para um nao
 * gravar por cima das configuracoes e dos recentes do outro. So em dev.
 */
if (isDev && process.env.DANGAI_DADOS) app.setPath('userData', process.env.DANGAI_DADOS)

// Antes de tudo: o que der errado daqui em diante fica no registro (logs/dangai.log).
iniciarRegistro(app.getPath('userData'), app.getVersion())

/*
 * O COMPOSITOR DO REMOTION MORREU NO MEIO (um arquivo que ele nao consegue
 * abrir, como o .mp4 so de som com capa do ajk) e a escrita seguinte bate no
 * cano fechado: 'write EPIPE', sem ninguem para pegar. O Electron mostrava a
 * janela 'A JavaScript error occurred in the main process' por cima de tudo --
 * e o render ja tinha falhado, com o recado certo na barra. O EPIPE fica so no
 * log; qualquer outro erro continua aparecendo, como antes.
 */
process.on('uncaughtException', (err) => {
  if ((err as NodeJS.ErrnoException).code === 'EPIPE') {
    console.error('[main] EPIPE (um processo filho fechou antes da hora):', err)
    return
  }
  console.error('[main] erro nao tratado:', err)
  if (!app.isReady()) {
    dialog.showErrorBox('A JavaScript error occurred in the main process', err.stack ?? String(err))
    return
  }
  // Com o "Copiar relatorio": e o que a pessoa manda para quem vai consertar.
  void dialog
    .showMessageBox({
      type: 'error',
      title: 'Dangai',
      message: 'Deu um erro inesperado no Dangai.',
      detail: err.stack ?? String(err),
      buttons: ['OK', 'Copiar relatório'],
      defaultId: 0,
      noLink: true,
    })
    .then(({ response }) => {
      if (response === 1) clipboard.writeText(textoDoRelatorio({ erro: err.message }))
    })
})

function createWindow(): void {
  const window = new BrowserWindow({
    // useContentSize: as medidas abaixo valem para a area de conteudo, nao para
    // a moldura. Sem isto a barra de titulo do Windows come ~38px do layout.
    useContentSize: true,
    width: 1440,
    height: 900,
    minWidth: 1080,
    minHeight: 720,
    show: false,
    backgroundColor: '#0A0A0B',
    // No app empacotado o icone ja vem no executavel; isto e para a janela e a
    // barra de tarefas em desenvolvimento nao ficarem com o icone do Electron.
    icon: join(__dirname, '../../build/icon.png'),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  /*
   * F12 abre o devtools EM DESENVOLVIMENTO.
   *
   * Era a unica coisa do menu do Electron que fazia falta aqui. No app
   * empacotado ele nao existe: nao ha o que depurar do lado de quem usa.
   */
  if (isDev) {
    window.webContents.on('before-input-event', (_evento, entrada) => {
      if (entrada.type === 'keyDown' && entrada.key === 'F12') {
        window.webContents.toggleDevTools()
      }
    })
  }

  /*
   * Sem flash branco na abertura: mostra apenas quando ha algo para ver. E ja
   * MAXIMIZADA: "quero q agora sempre q abrir o programa ele ja abra em janela
   * cheia". Os 1440x900 acima ficam para quando ela sai do maximizado.
   */
  window.once('ready-to-show', () => {
    window.maximize()
    window.show()
  })

  /*
   * O console da janela vai para o mesmo registro: os erros do lado da tela
   * (um componente que quebrou, um recado vermelho) ficam junto dos do main.
   */
  window.webContents.on('console-message', (e) => {
    if (e.level === 'debug') return
    const onde = e.level === 'error' ? ` (${e.sourceId.split('/').pop()}:${e.lineNumber})` : ''
    registrar(e.level === 'warning' ? 'warn' : e.level, `[janela] ${e.message}${onde}`)
  })
  window.webContents.on('render-process-gone', (_e, detalhes) => {
    registrar('error', `[janela] a janela caiu: ${detalhes.reason} (codigo ${detalhes.exitCode})`)
  })

  // Nada de navegacao para fora da janela.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (isDev && devServerUrl) {
    void window.loadURL(devServerUrl)
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// O processo da GPU, um utilitario: quando um deles morre, a pista fica no registro.
app.on('child-process-gone', (_e, detalhes) => {
  registrar('error', `[processo] ${detalhes.type} caiu: ${detalhes.reason} (codigo ${detalhes.exitCode})`)
})

app.whenReady().then(async () => {
  /*
   * SEM MENU NENHUM, e nao apenas escondido.
   *
   * `autoHideMenuBar` esconde a barra mas o Alt continua revelando ela: no
   * Windows, apertar Alt joga o foco no menu do Electron -- "quando aperto alt
   * ta aparecendo as config do electron e ta bugando o zoom". E o Alt e
   * justamente o atalho de ampliar a timeline, entao os dois brigavam.
   *
   * Some junto o resto dos atalhos que vinham de graca e nao sao deste app:
   * recarregar, abrir o devtools, e o zoom do Chromium no Ctrl+/-/0, que
   * aumenta a INTERFACE inteira e nao tem nada a ver com ampliar a timeline.
   */
  /*
   * No macOS o menu FICA: la o Ctrl+C e o Ctrl+V de um campo de texto passam
   * pelos papeis do menu, e tira-lo deixaria o usuario sem copiar e colar. O
   * Alt tambem nao abre menu nenhum por la, entao nao ha o que consertar.
   */
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)

  // Antes da janela: os servicos publicam URLs assim que um arquivo entra.
  await startMediaServer()

  const userData = app.getPath('userData')

  /*
   * O Remotion decide onde guardar o Chrome do render subindo a partir de
   * process.cwd() ate achar um package.json, e nao expoe opcao nem variavel de
   * ambiente para sobrescrever isso.
   *
   * Num app instalado nao existe package.json acima do executavel, entao o
   * cache cairia na pasta de instalacao -- que some numa atualizacao e, numa
   * instalacao para todos os usuarios, nem tem permissao de escrita. Sem
   * permissao o download falha e o render cai no navegador do sistema, que e
   * ~3x mais lento, sem nenhum aviso.
   *
   * Fixar o cwd no userData resolve: o Chrome fica ao lado do modelo do
   * Whisper, sobrevive a atualizacao e sempre tem escrita. Nada no app usa
   * caminho relativo, entao mudar o cwd nao afeta mais nada.
   */
  process.chdir(userData)

  configureSettings(userData)
  configureMeuJeito(userData)
  configureResumoDeManga(userData)
  // O autosave mora no userData e nao ao lado do projeto: ele precisa existir
  // mesmo antes de haver um projeto com pasta propria.
  // A pasta padrao dos projetos fica nos Documentos dele (Documentos/Dangai/Projetos).
  configureProjects(userData, app.getPath('documents'))
  // Binario e modelo do Whisper ficam no userData: sobrevivem a atualizacao do
  // app e nao sujam a pasta do projeto.
  configureWhisper(join(userData, 'whisper'))
  // O cache da biblioteca tambem: a pasta de cenas do usuario e so leitura, e
  // nada do Dangai pode ser gravado dentro dela.
  configureLibrary(userData)
  configureManga(userData)
  configureFilmes()
  // Apelidos tambem: e escolha do usuario sobre a biblioteca dele, nao parte
  // dela -- a pasta de cenas continua sendo so leitura.
  configureNicknames(userData)
  configureFavorites(userData)
  configureTagger(userData)
  configureCenaDeAnime(userData)
  configureAlinhador(userData)
  configureInverter(userData)
  configureSobreposicao(userData)
  configureEdicaoDeAudio(userData)
  configureVst(userData)
  configureAudio(userData)
  configureDescribe(userData)

  // Os SFX moram no userData para o usuario poder trocar os arquivos: a pasta
  // do app some numa atualizacao e pode nem ter permissao de escrita.
  const sfxUserDir = join(userData, 'sfx')
  configureSfx({
    userDir: sfxUserDir,
    bundledDir: app.isPackaged
      ? join(process.resourcesPath, 'sfx')
      : join(app.getAppPath(), 'assets', 'sfx'),
  })
  ensureSfxDir()

  // As fontes das legendas seguem o mesmo desenho dos SFX: pasta no userData
  // onde ele larga os arquivos. O app nao vem com fonte nenhuma alem da
  // embutida -- fonte tem licenca, e a escolha do visual e dele.
  configureFontes(join(userData, 'fontes'))
  ensureFontesDir()

  // O modelo de upscale vai junto com o app (2,4 MB); os arquivos melhorados
  // vao para o userData, que e onde ha permissao de escrita.
  configureUpscale(
    app.isPackaged
      ? join(process.resourcesPath, 'upscale')
      : join(app.getAppPath(), 'assets', 'upscale'),
  )
  configureUpscaleCache(userData)
  // Os recortes 9:16 e as cenas melhoradas levam o id sorteado na importacao:
  // so valem nesta sessao, e saem quando a janela fecha (ver services/faxina).
  configurarFaxina([cacheDoRender, join(userData, 'upscale')])

  // O cascade de rosto de anime: 247 KB soltos junto do app, como os SFX.
  configureFaces(
    app.isPackaged
      ? join(process.resourcesPath, 'vision', 'anime-face.xml')
      : join(app.getAppPath(), 'assets', 'vision', 'anime-face.xml'),
  )
  // (2.30) O detector de cabeca: o enquadramento, o close na Biblioteca e o Conferir.
  configureCabecas(join(app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'assets'), 'vision', 'cabeca.onnx'))
  configurePlanos(userData)

  configureRender({
    appPath: app.getAppPath(),
    prebuiltBundle: app.isPackaged
      ? join(process.resourcesPath, 'remotion')
      : join(app.getAppPath(), 'out', 'remotion'),
    defaultSfxDir: sfxUserDir,
    binariesDirectory: app.isPackaged ? findCompositorDir() : null,
  })

  // Os modulos (o Gerar recap): configurados antes do IPC, com os canais
  // deles depois dos do nucleo, e ligados so depois da janela. Um modulo que
  // quebra fica de fora; o Dangai abre do mesmo jeito.
  prepararModulos(MODULOS_DO_MAIN, {
    userData,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    empacotado: app.isPackaged,
    versaoDoApp: app.getVersion(),
  })

  // (23/11) O motor de cortes do Dangai: o codigo vem no instalador, o Python e baixado pela tela.
  configurarMotorRuntime({
    userData,
    appPath: app.getAppPath(),
    resourcesPath: process.resourcesPath,
    empacotado: app.isPackaged,
    versaoDoApp: app.getVersion(),
  })

  registerIpc()
  registrarIpcDosModulos()
  // Configuracoes gravadas (pela tela, por um modulo, pelo dialogo da
  // biblioteca): a janela fica sabendo -- os modulos ouvem pela fachada.
  aoMudarAsConfiguracoes(() => {
    for (const janela of BrowserWindow.getAllWindows()) janela.webContents.send('nucleo:configuracoes-mudaram')
  })
  createWindow()
  void ligarModulosNoInicio()
  // Restos de um Remover, a conta na GPU quando o driver muda e a atualizacao sozinha dos pacotes.
  iniciarMotorRuntime()
  // O "Do meu jeito" le os projetos que ainda nao conhece, sem atrasar a janela.
  setTimeout(() => void aprenderDasPastas().catch((err: unknown) => console.warn('[meu-jeito] varredura:', err)), 5000)

  // Com catch: sem ele, uma falha aqui vira UnhandledPromiseRejection no
  // stdout do processo main -- que ninguem le -- e a atualizacao simplesmente
  // nunca acontece, em silencio.
  startUpdater(() => BrowserWindow.getAllWindows(), app.isPackaged).catch((err: unknown) => {
    console.error('[updater] nao pode iniciar:', err)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

/*
 * O Whisper vai junto ao sair.
 *
 * O whisper-cli e filho deste processo, mas o Windows nao o mata junto: em
 * 12/09/2026 sobraram 24 deles segurando 20,4 GB depois de a janela fechar, e
 * so o Gerenciador de Tarefas resolveu. Quem cria o processo tem a obrigacao
 * de leva-lo embora.
 */
// Um modulo pode segurar a saida (um download, um motor fechando), com teto.
app.on('before-quit', (evento) => segurarSaida(evento, () => app.quit()))
app.on('before-quit', encerrarWhisper)
app.on('before-quit', encerrarPreparos)
app.on('before-quit', encerrarRosto)
// A janela de um plugin (o Fresh Air) e outro programa: fecha junto com o Dangai.
app.on('before-quit', fecharJanelasDosPlugins)
// (20/11) O motor do AnCut e o download do B-roll nao ficam orfaos segurando a placa e a rede.
app.on('before-quit', () => {
  encerrarAncut()
  cancelarDownload()
  // A instalacao do motor para e guarda onde parou (o Continuar retoma).
  encerrarMotorRuntime()
})
// Depois de tudo fechado: os arquivos de trabalho desta sessao (ver services/faxina).
app.on('will-quit', () => {
  limparAoSair()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/**
 * Acha a pasta do compositor do Remotion desempacotada ao lado do asar.
 *
 * O nome do pacote muda por plataforma e ABI (compositor-win32-x64-msvc,
 * compositor-darwin-arm64, compositor-linux-x64-gnu...). Procurar pelo prefixo
 * e mais confiavel que montar o nome na mao -- so existe um por build.
 */
function findCompositorDir(): string | null {
  const base = join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', '@remotion')
  try {
    const match = readdirSync(base).find((name) => name.startsWith('compositor-'))
    return match ? join(base, match) : null
  } catch {
    return null
  }
}

import { spawn } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { join } from 'node:path'
import { availableParallelism, tmpdir } from 'node:os'
import type { Segment, Transcript, Word } from '@shared/contract'
import { cutCandidatesFrom } from '@shared/plan'
import { ffmpegPath } from './ffmpeg-path'
import type { Settings } from './settings'

/**
 * Transcricao local com whisper.cpp.
 *
 * Usa o binario pre-compilado oficial em vez do nodejs-whisper: aquele compila
 * o whisper.cpp na instalacao, o que no Windows exige o Visual Studio Build
 * Tools e falha na cara do usuario. Aqui e um .exe baixado uma vez.
 *
 * Nada sai da maquina nesta etapa -- o audio nunca vai para lugar nenhum.
 */

const WHISPER_VERSION = 'v1.9.1'
const BINARY_URL = `https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_VERSION}/whisper-bin-x64.zip`

const MODEL_URLS: Readonly<Record<Settings['whisperModel'], string>> = {
  base: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
  small: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
  medium: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-medium.bin',
}

/** Tamanho aproximado, so para a mensagem de progresso fazer sentido. */
const MODEL_SIZE_MB: Readonly<Record<Settings['whisperModel'], number>> = {
  base: 142,
  small: 466,
  medium: 1500,
}

export type WhisperProgress = (message: string) => void

/**
 * Todo whisper-cli vivo, para que exista alguem capaz de mata-los.
 *
 * Em 12/09/2026 a Biblioteca disparou a leitura do roteiro varias vezes
 * seguidas. Cada chamada subia um whisper-cli proprio, cada um carregando o
 * modelo inteiro na memoria: 24 processos, 20,4 GB de RAM, a maquina no chao.
 * Fechar a janela nao adiantava -- nada aqui sabia que eles existiam, e eles
 * sobreviviam ao app. So o Gerenciador de Tarefas resolvia.
 *
 * O processo e filho DESTE processo: quem o criou tem a obrigacao de saber
 * dele e de leva-lo junto ao sair.
 */
const vivos = new Set<ReturnType<typeof spawn>>()

/** Alguma transcricao andando agora (o corte do rosto cede o processador a ela). */
export const whisperOcupado = (): boolean => vivos.size > 0

function registrar(child: ReturnType<typeof spawn>, corrida?: Corrida): void {
  vivos.add(child)
  corrida?.filhos.add(child)
  child.on('close', () => {
    vivos.delete(child)
    corrida?.filhos.delete(child)
  })
  // Cancelada enquanto este processo nascia: ele nao chega a trabalhar.
  if (corrida?.cancelada) child.kill()
}

/**
 * UMA TRANSCRICAO EM ANDAMENTO, com os processos dela -- para cancelar so
 * ela, e nao todas (o encerrarWhisper mata tudo).
 */
interface Corrida {
  filhos: Set<ReturnType<typeof spawn>>
  cancelada: boolean
  desistir: ((motivo: Error) => void) | null
}

/** O erro de quem desistiu (signal abortado). */
export function transcricaoCancelada(): Error {
  const erro = new Error('Transcrição cancelada')
  erro.name = 'AbortError'
  return erro
}

function cancelarCorrida(corrida: Corrida): void {
  corrida.cancelada = true
  for (const child of corrida.filhos) {
    try {
      child.kill()
    } catch {
      /* ja morreu sozinho */
    }
  }
  corrida.desistir?.(transcricaoCancelada())
}

/**
 * As transcricoes pendentes, para que cancelar RESOLVA cada uma delas.
 *
 * Matar o processo nao basta. Quando nao ha processo para matar -- o cancelar
 * caiu entre duas etapas, ou durante o download do modelo -- a promessa fica
 * pendurada para sempre. E como a fila e serial, TODA transcricao seguinte
 * espera atras dela em silencio: sem processo rodando, sem CPU, e sem mensagem
 * nova na tela, entao a interface segue mostrando o ultimo aviso para sempre.
 *
 * O sintoma disso e cruel justamente por ser silencioso -- parece que o app
 * travou numa etapa que ja terminou.
 */
const pendentes = new Set<(motivo: Error) => void>()

/**
 * Mata o que estiver rodando E DESTRAVA A FILA.
 *
 * Chamado ao fechar o app e pelo botao de cancelar. Depois daqui nao sobra
 * nada pendurado: nem processo, nem promessa, nem lugar na fila. A proxima
 * transcricao comeca do zero, e nao atras de um fantasma.
 */
export function encerrarWhisper(): void {
  for (const child of vivos) {
    try {
      child.kill()
    } catch {
      /* ja morreu sozinho */
    }
  }
  vivos.clear()

  const aguardando = [...pendentes]
  pendentes.clear()
  for (const desistir of aguardando) desistir(new Error('Transcrição cancelada'))

  // A fila recomeca limpa, e o registro de compartilhamento tambem: uma entrada
  // que nunca resolve nao pode continuar recebendo caronas.
  fila = Promise.resolve()
  emAndamento.clear()
}

let baseDir: string | null = null

export function configureWhisper(dir: string): void {
  baseDir = dir
}

function requireBaseDir(): string {
  if (!baseDir) throw new Error('Whisper não configurado')
  return baseDir
}

export function binaryPath(): string {
  return join(requireBaseDir(), 'Release', 'whisper-cli.exe')
}

export function modelPath(model: Settings['whisperModel']): string {
  return join(requireBaseDir(), `ggml-${model}.bin`)
}

export function isWhisperReady(model: Settings['whisperModel']): boolean {
  return existsSync(binaryPath()) && existsSync(modelPath(model))
}

/**
 * Transcreve com timestamps por palavra.
 *
 * Devolve null em vez de lancar quando o Whisper simplesmente nao esta
 * disponivel -- e o chamador cai no fallback de silencio. Erro de verdade
 * (audio corrompido, binario quebrado) continua lancando.
 */
/**
 * As transcricoes em andamento, por audio+modelo+vocabulario.
 *
 * Duas chamadas para o MESMO audio nao sao duas tarefas: sao duas pessoas
 * esperando a mesma resposta. Antes cada uma subia o seu whisper-cli para
 * chegar, minutos depois, exatamente ao mesmo texto -- e era isso que
 * multiplicava 850 MB por quantas vezes a tela pedisse.
 */
const emAndamento = new Map<
  string,
  {
    promessa: Promise<Transcript | null>
    ouvintes: Set<WhisperProgress>
    corrida: Corrida
    /** Quantos pedidos ainda esperam esta transcricao. Zero = ninguem: ela morre. */
    interessados: number
  }
>()

/**
 * Um whisper-cli de cada vez, em fila.
 *
 * Rede para o caso que o compartilhamento nao cobre: audios diferentes pedidos
 * ao mesmo tempo. Nao custa velocidade -- o whisper.cpp ja usa todos os nucleos
 * e dois em paralelo so disputam CPU enquanto dobram a memoria.
 */
let fila: Promise<unknown> = Promise.resolve()

function enfileirar<T>(tarefa: () => Promise<T>): Promise<T> {
  // O catch mantem a fila andando: uma transcricao que falha nao pode travar
  // para sempre a proxima.
  const proxima = fila.catch(() => {}).then(tarefa)
  fila = proxima.catch(() => {})
  return proxima
}

export function transcribe(
  audioPath: string,
  model: Settings['whisperModel'],
  onProgress: WhisperProgress,
  vocabulary: readonly string[] = [],
  /**
   * DESISTIR DESTE PEDIDO (cancelar a importacao, por exemplo). O pedido sai
   * na hora com AbortError; o whisper-cli so morre quando NINGUEM mais espera
   * a mesma transcricao -- quem entrou de carona continua recebendo.
   */
  signal?: AbortSignal,
): Promise<Transcript | null> {
  if (signal?.aborted) return Promise.reject(transcricaoCancelada())
  const chave = JSON.stringify([model, audioPath, [...vocabulary].sort()])

  let entrada = emAndamento.get(chave)
  if (!entrada) {
    const ouvintes = new Set<WhisperProgress>()
    const avisarTodos: WhisperProgress = (message) => {
      for (const ouvinte of ouvintes) ouvinte(message)
    }
    const corrida: Corrida = { filhos: new Set(), cancelada: false, desistir: null }
    const promessa = enfileirar(
      () =>
        /*
         * A tarefa corre contra um DESISTIR.
         *
         * Sem isso, cancelar so mata processo -- e uma etapa sem processo nenhum
         * deixaria esta promessa pendurada, travando a fila inteira atras dela.
         */
        new Promise<Transcript | null>((resolve, reject) => {
          // Cancelada ainda na fila: nem comeca.
          if (corrida.cancelada) return reject(transcricaoCancelada())
          const desistir = (motivo: Error): void => reject(motivo)
          pendentes.add(desistir)
          corrida.desistir = desistir
          transcrever(audioPath, model, avisarTodos, vocabulary, corrida)
            .then(resolve, reject)
            .finally(() => {
              pendentes.delete(desistir)
              corrida.desistir = null
            })
        }),
    ).finally(() => {
      if (emAndamento.get(chave)?.corrida === corrida) emAndamento.delete(chave)
    })
    entrada = { promessa, ouvintes, corrida, interessados: 0 }
    emAndamento.set(chave, entrada)
  }

  // Entra (ou entra de carona): recebe o mesmo andamento e a mesma resposta.
  const e = entrada
  e.ouvintes.add(onProgress)
  e.interessados++
  let saiu = false
  const sair = (): void => {
    if (saiu) return
    saiu = true
    e.ouvintes.delete(onProgress)
    e.interessados--
  }
  if (!signal) return e.promessa.finally(sair)

  return new Promise<Transcript | null>((resolve, reject) => {
    const aoAbortar = (): void => {
      sair()
      reject(transcricaoCancelada())
      if (e.interessados === 0) {
        // Ninguem mais espera: a transcricao morre, e um pedido novo comeca do zero.
        if (emAndamento.get(chave) === e) emAndamento.delete(chave)
        cancelarCorrida(e.corrida)
      }
    }
    signal.addEventListener('abort', aoAbortar, { once: true })
    e.promessa
      .then(resolve, reject)
      .finally(() => {
        signal.removeEventListener('abort', aoAbortar)
        sair()
      })
  })
}

async function transcrever(
  audioPath: string,
  model: Settings['whisperModel'],
  onProgress: WhisperProgress,
  vocabulary: readonly string[],
  corrida?: Corrida,
): Promise<Transcript | null> {
  const seguir = (): void => {
    if (corrida?.cancelada) throw transcricaoCancelada()
  }
  if (!isWhisperReady(model)) {
    const installed = await tryInstall(model, onProgress)
    if (!installed) return null
  }
  seguir()

  // O whisper.cpp so aceita WAV PCM 16kHz mono.
  const wav = join(tmpdir(), `dangai-whisper-${Date.now()}.wav`)
  try {
    onProgress('Preparando o áudio...')
    await toWav16k(audioPath, wav, corrida)
    seguir()

    onProgress(`Transcrevendo com Whisper (${model})...`)
    const jsonPath = `${wav}.json`
    await runWhisper(wav, model, onProgress, buildVocabularyPrompt(vocabulary), corrida)
    seguir()

    if (!existsSync(jsonPath)) {
      throw new Error('O Whisper terminou sem gerar a transcrição.')
    }

    return parseWhisperJson(readFileSync(jsonPath, 'utf8'))
  } finally {
    rmSync(wav, { force: true })
    rmSync(`${wav}.json`, { force: true })
  }
}

function toWav16k(input: string, output: string, corrida?: Corrida): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      ffmpegPath,
      ['-y', '-hide_banner', '-loglevel', 'error', '-i', input,
       '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', output],
      { windowsHide: true },
    )
    registrar(child, corrida)
    let stderr = ''
    child.stderr.on('data', (c: Buffer) => (stderr += c.toString()))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`Conversão para WAV falhou: ${stderr.trim()}`)),
    )
  })
}

/**
 * Enviesa o Whisper com os nomes proprios que o video provavelmente cita.
 *
 * Nome de personagem de anime e justamente o que o modelo mais erra em
 * portugues -- "Cell" sai como "céu", "Zoro" como "zorro". E sao exatamente as
 * palavras que a IA usa para casar imagem com trecho da narracao, entao errar
 * ali degrada a distribuicao das cenas.
 *
 * O vocabulario sai dos nomes dos arquivos de imagem, que o usuario ja
 * escolheu: "gohan-ssj2.png" vira a dica "gohan". Nao custa nada e nao pede
 * nada a mais dele.
 */
export function buildVocabularyPrompt(fileNames: readonly string[]): string {
  const words = new Set<string>()

  for (const name of fileNames) {
    const stem = name.replace(/\.[^.]+$/, '')
    for (const token of stem.split(/[^\p{L}]+/u)) {
      // Descarta o generico ("cena", "print") e fragmento curto demais.
      if (token.length < 3) continue
      if (/^(cena|scene|print|img|image|foto|shot|frame|screenshot)$/i.test(token)) continue
      words.add(token.toLowerCase())
    }
  }

  if (words.size === 0) return ''
  // O prompt inicial do whisper.cpp e tratado como texto anterior; uma frase
  // com os nomes funciona melhor que uma lista solta.
  return `Recap de anime. Nomes citados: ${[...words].join(', ')}.`
}

function runWhisper(
  wavPath: string,
  model: Settings['whisperModel'],
  onProgress: WhisperProgress,
  vocabularyPrompt: string,
  corrida?: Corrida,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      binaryPath(),
      [
        '-m', modelPath(model),
        '-f', wavPath,
        '-l', 'pt',
        // Timestamps por palavra: e o que permite garantir que nenhum corte
        // cai no meio de uma palavra.
        '--output-json-full',
        '--output-file', wavPath,
        '--print-progress',
        '--no-prints',
        // O padrao dele sao 4, e o texto sai identico: 3 min de fala, 52 s com 4 e 38 com 8.
        '-t', String(Math.max(4, Math.round(availableParallelism() / 2))),
        ...(vocabularyPrompt ? ['--prompt', vocabularyPrompt] : []),
      ],
      { windowsHide: true, cwd: requireBaseDir() },
    )
    registrar(child, corrida)

    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString()
      stderr += text
      const match = /progress\s*=\s*(\d+)%/.exec(text)
      if (match) onProgress(`Transcrevendo com Whisper... ${match[1]}%`)
    })

    child.on('error', (err) =>
      reject(new Error(`Não foi possível executar o Whisper: ${err.message}`)),
    )
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`Whisper falhou: ${stderr.trim().split('\n').slice(-2).join(' ')}`))
    })
  })
}

interface WhisperJsonToken {
  text?: string
  offsets?: { from?: number; to?: number }
}
interface WhisperJsonSegment {
  text?: string
  offsets?: { from?: number; to?: number }
  tokens?: WhisperJsonToken[]
}

/**
 * Junta os tokens do Whisper em palavras.
 *
 * O modelo trabalha com BPE, nao com palavras: "Bem-vindos" sai como
 * " Bem", "-", "v", "ind", "os". Tratar token como palavra quebra tudo que
 * depende de palavra -- a legenda fica em pedacos e o alinhamento dos cortes
 * passa a mirar fronteiras que nao existem na fala.
 *
 * O sinal de inicio de palavra e o espaco a esquerda do token, entao NAO da
 * para dar trim antes de decidir. A palavra comeca no primeiro token e termina
 * no ultimo.
 */
function mergeTokensIntoWords(tokens: readonly WhisperJsonToken[]): Word[] {
  const words: Word[] = []
  let buffer = ''
  let start = 0
  let end = 0

  const flush = (): void => {
    const text = buffer.trim()
    if (text.length > 0) words.push({ text, start, end })
    buffer = ''
  }

  for (const token of tokens) {
    const raw = token.text ?? ''
    const from = token.offsets?.from
    const to = token.offsets?.to

    // Tokens especiais do modelo vem entre colchetes; nao sao fala.
    if (raw.trim().length === 0 || raw.trimStart().startsWith('[')) continue
    if (typeof from !== 'number' || typeof to !== 'number') continue

    if (raw.startsWith(' ') || buffer.length === 0) {
      flush()
      start = from / 1000
    }
    buffer += raw
    end = to / 1000
  }
  flush()

  return words
}

export function parseWhisperJson(raw: string): Transcript {
  const parsed: unknown = JSON.parse(raw)
  const root = parsed as { transcription?: WhisperJsonSegment[] }
  const rows = Array.isArray(root.transcription) ? root.transcription : []

  const segments: Segment[] = []
  const words: Word[] = []

  for (const row of rows) {
    const from = row.offsets?.from
    const to = row.offsets?.to
    const text = row.text?.trim() ?? ''
    if (typeof from !== 'number' || typeof to !== 'number' || text.length === 0) continue

    segments.push({ start: from / 1000, end: to / 1000, text })
    words.push(...mergeTokensIntoWords(row.tokens ?? []))
  }

  if (segments.length === 0) {
    throw new Error('O Whisper não encontrou fala no áudio.')
  }

  return {
    source: 'whisper',
    words,
    segments,
    text: segments.map((segment) => segment.text).join(' ').replace(/\s+/g, ' ').trim(),
    cutCandidates: cutCandidatesFrom(words, segments),
  }
}

// ------------------------------------------------------------------ instalacao

/**
 * Baixa binario e modelo na primeira vez. Sem internet devolve false e o app
 * segue pelo fallback de silencio -- transcrever e um ganho, nao um requisito.
 */
/**
 * Uma instalacao por vez, compartilhada: o "Preparar o Dangai" e uma
 * transcricao pedindo juntos brigariam pelo mesmo .part.
 */
let instalando: Promise<boolean> | null = null

function tryInstall(model: Settings['whisperModel'], onProgress: WhisperProgress): Promise<boolean> {
  instalando ??= instalar(model, onProgress).finally(() => {
    instalando = null
  })
  return instalando
}

/** Baixa ja, sem transcrever nada: o "Preparar o Dangai" da tela inicial. */
export function prepararWhisper(model: Settings['whisperModel'], onProgress: WhisperProgress): Promise<boolean> {
  return isWhisperReady(model) ? Promise.resolve(true) : tryInstall(model, onProgress)
}

/** Quanto o modelo pesa, para a tela dizer o tamanho antes de baixar. */
export function tamanhoDoWhisperMb(model: Settings['whisperModel']): number {
  return MODEL_SIZE_MB[model]
}

async function instalar(
  model: Settings['whisperModel'],
  onProgress: WhisperProgress,
): Promise<boolean> {
  try {
    const dir = requireBaseDir()
    mkdirSync(dir, { recursive: true })

    if (!existsSync(binaryPath())) {
      onProgress('Baixando o Whisper...')
      const zip = join(dir, 'whisper-bin.zip')
      await download(BINARY_URL, zip, () => onProgress('Baixando o Whisper...'))
      await unzip(zip, dir)
      rmSync(zip, { force: true })
    }

    if (!existsSync(modelPath(model))) {
      const totalMb = MODEL_SIZE_MB[model]
      await download(MODEL_URLS[model], modelPath(model), (mb) =>
        onProgress(`Baixando o modelo ${model}... ${mb}/${totalMb} MB`),
      )
    }

    return isWhisperReady(model)
  } catch {
    return false
  }
}

async function download(
  url: string,
  target: string,
  onBytes: (megabytes: number) => void,
): Promise<void> {
  const response = await fetch(url, { redirect: 'follow' })
  if (!response.ok || !response.body) {
    throw new Error(`download falhou: ${response.status}`)
  }

  // Baixa para .part e renomeia no fim: um download interrompido nunca deixa
  // um arquivo pela metade que pareca valido na proxima abertura.
  const partial = `${target}.part`
  let downloaded = 0
  let lastReport = 0

  const source = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0])
  source.on('data', (chunk: Buffer) => {
    downloaded += chunk.length
    const mb = Math.floor(downloaded / 1_000_000)
    if (mb > lastReport) {
      lastReport = mb
      onBytes(mb)
    }
  })

  await pipeline(source, createWriteStream(partial))
  renameSync(partial, target)
}

/** Expande o zip com o utilitario do proprio Windows -- sem dependencia nova. */
function unzip(zipPath: string, target: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command',
       `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${target}' -Force`],
      { windowsHide: true },
    )
    let stderr = ''
    child.stderr.on('data', (c: Buffer) => (stderr += c.toString()))
    child.on('error', reject)
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`Expand-Archive falhou: ${stderr.trim()}`)),
    )
  })
}

/** Tamanho em disco do que ja foi baixado, para a tela de settings. */
export function installedSize(model: Settings['whisperModel']): number {
  let total = 0
  for (const path of [binaryPath(), modelPath(model)]) {
    try {
      total += statSync(path).size
    } catch {
      /* nao baixado ainda */
    }
  }
  return total
}

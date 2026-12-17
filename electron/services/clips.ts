import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { constants, setPriority } from 'node:os'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { medidasAtuais } from './formato'
import { ffmpegPath } from './ffmpeg-path'
import { comConversaoHdr, curvaHdrPeloFfmpeg, type CurvaHdr } from './cor-hdr'

/**
 * Clipe de video como fonte de um bloco.
 *
 * O ponto inteiro deste arquivo e o pre-corte na IMPORTACAO, e ele nao e um
 * detalhe de desempenho -- e o que torna o recurso viavel. Medido em 2026-07-28
 * num video de 48 blocos e 64s, o mesmo render:
 *
 *   clipe cru 1920x1080 publicado inteiro ....... o Chrome recorta a cada frame
 *   clipe pre-cortado na resolucao nativa ....... 1.77x mais rapido
 *
 * Com o pre-corte, um video inteiro de clipe custa 50s contra 47s do mesmo video
 * so com print. Sem ele, dobra. A conversao custa 0.28s por clipe, uma vez.
 *
 * A resolucao do recorte importa e nao e obvia: um 1920x1080 cortado em 9:16 tem
 * so 608x1080 de pixels uteis, o que ja e MENOR que o quadro de render de
 * 1242x2208. Converter para 1242x2208 -- que foi a primeira tentativa -- amplia
 * 608 para 1242 e paga para decodificar pixel sem informacao: sai 2x mais LENTO
 * que nao converter nada. O recorte tem que ficar na resolucao nativa e deixar a
 * ampliacao para o Chrome, que faria isso de qualquer jeito.
 */

/** Onde ficam as conversoes. Mesma pasta do cache de imagem, mesma vida util. */
let cacheDir = ''

export function configureClips(dir: string): void {
  cacheDir = dir
}

export interface ClipInfo {
  width: number
  height: number
  durationSec: number
  /** Marcado como HDR, e em que curva: quadro solto precisa de conversao de cor. */
  hdr: CurvaHdr | false
  /**
   * H.264 em yuv420p num .mp4: o preview e o render tocam o arquivo como ele
   * e, sem recodificar (ver makeClipRenderReady). Opcional: sondagem antiga.
   */
  tocaDireto?: boolean
  /** O Chrome abre este arquivo como ele veio (o container e o codec): serve de previa enquanto a copia e feita. */
  chromeAbre?: boolean
  /** Saiu da camera de um celular, sem passar por editor nenhum. */
  celular?: boolean
}

/** (17/12) Daqui para cima a copia e feita por tras, com o original na tela (ver importClip). */
export const CLIPE_LONGO_SEC = 45
/** Clipe longo sai nos quadros do video: a gravacao do iPhone tem 60 por segundo, e 2/3 do trabalho ia para o lixo. */
const quadrosDoLongo = (durationSec: number): string => (durationSec > CLIPE_LONGO_SEC ? 'fps=24000/1001,' : '')

/**
 * Dimensoes e duracao, lidas do proprio ffmpeg.
 *
 * O projeto nao embarca ffprobe -- so ffmpeg-static. Um `-i` sem saida faz o
 * ffmpeg descrever a entrada no stderr e sair com erro; e o modo suportado de
 * sondar sem um segundo binario de 70MB no instalador.
 */
/**
 * Dimensao e duracao nao mudam enquanto o app esta aberto, e o reenquadramento
 * sondaria de novo a cada vez que o usuario solta o arraste. A memoria evita um
 * processo de ffmpeg por arraste.
 *
 * Nao e o gargalo, e medir deixou isso claro: reenquadrar continuou em ~0.7s com
 * e sem ela, porque quem custa e a conversao. Fica por ser um processo a menos,
 * nao por ser rapida -- o ganho de verdade viria de converter so o trecho que o
 * bloco usa, e isso so vale quando o clipe chegar mais longo que o bloco.
 */
const sondados = new Map<string, ClipInfo>()

/** O arquivo so tem SOM (no maximo uma capa): nao serve como imagem de video. */
export class ErroSoSom extends Error {
  constructor(path: string) {
    super(`"${basename(path)}" só tem som, sem imagem de vídeo.`)
    this.name = 'ErroSoSom'
  }
}

export async function probeClip(path: string): Promise<ClipInfo> {
  // A data entra na chave: o arquivo recortado com o app aberto e outro clipe.
  let chave = path
  try {
    chave = `${path}|${statSync(path).mtimeMs}`
  } catch {
    /* sem stat: o ffmpeg abaixo da o erro de verdade */
  }
  const lembrado = sondados.get(chave)
  if (lembrado) return lembrado

  const saida = await runFfmpeg(['-hide_banner', '-i', path], { aceitaFalha: true })

  /*
   * A medida vem de um stream de VIDEO DE VERDADE. Meme baixado da internet
   * costuma ser so som com a miniatura grudada como CAPA ("attached pic"):
   * aqui a capa passava por imagem, o clipe entrava na faixa de video, e o
   * render quebrava no compositor do Remotion ("No video stream found" /
   * "expected pts") -- foi o erro do ajk.
   */
  const dimensao = saida
    .split('\n')
    .filter((linha) => /Stream #.*Video:/.test(linha) && !/attached pic/i.test(linha))
    .map((linha) => /,\s(\d{2,5})x(\d{2,5})[\s,]/.exec(linha))
    .find((m) => m !== null)
  const duracao = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(saida)
  if (!dimensao && /Stream #.*Audio:/.test(saida)) throw new ErroSoSom(path)
  if (!dimensao || !duracao) {
    throw new Error('não foi possível ler dimensoes ou duração')
  }

  /*
   * O celular grava deitado e anota "vire 90 graus"; o ffmpeg e o Chrome viram
   * sozinhos. Sem isto, o video em pe do iPhone entrava como deitado.
   */
  const giro = Math.abs(Math.round(Number(/rotation of (-?[\d.]+) degrees/.exec(saida)?.[1] ?? 0))) % 180 === 90
  const width = Number(dimensao[giro ? 2 : 1])
  const height = Number(dimensao[giro ? 1 : 2])
  const durationSec =
    Number(duracao[1]) * 3600 + Number(duracao[2]) * 60 + Number(duracao[3])

  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error('duração inválida')
  }

  const linhaDoVideo = saida.split('\n').find((linha) => /Stream #.*Video:/.test(linha) && !/attached pic/i.test(linha)) ?? ''
  const tocaDireto = /\.(mp4|m4v)$/i.test(path) && /Video:\s*h264\b/i.test(linhaDoVideo) && /\byuv420p\b/.test(linhaDoVideo) && !giro
  const chromeAbre = /\.(mp4|m4v|mov|webm)$/i.test(path) && /Video:\s*(h264|hevc|vp8|vp9|av1)\b/i.test(linhaDoVideo)
  const celular = /com\.apple\.quicktime\.(make|model)|com\.android\.version/i.test(saida)
  const info: ClipInfo = { width, height, durationSec, hdr: curvaHdrPeloFfmpeg(linhaDoVideo), tocaDireto, chromeAbre, celular }
  sondados.set(chave, info)
  return info
}

/**
 * O VIDEO PRONTO: medidas, duracao e se tem audio -- sem audio nao ha o que
 * legendar, e a fala dele e que vira a narracao do projeto.
 */
export async function sondarVideoPronto(
  path: string,
): Promise<{ width: number; height: number; durationSec: number; temAudio: boolean; celular: boolean }> {
  const info = await probeClip(path)
  const saida = await runFfmpeg(['-hide_banner', '-i', path], { aceitaFalha: true })
  return { width: info.width, height: info.height, durationSec: info.durationSec, temAudio: /Stream #.*Audio:/.test(saida), celular: info.celular === true }
}

/*
 * O CLIPE HDR VIRA VIDEO COMUM, uma vez, na importacao.
 *
 * O preview toca no Chrome, que converte o HDR sozinho -- e a cor fica certa.
 * Mas o render tira os quadros do arquivo com o ffmpeg do Remotion, e la a
 * conversao NAO acontecia: medido com um clipe do Cyberpunk Edgerunners, o MP4
 * final saia lavado enquanto o preview estava certo. Convertendo o clipe antes
 * de tudo, o preview, o render, a tela dividida, o invertido e as miniaturas
 * passam a usar o MESMO arquivo, ja em cores de video comum.
 *
 * A copia fica no cache, pela chave caminho+tamanho+data; clipe que nao e HDR
 * volta como esta, sem custo nenhum.
 */
const emConversao = new Map<string, Promise<string>>()

export async function versaoSdr(path: string, porTras?: PorTras): Promise<string> {
  const info = await probeClip(path)
  if (!info.hdr) return path
  const st = statSync(path)
  const chave = createHash('sha1').update(`${path}|${st.size}|${st.mtimeMs}`).digest('hex').slice(0, 24)
  // sdr3: o HLG do iPhone ganhou a tabela dele, e o clipe longo os quadros do video. O resto nao refaz nada.
  const alvo = join(cacheDir, `${info.hdr === 'hlg' || info.durationSec > CLIPE_LONGO_SEC ? 'sdr3' : 'sdr2'}-${chave}.mp4`)
  if (existsSync(alvo) && statSync(alvo).size > 1000) return alvo
  const andando = emConversao.get(alvo)
  if (andando) return andando
  const trabalho = (async () => {
    mkdirSync(cacheDir, { recursive: true })
    const parcial = `${alvo}.part.mp4`
    await runFfmpeg([
      '-hide_banner', '-loglevel', 'error',
      '-i', path,
      '-an',
      // A conversao calibrada contra o Chrome, e de volta para YUV pelo BT.709.
      '-vf', `${quadrosDoLongo(info.durationSec)}${comConversaoHdr(info.hdr, 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p')}`,
      '-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      // Marcado como video comum: quem ler depois nao converte de novo.
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-y', parcial,
    ], { porTras, duracao: info.durationSec })
    renameSync(parcial, alvo)
    return alvo
  })()
  emConversao.set(alvo, trabalho)
  try {
    return await trabalho
  } finally {
    emConversao.delete(alvo)
  }
}

/**
 * Menor webp que ainda pode ser uma imagem de verdade.
 *
 * Existe porque o ffmpeg NAO reclama quando o instante pedido cai depois do fim
 * do clipe: ele sai com codigo 0 e deixa um arquivo de 8 bytes. Sem esta
 * conferencia o arquivo vazio ia para o cache e a cena ficava preta na esteira
 * para sempre, sem nenhum erro em lugar nenhum.
 */
const THUMB_MINIMO_BYTES = 200

/**
 * Miniatura sendo gerada agora, pelo arquivo de destino.
 *
 * O importImages importa 3 a 3, e o mesmo mp4 em dois blocos vizinhos pede a
 * mesma miniatura duas vezes ao mesmo tempo. Sem isto, a segunda chamada
 * achava o .webp da primeira ainda no meio da gravacao (menos de 200 bytes),
 * tratava como "vazio guardado" e tentava apagar com o ffmpeg segurando o
 * arquivo: EPERM no Windows, e o projeto inteiro nao abria. Quem chega depois
 * espera a mesma promessa.
 */
const emMiniatura = new Map<string, Promise<string>>()

/**
 * Miniatura de um frame do meio do clipe, no mesmo formato que a da imagem.
 *
 * O instante e `min(1s, metade do clipe)`. Um segundo fixo era o que existia
 * antes, com um bom motivo -- o frame zero costuma ser fade de entrada --, mas
 * cena de anime nao tem duracao minima: no episodio de teste dele, 15 de 321
 * cenas duram MENOS de um segundo, e nelas o instante pedido caia depois do
 * fim. Duas apareceram pretas na esteira dele.
 *
 * A metade resolve os dois casos: foge do fade nos clipes longos e continua
 * dentro do arquivo nos curtos.
 */
export async function makeClipThumbnail(path: string, durationSec?: number): Promise<string> {
  // "-c": miniatura com a conversao de cor do HDR; as de antes (lavadas) ficam
  // para tras em vez de serem reaproveitadas.
  // O tamanho e a data do arquivo entram no nome: um clipe RECORTADO no mesmo
  // caminho (o AnCut reusa os numeros das cenas) nao pode herdar a miniatura
  // da cena antiga.
  const st = statSync(path)
  const alvo = join(cacheDir, `thumb-c-${hashDe(`${path}|${st.size}|${st.mtimeMs}`)}.webp`)

  // Antes de olhar o cache: o arquivo pela metade de outra chamada nao e vazio.
  const andando = emMiniatura.get(alvo)
  if (andando) return andando
  const trabalho = gerarMiniaturaDoClipe(path, alvo, durationSec)
  emMiniatura.set(alvo, trabalho)
  try {
    return await trabalho
  } finally {
    emMiniatura.delete(alvo)
  }
}

async function gerarMiniaturaDoClipe(path: string, alvo: string, durationSec?: number): Promise<string> {
  // Vazio guardado por uma versao anterior nao pode sobreviver para sempre.
  if (existsSync(alvo) && statSync(alvo).size < THUMB_MINIMO_BYTES) rmSync(alvo, { force: true })

  if (!existsSync(alvo)) {
    mkdirSync(cacheDir, { recursive: true })
    const sonda = await probeClip(path)
    const dur = durationSec ?? sonda.durationSec

    /*
     * Tres instantes, e nao um.
     *
     * O primeiro e o de sempre: um segundo dentro, ou a metade quando a cena e
     * mais curta que isso. Os outros dois existem porque frame preto acontece
     * -- abertura de episodio, fade, cena que comeca no escuro. Achei isso numa
     * cena de 7 minutos da biblioteca dele: o frame saia com 134 bytes em
     * qualquer ponto perto do comeco, e a importacao FALHAVA, deixando ele sem
     * poder usar o arquivo.
     *
     * Desistir na primeira tentativa transformava "a miniatura ficou feia" em
     * "essa cena nao entra no projeto", que e muito pior.
     */
    for (const instante of [Math.min(1, dur / 2), dur * 0.25, dur * 0.5]) {
      await runFfmpeg([
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        instante.toFixed(3),
        '-i',
        path,
        '-frames:v',
        '1',
        '-vf',
        comConversaoHdr(sonda.hdr, 'scale=220:-2'),
        '-c:v',
        'libwebp',
        '-quality',
        '78',
        '-y',
        alvo,
      ])
      if (existsSync(alvo) && statSync(alvo).size >= THUMB_MINIMO_BYTES) break
    }
  }

  if (!existsSync(alvo) || statSync(alvo).size < THUMB_MINIMO_BYTES) {
    /*
     * Todos os instantes vieram vazios: o clipe e preto de ponta a ponta, ou
     * esta corrompido. Ai a miniatura nao e o problema, e recusar e honesto --
     * mas a mensagem tem que dizer o que ele veria no video.
     */
    rmSync(alvo, { force: true })
    throw new Error('não há imagem nesse clipe -- ele parece preto do começo ao fim')
  }

  const { readFile } = await import('node:fs/promises')
  return `data:image/webp;base64,${(await readFile(alvo)).toString('base64')}`
}

/**
 * Recorta o clipe em 9:16 na resolucao nativa, ancorado no ponto escolhido.
 *
 * Mesma matematica do makeRenderReady das imagens, com a mesma consequencia:
 * quem controla o enquadramento e o usuario, e mudar o foco gera outro arquivo
 * em vez de sobrescrever o anterior -- senao o cache devolveria o recorte velho.
 */
export async function makeClipRenderReady(
  path: string,
  id: string,
  focusX: number,
  focusY: number,
  info: ClipInfo,
  porTras?: PorTras,
): Promise<string> {
  mkdirSync(cacheDir, { recursive: true })

  const x = clamp01(focusX)
  const y = clamp01(focusY)
  const alvo = join(cacheDir, `${id}-${Math.round(x * 1000)}-${Math.round(y * 1000)}.mp4`)
  if (existsSync(alvo)) return alvo

  const medidas = medidasAtuais()
  // A maior janela 9:16 que cabe no clipe, em pixels pares -- o yuv420p exige
  // largura e altura pares, e o ffmpeg falha em vez de arredondar sozinho.
  const proporcao = medidas.width / medidas.height
  const largura = par(Math.min(info.width, info.height * proporcao), info.width)
  const altura = par(Math.min(info.height, info.width / proporcao), info.height)

  /*
   * SEM RECORTE, SEM RECODIFICAR (04/12). No Long Form o clipe de anime ja e
   * 16:9: a "janela" e o quadro inteiro, e recodificar so tirava o som (que o
   * preview e o render ja tocam mudo) -- um ffmpeg de ~1 s por bloco, a cada
   * abertura do projeto. Num Long Form de 600 blocos eram minutos parados em
   * "Preparando cena". Arquivo que o Chrome toca como e (H.264 yuv420p em .mp4)
   * vai direto.
   */
  if (largura === info.width && altura === info.height && info.tocaDireto) return path

  // Quanto sobra para deslizar, e onde a janela para dentro dessa sobra.
  const left = Math.round((info.width - largura) * x)
  const top = Math.round((info.height - altura) * y)

  /*
   * O MESMO RECORTE DO MESMO CLIPE, uma vez so por sessao: os pedacos de um
   * bloco cortado com C (e o mesmo clipe usado em dois blocos) tem o mesmo
   * arquivo e o mesmo enquadramento -- e cada um recodificava tudo de novo.
   */
  let versao = ''
  try {
    versao = String(statSync(path).mtimeMs)
  } catch {
    /* sem stat: o ffmpeg da o erro */
  }
  const chave = `${path}|${versao}|${largura}x${altura}|${left}|${top}`
  const pronto = recortesDaSessao.get(chave)
  if (pronto) {
    const feito = await pronto.catch(() => null)
    if (feito && existsSync(feito)) return feito
  }
  const fazendo = recortar(path, alvo, largura, altura, left, top, info.durationSec, porTras)
  recortesDaSessao.set(chave, fazendo)
  return fazendo
}

const recortesDaSessao = new Map<string, Promise<string>>()

async function recortar(path: string, alvo: string, largura: number, altura: number, left: number, top: number, durationSec: number, porTras?: PorTras): Promise<string> {
  const parcial = `${alvo}.part.mp4`
  await runFfmpeg([
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    path,
    // O audio do clipe nao entra: a trilha do video e a narracao.
    '-an',
    '-vf',
    `${quadrosDoLongo(durationSec)}crop=${largura}:${altura}:${left}:${top}`,
    '-c:v',
    'libx264',
    // crf 18 para a conversao nao virar o elo fraco da qualidade: medida contra
    // o caminho sem conversao, a diferenca media ficou em 1.2/255, invisivel.
    '-crf',
    '18',
    // veryfast porque isto roda enquanto o usuario espera para comecar a editar,
    // e o arquivo e consumido uma vez pelo render -- nao e um entregavel.
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-y',
    parcial,
  ], { porTras, duracao: durationSec })
  // Pela metade nao pode parecer pronto: um render que fechou no meio deixava o arquivo com o nome final.
  renameSync(parcial, alvo)

  return alvo
}

/** Trabalho que ninguem esta esperando na tela: prioridade baixa, para a edicao continuar lisa, e diz quanto andou. */
export type PorTras = (fracao: number) => void
const filhosPorTras = new Set<ChildProcess>()
/** Saindo do Dangai: a copia que estava sendo feita para junto. */
export function encerrarPreparos(): void {
  for (const f of filhosPorTras) f.kill()
}

function runFfmpeg(args: string[], opcoes?: { aceitaFalha?: boolean; porTras?: PorTras | undefined; duracao?: number }): Promise<string> {
  return new Promise((resolve, reject) => {
    const { porTras, duracao } = opcoes ?? {}
    const child = spawn(ffmpegPath, porTras ? ['-nostdin', '-stats', ...args] : args, { windowsHide: true })
    if (porTras) {
      filhosPorTras.add(child)
      try {
        if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_LOW)
      } catch {
        /* sem permissao: roda na prioridade normal */
      }
    }
    let saida = ''
    child.stderr.on('data', (chunk: Buffer) => {
      saida = (saida + chunk.toString()).slice(-60_000)
      if (!porTras || !duracao) return
      const t = /time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(chunk.toString())
      if (t) porTras(Math.min(1, (Number(t[1]) * 3600 + Number(t[2]) * 60 + Number(t[3])) / duracao))
    })
    child.on('error', (err) => {
      filhosPorTras.delete(child)
      reject(err)
    })
    child.on('close', (code) => {
      filhosPorTras.delete(child)
      if (code === 0 || opcoes?.aceitaFalha) resolve(saida)
      else reject(new Error(saida.trim().split('\n').at(-1) ?? `ffmpeg saiu com ${code}`))
    })
  })
}

/**
 * Par mais proximo, sem nunca passar do que o clipe tem.
 *
 * Arredondar sempre para baixo parece a escolha segura e nao e: num 1920x1080 a
 * janela 9:16 mede 607.5px, e descer para 606 joga fora dois pixels E torce a
 * proporcao (0.5611 em vez de 0.5625), o que reaparece como um recorte de
 * sobra no render. Subir para 608 mantem a proporcao; o teto impede que o
 * arredondamento peca pixel que o arquivo nao tem.
 */
function par(valor: number, maximo: number): number {
  const arredondado = Math.round(valor / 2) * 2
  const teto = Math.floor(maximo / 2) * 2
  return Math.max(Math.min(arredondado, teto), 2)
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0.5
}

/** Nome estavel para a miniatura, sem depender do caminho cru no sistema. */
function hashDe(texto: string): string {
  let h = 0
  for (let i = 0; i < texto.length; i++) h = (Math.imul(31, h) + texto.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/**
 * Alguns frames soltos do clipe, para quem precisa OLHAR o conteudo.
 *
 * Existe para a deteccao de rosto. Um clipe nao tem "a imagem" -- o personagem
 * pode entrar no quadro depois do primeiro segundo, ou sair antes do fim --,
 * entao olhar um frame so decidiria o enquadramento pela sorte do instante.
 *
 * Os arquivos saem no cache e o chamador apaga: sao temporarios de verdade,
 * usados e descartados dentro da importacao.
 */
export async function extrairFrames(
  path: string,
  durationSec: number,
  fracoes: readonly number[],
): Promise<string[]> {
  mkdirSync(cacheDir, { recursive: true })
  const base = hashDe(path)
  const saida: string[] = []
  // O detector de rosto tambem enxerga melhor a cor certa do que a lavada.
  const hdr = (await probeClip(path).catch(() => null))?.hdr ?? false

  for (const fracao of fracoes) {
    const instante = Math.max(0, Math.min(durationSec * fracao, Math.max(durationSec - 0.05, 0)))
    /*
     * O nome carrega o INSTANTE, e nao a posicao na lista.
     *
     * Com o indice, duas chamadas diferentes para o mesmo clipe escreviam no
     * mesmo arquivo -- e desde que a camera pede quadros em instantes
     * arbitrarios, "o quadro 0" deixou de querer dizer uma coisa so.
     */
    const alvo = join(cacheDir, `face-${base}-${Math.round(instante * 1000)}.jpg`)
    try {
      await runFfmpeg([
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        instante.toFixed(3),
        '-i',
        path,
        '-frames:v',
        '1',
        // 960px e a largura que o detector usa; maior custa tres vezes mais e
        // nao acha mais rosto nenhum.
        '-vf',
        comConversaoHdr(hdr, 'scale=960:-2'),
        '-q:v',
        '3',
        '-y',
        alvo,
      ])
      if (existsSync(alvo) && statSync(alvo).size > 1000) saida.push(alvo)
    } catch {
      // Um instante que nao abre nao pode derrubar os outros.
    }
  }
  return saida
}

// --------------------------------------------------------------- tira de previa

/**
 * A TIRA DE QUADROS que o cartao da Biblioteca percorre com o mouse.
 *
 * O cartao tentou fazer isso com um <video>, atribuindo `currentTime` a cada
 * movimento do mouse. Nao funciona com estes arquivos: os clipes do AnCut tem
 * UM UNICO quadro-chave, no inicio -- medido em quatro cenas de Mushoku S03E13,
 * todas com 1 quadro-chave para 29 a 80 quadros. Cada busca para o meio do
 * clipe obriga o navegador a decodificar tudo desde o quadro zero, e o mouse
 * pede dezenas de buscas por segundo. O resultado foi o que ele descreveu:
 * "muito lagado e bugado, da umas travadas". E no primeiro hover, com o
 * arquivo ainda chegando, cada busca nova cancelava a anterior antes de ela
 * terminar -- entao nenhuma chegava a pintar ("quando passo o mouse a
 * primeira vez ele nao funciona").
 *
 * Aqui a decodificacao acontece UMA vez, em sequencia, que e o unico jeito
 * barato de ler um arquivo desses: o ffmpeg anda do inicio ao fim, amostra
 * QUADROS quadros espalhados e o sharp os monta numa grade. Depois disso,
 * percorrer o clipe e so trocar qual pedaco da imagem aparece -- custo zero
 * por movimento, que e como YouTube e Netflix fazem a previa da barra.
 */
const TIRA_VERSAO = 2
const TIRA_QUADROS = 24
/** Um pouco acima do cartao (~170px) para nao borrar em tela de alta densidade. */
const TIRA_W = 256
const TIRA_H = 144
const TIRA_COLUNAS = 6

export interface TiraDoClipe {
  arquivo: string
  quadros: number
  colunas: number
  linhas: number
  /** Largura/altura da FONTE, para a janela 9:16 ser medida no clipe de verdade. */
  aspecto: number
}

/*
 * Um pedido por clipe de cada vez. O mouse pode sair e voltar no mesmo cartao
 * antes de a primeira tira ficar pronta, e sem isto seriam dois ffmpeg lendo o
 * mesmo arquivo para gravar o mesmo resultado.
 */
const tirasEmAndamento = new Map<string, Promise<TiraDoClipe>>()

export function tiraDoClipe(path: string): Promise<TiraDoClipe> {
  const pendente = tirasEmAndamento.get(path)
  if (pendente) return pendente
  const pedido = gerarTira(path).finally(() => tirasEmAndamento.delete(path))
  tirasEmAndamento.set(path, pedido)
  return pedido
}

async function gerarTira(path: string): Promise<TiraDoClipe> {
  mkdirSync(cacheDir, { recursive: true })

  /*
   * A chave leva tamanho e data junto do caminho, e e SHA-1 e nao o hash de 32
   * bits das miniaturas. Colisao ali troca uma miniatura; aqui mostraria os
   * quadros de outra cena inteira enquanto ele escolhe -- e com 20 mil cenas
   * um hash de 32 bits ja tem chance real de bater duas.
   */
  const st = statSync(path)
  const chave = createHash('sha1')
    .update(`${path}|${st.size}|${st.mtimeMs}`)
    .digest('hex')
    .slice(0, 24)
  const alvo = join(cacheDir, `tira-v${TIRA_VERSAO}-${chave}.jpg`)
  const meta = `${alvo}.json`

  if (existsSync(alvo) && existsSync(meta)) {
    try {
      const lido = JSON.parse(readFileSync(meta, 'utf8')) as Omit<TiraDoClipe, 'arquivo'>
      return { ...lido, arquivo: alvo }
    } catch {
      /* metadado corrompido: refaz abaixo */
    }
  }

  const info = await probeClip(path)
  const taxa = TIRA_QUADROS / Math.max(info.durationSec, 0.05)
  const quadros = await quadrosEmSequencia(path, taxa, info.hdr, info.durationSec > CLIPE_LONGO_SEC)
  if (quadros.length === 0) throw new Error('o clipe não devolveu nenhum quadro')

  const colunas = Math.min(TIRA_COLUNAS, quadros.length)
  const linhas = Math.ceil(quadros.length / colunas)
  const parcial = `${alvo}.part.jpg`

  await sharp({
    create: { width: colunas * TIRA_W, height: linhas * TIRA_H, channels: 3, background: '#000' },
  })
    .composite(
      quadros.map((buffer, i) => ({
        input: buffer,
        raw: { width: TIRA_W, height: TIRA_H, channels: 3 as const },
        left: (i % colunas) * TIRA_W,
        top: Math.floor(i / colunas) * TIRA_H,
      })),
    )
    .jpeg({ quality: 72 })
    .toFile(parcial)
  renameSync(parcial, alvo)

  const saida: Omit<TiraDoClipe, 'arquivo'> = {
    quadros: quadros.length,
    colunas,
    linhas,
    aspecto: info.width / info.height,
  }
  writeFileSync(meta, JSON.stringify(saida))
  return { ...saida, arquivo: alvo }
}

/**
 * Decodifica o clipe do inicio ao fim e devolve os quadros amostrados, crus.
 *
 * Cru (rgb24) e nao JPEG no pipe porque quadro cru tem tamanho FIXO: separar um
 * do outro e contar bytes. E o recorte e o `object-cover` do cartao -- cobre
 * 16:9 e corta a sobra --, para a tira mostrar exatamente o que a miniatura
 * mostra, sem distorcer clipe 4:3.
 */
function quadrosEmSequencia(path: string, taxa: number, hdr: CurvaHdr | false, longo: boolean): Promise<Buffer[]> {
  return new Promise((resolve, reject) => {
    const bytes = TIRA_W * TIRA_H * 3
    const child = spawn(
      ffmpegPath,
      [
        '-v', 'error',
        // Longo: so os quadros-chave (um por segundo, mais ou menos). Decodificar 7 min a 60 quadros por 40 miniaturas levava um minuto.
        ...(longo ? ['-skip_frame', 'nokey'] : []),
        '-i', path,
        '-an', '-sn',
        '-vf',
        `fps=${taxa.toFixed(4)},` +
          comConversaoHdr(hdr, `scale=${TIRA_W}:${TIRA_H}:force_original_aspect_ratio=increase,crop=${TIRA_W}:${TIRA_H}`),
        '-frames:v', String(TIRA_QUADROS),
        '-f', 'rawvideo',
        '-pix_fmt', 'rgb24',
        '-',
      ],
      { windowsHide: true },
    )
    const quadros: Buffer[] = []
    let sobra: Buffer = Buffer.alloc(0)
    child.stdout.on('data', (pedaco: Buffer) => {
      sobra = sobra.length === 0 ? Buffer.from(pedaco) : Buffer.concat([sobra, pedaco])
      while (sobra.length >= bytes) {
        quadros.push(Buffer.from(sobra.subarray(0, bytes)))
        sobra = sobra.subarray(bytes)
      }
    })
    child.stderr.resume()
    child.on('error', reject)
    child.on('close', (codigo) => {
      if (codigo === 0 || quadros.length > 0) resolve(quadros)
      else reject(new Error(`ffmpeg saiu com ${codigo} ao montar a tira`))
    })
  })
}

import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { availableParallelism, constants, setPriority } from 'node:os'
import { VIDEO_FPS } from '@shared/contract'
import { FONTE_PRINCIPAL, type EdicaoDeAudio, type VideoDaGravacao } from '@shared/edicao-de-audio'
import {
  acharDeslocamento,
  enquadrarNaCaixa,
  enquadrarSoEu,
  ZOOM_NOS_CORTES_NOVO,
  receitaDoRosto,
  videosDaEdicao,
  type PedacoDoRosto,
  type RostoDoProjeto,
} from '@shared/rosto'
import { ffmpegPath } from './ffmpeg-path'
import { filtroHdr, filtroHlg } from './cor-hdr'
import { pastaDaEdicao, identidade } from './edicao-de-audio'
import { publish } from './media-server'
import { whisperOcupado } from './whisper'
import { acharRostoDeGente, type RostoDeGente } from './rosto-detectar'

/**
 * (15/12) O VIDEO DO ROSTO: "vou comecar a gravar o meu rosto junto dos
 * roteiros, e quero que a etapa audio funcione para a decupagem".
 *
 * Tres trabalhos:
 *  1. a COPIA LEVE da gravacao, para a etapa de Audio mostrar o rosto enquanto
 *     ele corta (o arquivo do celular e 4K, as vezes HEVC e HDR, com um
 *     quadro-chave a cada segundo ou mais: pular de corte em corte travaria);
 *  2. CASAR o som do microfone com o video do celular, quando sao dois arquivos;
 *  3. o "Pronto": um video so, com os mesmos cortes e a mesma velocidade da
 *     narracao, do mesmo tamanho dela (a conta e receitaDoRosto, em shared).
 */

const VERSAO = 1
const hash = (x: unknown): string => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 20)
const FPS = '24000/1001'

function pasta(qual: 'rosto' | 'rosto-leve'): string {
  const d = pastaDaEdicao(qual)
  mkdirSync(d, { recursive: true })
  return d
}

/** Fechou o Dangai com o corte andando: para junto, em vez de sobrar no processador. Ao reabrir, continua do que ja foi feito. */
const andando = new Set<ChildProcess>()
export function encerrarRosto(): void {
  for (const f of andando) f.kill()
}

function rodar(args: string[], aoAndar?: (quadro: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const filho = spawn(ffmpegPath, ['-hide_banner', '-y', ...args], { windowsHide: true })
    andando.add(filho)
    // Ele ja esta no roteiro: o corte nao disputa o processador com a tela nem com o Whisper.
    try {
      if (filho.pid) setPriority(filho.pid, constants.priority.PRIORITY_LOW)
    } catch {
      /* sem permissao: roda na prioridade de sempre */
    }
    let saida = ''
    filho.stderr.on('data', (d: Buffer) => {
      const t = d.toString()
      saida = (saida + t).slice(-20_000)
      if (!aoAndar) return
      const q = [...t.matchAll(/frame=\s*(\d+)/g)].at(-1)
      if (q) aoAndar(Number(q[1]))
    })
    filho.on('error', reject)
    filho.on('close', (codigo) => {
      andando.delete(filho)
      if (codigo === 0) resolve(saida)
      else reject(new Error(saida.trim().split('\n').at(-1) ?? `ffmpeg saiu com ${codigo}`))
    })
  })
}

/** Sem saida, o ffmpeg termina com erro: aqui so interessa o que ele contou do arquivo. */
function contar(args: string[]): Promise<string> {
  return new Promise((resolve) => {
    const filho = spawn(ffmpegPath, ['-hide_banner', ...args], { windowsHide: true })
    let saida = ''
    filho.stderr.on('data', (d: Buffer) => (saida += d.toString()))
    filho.on('error', () => resolve(''))
    filho.on('close', () => resolve(saida))
  })
}

interface Sonda {
  largura: number
  altura: number
  duracao: number
  temAudio: boolean
  /** A cor: comum, HDR10 (PQ) ou HLG (o HDR do iPhone). */
  cor: 'sdr' | 'pq' | 'hlg'
  /** Quanto o som comeca depois do comeco do arquivo. */
  inicioDoSom: number
}

const sondados = new Map<string, Promise<Sonda | null>>()

/** As medidas JA GIRADAS: o celular grava deitado e anota "vire 90 graus". null = nao tem imagem de video. */
function sondar(caminho: string): Promise<Sonda | null> {
  const chave = `${caminho}|${statSync(caminho).mtimeMs}`
  let p = sondados.get(chave)
  if (!p) {
    p = (async () => {
      const t = await contar(['-i', caminho])
      const linhas = t.split('\n')
      const i = linhas.findIndex((l) => /Stream #.*Video:/.test(l) && !/attached pic/i.test(l))
      const medida = i < 0 ? null : /,\s(\d{2,5})x(\d{2,5})[\s,]/.exec(linhas[i]!)
      const dur = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)(?:,\s*start:\s*(-?[\d.]+))?/.exec(t)
      if (!medida || !dur) return null
      // O giro vem nas linhas do proprio stream, antes do seguinte.
      let giro = 0
      for (let k = i + 1; k < linhas.length && !/Stream #/.test(linhas[k]!); k++) {
        const g = /rotation of (-?[\d.]+) degrees/.exec(linhas[k]!)
        if (g) giro = Math.round(Number(g[1]))
      }
      const deLado = Math.abs(giro) % 180 === 90
      const temAudio = /Stream #.*Audio:/.test(t)
      const comeco = Number(dur[4] ?? 0)
      let inicioDoSom = 0
      if (temAudio) {
        const a = await contar(['-copyts', '-i', caminho, '-vn', '-frames:a', '1', '-af', 'ashowinfo', '-f', 'null', '-'])
        const primeiro = /pts_time:(-?[\d.]+)/.exec(a)
        if (primeiro) inicioDoSom = Number(primeiro[1]) - comeco
        // Um valor absurdo e arquivo estranho, nao som atrasado.
        if (!Number.isFinite(inicioDoSom) || Math.abs(inicioDoSom) > 5) inicioDoSom = 0
      }
      const linha = linhas[i]!
      return {
        largura: Number(deLado ? medida[2] : medida[1]),
        altura: Number(deLado ? medida[1] : medida[2]),
        duracao: Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]),
        temAudio,
        cor: /smpte2084/i.test(linha) ? 'pq' : /arib-std-b67/i.test(linha) ? 'hlg' : 'sdr',
        inicioDoSom,
      }
    })()
    sondados.set(chave, p)
  }
  return p
}

const filtroDaCor = (cor: Sonda['cor']): string => (cor === 'pq' ? `${filtroHdr()},` : cor === 'hlg' ? `${filtroHlg()},` : '')
/** Depois da tabela de cor o quadro e RGB: de volta para YUV pela matriz de video comum. */
const VOLTA = 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p'
const MARCA_DE_COR = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']

// ------------------------------------------------------------- 1. a copia leve

const fazendoLeve = new Map<string, Promise<string>>()

/** A gravacao em 960 px, 24 quadros, um quadro-chave a cada 6: pular para qualquer ponto e na hora. */
export function copiaLeveDoRosto(caminho: string, onProgress: (fracao: number) => void): Promise<string> {
  const alvo = join(pasta('rosto-leve'), `${identidade(caminho)}-v${VERSAO}.mp4`)
  if (existsSync(alvo)) return Promise.resolve(publish(alvo))
  let p = fazendoLeve.get(alvo)
  if (!p) {
    p = (async () => {
      const s = await sondar(caminho)
      if (!s) throw new Error('Esse arquivo não tem imagem de vídeo.')
      const parcial = `${alvo}.part.mp4`
      const total = Math.max(1, s.duracao * VIDEO_FPS)
      await rodar(
        [
          '-i', caminho, '-an',
          '-vf', `fps=${FPS}:start_time=0,scale='if(gt(iw,ih),960,-2)':'if(gt(iw,ih),-2,960)',${filtroDaCor(s.cor)}${VOLTA}`,
          '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'fastdecode', '-crf', '23', '-g', '6', '-bf', '0',
          ...MARCA_DE_COR, '-movflags', '+faststart', parcial,
        ],
        (q) => onProgress(Math.min(0.99, q / total)),
      )
      renameSync(parcial, alvo)
      return publish(alvo)
    })().finally(() => fazendoLeve.delete(alvo))
    fazendoLeve.set(alvo, p)
  }
  return p
}

// ------------------------------------------------------- 2. o video da gravacao

/** O volume a cada 10 ms do comeco de um arquivo (ate `max` segundos). */
function envelopeDe(caminho: string, max: number): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const filho = spawn(ffmpegPath, ['-v', 'error', '-i', caminho, '-vn', '-t', String(max), '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { windowsHide: true })
    const pedacos: Buffer[] = []
    filho.stdout.on('data', (d: Buffer) => pedacos.push(d))
    filho.on('error', reject)
    filho.on('close', () => {
      const b = Buffer.concat(pedacos)
      const n = Math.floor(b.length / 2)
      const passo = 80
      const e = new Float32Array(Math.floor(n / passo))
      for (let i = 0; i < e.length; i++) {
        let soma = 0
        for (let k = 0; k < passo; k++) soma += (b.readInt16LE((i * passo + k) * 2) / 32768) ** 2
        e[i] = Math.sqrt(soma / passo)
      }
      resolve(e)
    })
  })
}

/**
 * O video de uma gravacao. Sem `som`: o proprio arquivo e a gravacao. Com
 * `som`: o video foi filmado junto com aquele audio, e os dois sao casados pela
 * voz. `confianca` baixa quer dizer que as vozes nao batem (outro take).
 */
export async function videoDaGravacao(caminho: string, som: string | null): Promise<{ video: VideoDaGravacao | null; confianca: number; temAudio: boolean }> {
  const s = await sondar(caminho)
  if (!s) return { video: null, confianca: 0, temAudio: true }
  const video = { caminho, desloc: s.inicioDoSom, largura: s.largura, altura: s.altura, duracao: s.duracao }
  if (!som || som === caminho) return { video, confianca: 1, temAudio: s.temAudio }
  // Filmado sem som: nao ha por onde casar. Os dois comecam juntos e ele acerta na mao.
  if (!s.temAudio) return { video: { ...video, desloc: 0 }, confianca: 0, temAudio: false }
  const [a, b] = await Promise.all([envelopeDe(som, 1200), envelopeDe(caminho, 1200)])
  const r = acharDeslocamento(a, b, 0.01, 600)
  return { video: { ...video, desloc: r.desloc + s.inicioDoSom }, confianca: r.confianca, temAudio: true }
}

// --------------------------------------------------------------- 3. o "Pronto"

/** Teto do tamanho do video pronto: 2560x1440 cobre as duas telas e o preview ainda toca folgado. */
const TETO_DE_PIXELS = 2560 * 1440

function medidasDoPronto(v: VideoDaGravacao): { w: number; h: number } {
  const k = Math.min(1, Math.sqrt(TETO_DE_PIXELS / (v.largura * v.altura)))
  const par = (x: number): number => Math.max(2, Math.round((x * k) / 2) * 2)
  return { w: par(v.largura), h: par(v.altura) }
}

/** Pedaco longo e gravado em partes de ate 15 s: todas as threads trabalham e o que nao mudou volta do cache. */
const QUADROS_POR_PARTE = 360

function emPartes(pedacos: readonly PedacoDoRosto[], fator: number): PedacoDoRosto[] {
  return pedacos.flatMap((p) => {
    if (p.parado || p.quadros <= QUADROS_POR_PARTE * 1.5) return [p]
    const n = Math.ceil(p.quadros / QUADROS_POR_PARTE)
    return Array.from({ length: n }, (_, i) => ({
      ...p,
      inicio: p.inicio + ((i * QUADROS_POR_PARTE) / VIDEO_FPS) * fator,
      quadros: Math.min(QUADROS_POR_PARTE, p.quadros - i * QUADROS_POR_PARTE),
    }))
  })
}

async function gravarParte(p: PedacoDoRosto, v: VideoDaGravacao, fator: number, medidas: { w: number; h: number }, aoAndar: (q: number) => void): Promise<string> {
  const s = await sondar(v.caminho)
  if (!s) throw new Error(`"${basename(v.caminho)}" não tem imagem de vídeo.`)
  const alvo = join(
    pasta('rosto'),
    `${identidade(v.caminho)}-${hash({ v: VERSAO, i: p.inicio.toFixed(3), q: p.quadros, f: fator, m: medidas, p: p.parado })}.mp4`,
  )
  if (existsSync(alvo)) return alvo
  // Antes do comeco do video (ele ligou a camera depois do microfone): o primeiro quadro, parado.
  const faltam = p.inicio < 0 && !p.parado ? Math.round((-p.inicio / fator) * VIDEO_FPS) : 0
  const inicio = Math.min(Math.max(0, p.inicio), Math.max(0, s.duracao - 0.15))
  const passos = [
    // Entre quadros de 30 ou 60 por segundo, o mais perto do instante certo.
    p.parado ? `fps=${FPS}:start_time=0,trim=end_frame=1` : `setpts=PTS/${fator},fps=${FPS}:start_time=0`,
    `scale=${medidas.w}:${medidas.h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${medidas.w}:${medidas.h}`,
    `${filtroDaCor(s.cor)}${VOLTA}`,
    `setsar=1`,
    `tpad=${faltam > 0 ? `start=${faltam}:start_mode=clone:` : ''}stop=-1:stop_mode=clone`,
  ]
  const parcial = `${alvo}.${process.pid}.${Math.random().toString(36).slice(2, 7)}.part.mp4`
  await rodar(
    [
      '-ss', inicio.toFixed(4), '-i', v.caminho, '-an',
      '-vf', passos.join(','),
      '-frames:v', String(p.quadros),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-g', '12', '-bf', '0', '-pix_fmt', 'yuv420p',
      '-video_track_timescale', '24000', ...MARCA_DE_COR, parcial,
    ],
    aoAndar,
  )
  renameSync(parcial, alvo)
  return alvo
}

/** Um nome livre ao lado da gravacao: "<nome> (rosto).mp4", "(rosto 2)"... */
function nomeLivre(bruto: string): string {
  const raiz = join(dirname(bruto), basename(bruto, extname(bruto)))
  for (let k = 1; ; k++) {
    const c = `${raiz} (rosto${k > 1 ? ` ${k}` : ''}).mp4`
    if (!existsSync(c)) return c
  }
}

/** A capa tem sempre o mesmo nome: os blocos "so eu" do projeto apontam para ela. */
const capaDa = (bruto: string): string => join(dirname(bruto), `${basename(bruto, extname(bruto))} (rosto).jpg`)

/**
 * A capa pode estar ABERTA no proprio app (miniatura, previa), e o Windows nao
 * deixa gravar por cima: ai a de antes continua valendo, que tambem e um quadro
 * dele. So e erro quando nao ha capa nenhuma.
 */
async function gravarCapa(video: string, em: number, capa: string): Promise<void> {
  const nova = join(pasta('rosto'), `capa-${hash([video, Date.now()])}.jpg`)
  try {
    await rodar(['-ss', em.toFixed(3), '-i', video, '-frames:v', '1', '-q:v', '3', nova])
    copyFileSync(nova, capa)
  } catch (e) {
    if (!existsSync(capa)) throw e
  } finally {
    rmSync(nova, { force: true })
  }
}

/*
 * OS VIDEOS QUE UM PRONTO MAIS NOVO SUBSTITUIU. Nao saem na hora: o Ctrl+Z volta
 * para eles. Saem na proxima vez que o projeto abrir com outro no lugar.
 */
const arquivoDosSubstituidos = (): string => join(pasta('rosto'), 'substituidos.json')
function substituidos(): string[] {
  try {
    const l: unknown = JSON.parse(readFileSync(arquivoDosSubstituidos(), 'utf8'))
    return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function anotarSubstituido(caminho: string): void {
  const l = substituidos()
  if (!l.includes(caminho)) writeFileSync(arquivoDosSubstituidos(), JSON.stringify([...l, caminho]))
}
const raizDoRosto = (c: string): string => c.replace(/ \(rosto( \d+)?\)\.mp4$/i, '').toLowerCase()
function tirarSubstituidos(atual: string): void {
  const l = substituidos()
  const ficam = l.filter((c) => {
    if (c === atual) return false
    if (raizDoRosto(c) !== raizDoRosto(atual)) return true
    try {
      rmSync(c, { force: true })
      return false
    } catch {
      return true
    }
  })
  if (ficam.length !== l.length) writeFileSync(arquivoDosSubstituidos(), JSON.stringify(ficam))
}

/** Os enquadramentos de partida, com o rosto no lugar certo de cada jeito de tela. */
function enquadramentos(face: RostoDeGente | null, medidas: { w: number; h: number }, aspecto: number, zoomNosCortes: number): RostoDoProjeto['enquadramento'] {
  const fonte = { largura: medidas.w, altura: medidas.h }
  // Sem rosto achado: no meio, e um pouco acima, que e onde a cabeca costuma ficar.
  if (!face) {
    const neutro = { zoom: 1, x: 0.5, y: 0.35 }
    return { cheio: neutro, dividido: neutro, janela: neutro }
  }
  const dividida = aspecto < 1 ? aspecto * 2 : aspecto / 2
  return {
    cheio: aspecto < 1 ? enquadrarSoEu(face, fonte, aspecto, zoomNosCortes) : enquadrarNaCaixa(face, fonte, aspecto, { alto: 0.3, y: 0.42 }),
    dividido: enquadrarNaCaixa(face, fonte, dividida, { alto: aspecto < 1 ? 0.42 : 0.28, y: 0.46 }),
    janela: enquadrarNaCaixa(face, fonte, 0.8, { alto: 0.5, y: 0.46 }),
  }
}

/** Alguns quadros do video pronto, para achar o rosto. */
async function acharNoVideo(video: string, duracao: number): Promise<RostoDeGente | null> {
  const raiz = join(pasta('rosto'), `quadro-${hash([video, Date.now()])}`)
  const arquivos: string[] = []
  try {
    await Promise.all(
      [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92].map(async (f, i) => {
        const alvo = `${raiz}-${i}.png`
        await rodar(['-ss', (duracao * f).toFixed(3), '-i', video, '-frames:v', '1', '-vf', "scale='min(960,iw)':-2", alvo]).catch(() => '')
        if (existsSync(alvo)) arquivos.push(alvo)
      }),
    )
    return await acharRostoDeGente(arquivos)
  } finally {
    for (const a of arquivos) rmSync(a, { force: true })
  }
}

/**
 * O VIDEO DO ROSTO PRONTO, ao lado da gravacao, do tamanho exato da narracao.
 * `anterior`: o que o projeto ja tinha -- os ajustes dele (enquadramento, zoom,
 * janelinha) ficam, e o arquivo velho sai quando o novo esta no lugar.
 */
export async function gravarRosto(
  edicao: EdicaoDeAudio,
  duracaoFinal: number,
  aspecto: number,
  anterior: RostoDoProjeto | null,
  onProgress: (m: string) => void,
): Promise<RostoDoProjeto | null> {
  const videos = videosDaEdicao(edicao)
  for (const [id, v] of Object.entries(videos)) {
    if (existsSync(v.caminho)) continue
    if (id === FONTE_PRINCIPAL) throw new Error(`Não achei o vídeo da gravação: "${basename(v.caminho)}". Ele mudou de pasta ou foi apagado.`)
    delete videos[id]
  }
  const receita = receitaDoRosto(edicao, videos, duracaoFinal, VIDEO_FPS)
  if (receita.pedacos.length === 0) return null
  const principal = videos[receita.pedacos[0]!.fonte]!
  const medidas = medidasDoPronto(videos[FONTE_PRINCIPAL] ?? principal)

  // Nada mudou na imagem (so mexeu no som): o video que ja esta no projeto serve.
  const assinatura = hash({ v: VERSAO, p: receita.pedacos, f: receita.fator, m: medidas, d: Object.entries(videos).map(([id, x]) => [id, identidade(x.caminho)]) })
  if (anterior?.assinatura === assinatura && existsSync(anterior.caminho)) return anterior

  const partes = emPartes(receita.pedacos, receita.fator)
  const feitos = new Array<number>(partes.length).fill(0)
  let ultimo = -1
  const avisar = (): void => {
    const pct = Math.floor((feitos.reduce((a, b) => a + b, 0) / receita.quadros) * 100)
    if (pct === ultimo) return
    ultimo = pct
    onProgress(`Cortando o vídeo do rosto... ${Math.min(99, pct)}%`)
  }
  avisar()
  const arquivos = new Array<string>(partes.length)
  let proxima = 0
  const trabalhador = async (_: unknown, qual: number): Promise<void> => {
    while (proxima < partes.length) {
      // A legenda sincronizando: ela abre as Cenas, e o corte pode terminar depois. So um trabalhador continua.
      if (qual > 0 && whisperOcupado()) {
        await new Promise((r) => setTimeout(r, 300))
        continue
      }
      const i = proxima++
      const p = partes[i]!
      arquivos[i] = await gravarParte(p, videos[p.fonte]!, receita.fator, medidas, (q) => {
        feitos[i] = Math.min(q, p.quadros)
        avisar()
      })
      feitos[i] = p.quadros
      avisar()
    }
  }
  // Cada ffmpeg decodifica 4K e codifica: quatro enchem a maquina sem estourar a memoria.
  await Promise.all(Array.from({ length: Math.min(partes.length, availableParallelism() >= 12 ? 4 : 2) }, trabalhador))

  onProgress('Juntando o vídeo do rosto...')
  const saida = nomeLivre(edicao.bruto)
  const lista = join(pasta('rosto'), `lista-${hash(arquivos)}.txt`)
  writeFileSync(lista, arquivos.map((a) => `file '${a.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'))
  const parcial = `${saida}.part.mp4`
  try {
    // Todos do mesmo encoder, cada um comecando num quadro-chave: so enfileira, sem recodificar.
    await rodar(['-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', '-movflags', '+faststart', parcial])
    renameSync(parcial, saida)
  } finally {
    rmSync(lista, { force: true })
    rmSync(parcial, { force: true })
  }
  const duracao = receita.quadros / VIDEO_FPS
  const capa = capaDa(edicao.bruto)
  await gravarCapa(saida, Math.min(1, duracao / 2), capa)

  const mesmoQuadro = anterior !== null && Math.abs(anterior.largura / anterior.altura - medidas.w / medidas.h) < 0.01
  const medido = {
    caminho: saida,
    capa,
    largura: medidas.w,
    altura: medidas.h,
    duracao,
    cortes: receita.cortes,
    parado: receita.parado,
    assinatura,
  }
  if (anterior) anotarSubstituido(anterior.caminho)
  if (anterior && mesmoQuadro) return { ...anterior, ...medido }
  onProgress('Procurando o seu rosto no quadro...')
  const face = await acharNoVideo(saida, duracao).catch(() => null)
  const base = anterior ?? {
    divisao: 0.5,
    janela: { canto: 'baixo-direita' as const, tamanho: aspecto < 1 ? 0.36 : 0.22, redonda: false },
    troca: 'desliza' as const,
    zoomNosCortes: aspecto < 1 ? ZOOM_NOS_CORTES_NOVO : 0.1,
    linha: 0,
    corDaLinha: '#ffffff',
    espelhar: false,
    legendaDesvia: true,
  }
  return { ...base, ...medido, enquadramento: enquadramentos(face, medidas, aspecto, base.zoomNosCortes) }
}

/** Acha o rosto de novo e devolve os enquadramentos (o botao "Enquadrar sozinho"). null = nao achou. */
export async function enquadrarRostoSozinho(rosto: RostoDoProjeto, aspecto: number): Promise<RostoDoProjeto['enquadramento'] | null> {
  if (!existsSync(rosto.caminho)) return null
  const face = await acharNoVideo(rosto.caminho, rosto.duracao)
  return face ? enquadramentos(face, { w: rosto.largura, h: rosto.altura }, aspecto, rosto.zoomNosCortes) : null
}

/** A URL do video do rosto nesta sessao. Pasta do projeto movida: procura ao lado da narracao. null = sumiu. */
export function abrirRosto(caminho: string, narracao: string | null): { url: string; caminho: string } | null {
  for (const c of [caminho, ...(narracao ? [join(dirname(narracao), basename(caminho))] : [])]) {
    if (!existsSync(c)) continue
    if (narracao) tirarSubstituidos(c)
    return { url: publish(c), caminho: c }
  }
  return null
}

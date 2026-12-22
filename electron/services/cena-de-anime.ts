import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import sharp from 'sharp'
import type { InferenceSession } from 'onnxruntime-node'
import { imagemDoAnimeSchema, limita, limparMancha, medirMancha, semFantasma, type CenaDeAnimePronta, type EstadoDoRecorte, type ImagemDoAnime } from '@shared/anime'
import { FOLGA_DO_RECORTE } from '@shared/lugar-do-personagem'
import { acharCabecas } from './cabecas'
import { probeClip } from './clips'
import { comConversaoHdr } from './cor-hdr'
import { detectFace } from './faces'
import { ffmpegPath } from './ffmpeg-path'
import { letraJaponesa } from './letra-japonesa'
import { publish } from './media-server'

/**
 * (2.25) A CENA CONGELADA das cenas de anime (shared/anime.ts): o quadro do
 * clipe vira um arquivo (a placa) e o personagem sai do fundo, uma vez, aqui.
 * O preview e o render so mostram as imagens prontas.
 *
 * O recorte usa um modelo feito para anime (anime-seg, ISNet, Apache-2.0), que
 * baixa uma vez quando ele pede. Sem o modelo as cenas funcionam com a placa
 * inteira num painel: nada trava esperando o download.
 */
const MODELO_URL = 'https://huggingface.co/skytnt/anime-seg/resolve/main/isnetis.onnx'
const MODELO_BYTES = 176_069_933
/** O lado que o modelo espera. */
const LADO = 1024
/** A folga em volta do recorte: e onde o contorno de tinta cabe. */
const FOLGA = FOLGA_DO_RECORTE
/** Sobe quando o jeito de recortar muda: os arquivos velhos deixam de valer. */
const VERSAO = 9
const DIAS_PARADOS = 60

let base: string | null = null

export function configureCenaDeAnime(userData: string): void {
  base = join(userData, 'cenas-de-anime')
  // O que nao abre ha meses sai: se o projeto voltar, o app refaz do clipe.
  try {
    for (const f of readdirSync(base)) {
      const c = join(base, f)
      const s = statSync(c)
      if (s.isFile() && Date.now() - s.mtimeMs > DIAS_PARADOS * 86_400_000) rmSync(c, { force: true })
    }
  } catch {
    // Ainda sem pasta.
  }
}

function pasta(): string {
  if (!base) throw new Error('As cenas de anime não foram configuradas')
  mkdirSync(join(base, 'modelo'), { recursive: true })
  return base
}
const modelo = (): string => join(pasta(), 'modelo', 'isnetis.onnx')

// ------------------------------------------------------------------ o modelo

let baixando: Promise<void> | null = null

export function estadoDoRecorte(): EstadoDoRecorte {
  return { pronto: existsSync(modelo()), baixando: baixando !== null, mb: Math.round(MODELO_BYTES / 1_000_000) }
}

/** Baixa o modelo. So quando ele clica; pedir de novo no meio espera o mesmo download. */
export function baixarRecorte(aoAndar: (fracao: number) => void): Promise<void> {
  if (existsSync(modelo())) return Promise.resolve()
  baixando ??= (async () => {
    const parcial = `${modelo()}.part`
    try {
      const r = await fetch(MODELO_URL, { redirect: 'follow' })
      if (!r.ok || !r.body) throw new Error(`Não deu para baixar o recorte de personagem (${r.status}).`)
      let veio = 0
      const fonte = Readable.fromWeb(r.body as Parameters<typeof Readable.fromWeb>[0])
      fonte.on('data', (p: Buffer) => {
        veio += p.length
        aoAndar(Math.min(1, veio / MODELO_BYTES))
      })
      await pipeline(fonte, createWriteStream(parcial))
      // Internet que caiu no meio: um arquivo pela metade abriria com um erro que nao diz nada.
      if (statSync(parcial).size !== MODELO_BYTES) throw new Error('O download do recorte veio incompleto. Tente de novo.')
      renameSync(parcial, modelo())
    } catch (erro) {
      rmSync(parcial, { force: true })
      throw erro
    } finally {
      baixando = null
    }
  })()
  return baixando
}

let sessao: Promise<InferenceSession> | null = null
let soltar: NodeJS.Timeout | null = null

async function abrir(): Promise<InferenceSession> {
  sessao ??= (async () => {
    const ort = await import('onnxruntime-node')
    return ort.InferenceSession.create(modelo(), { executionProviders: ['dml', 'cpu'], graphOptimizationLevel: 'all' })
  })().catch((e: unknown) => {
    sessao = null
    throw e
  })
  return sessao
}

/** Dois minutos sem pedido, o modelo sai da memoria da placa: ela e do render. */
function soltarDepois(): void {
  if (soltar) clearTimeout(soltar)
  soltar = setTimeout(() => {
    const s = sessao
    sessao = null
    void s?.then((x) => x.release()).catch(() => undefined)
  }, 120_000)
  soltar.unref()
}

/** Um de cada vez: a placa de video e uma so. */
let fila: Promise<unknown> = Promise.resolve()
function naVez<T>(fazer: () => Promise<T>): Promise<T> {
  const p = fila.then(fazer, fazer)
  fila = p.catch(() => undefined)
  return p
}

/** A transparencia do personagem, do tamanho da placa. */
async function mancha(placa: string, W: number, H: number): Promise<Uint8Array> {
  const e = LADO / Math.max(W, H)
  const w = Math.round(W * e)
  const h = Math.round(H * e)
  const px = (LADO - w) >> 1
  const py = (LADO - h) >> 1
  const rgb = await sharp(placa).resize(w, h, { fit: 'fill' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const entrada = new Float32Array(3 * LADO * LADO)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const de = (y * w + x) * 3
      const para = (y + py) * LADO + x + px
      for (let c = 0; c < 3; c++) entrada[c * LADO * LADO + para] = rgb[de + c]! / 255
    }
  }
  const s = await abrir()
  const ort = await import('onnxruntime-node')
  const r = await s.run({ [s.inputNames[0]!]: new ort.Tensor('float32', entrada, [1, 3, LADO, LADO]) })
  const saida = r[s.outputNames[0]!]!.data as Float32Array
  soltarDepois()
  const menor = Buffer.alloc(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) menor[y * w + x] = Math.round(Math.max(0, Math.min(1, saida[(y + py) * LADO + x + px]!)) * 255)
  const inteira = limparMancha(semFantasma(menor, w, h), w, h)
  // De novo, so com o que e firme: o fio de fumaca que ele viu pela metade virava um risco pontilhado.
  const limpa = Buffer.from(limparMancha(inteira, w, h, 0.002, 200))
  const grande = await sharp(limpa, { raw: { width: w, height: h, channels: 1 } }).resize(W, H, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer()
  // A beirada meio transparente traz a cor do fundo velho junto: aperta um pouco.
  return Uint8Array.from(grande, (v) => Math.max(0, Math.min(255, (v - 60) * 2.2)))
}

// ------------------------------------------------------------------ a cena

const hash = (x: unknown): string => createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 20)
const VIDEO = /\.(mp4|mov|webm|mkv|avi|m4v)$/i

function rodar(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const filho = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { windowsHide: true })
    let erro = ''
    filho.stderr.on('data', (d: Buffer) => (erro = (erro + d.toString()).slice(-4000)))
    filho.on('error', reject)
    filho.on('close', (c) => (c === 0 ? resolve() : reject(new Error(erro.trim().split('\n').at(-1) ?? `ffmpeg saiu com ${c}`))))
  })
}

/** O quadro do clipe naquele instante, em ate 1920 de largura. */
async function fazerPlaca(origem: string, instante: number, alvo: string): Promise<void> {
  if (!VIDEO.test(origem)) {
    await sharp(origem).rotate().resize({ width: 1920, height: 1920, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#000' }).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toFile(alvo)
    return
  }
  const info = await probeClip(origem)
  const filtro = comConversaoHdr(info.hdr, "scale='min(1920,iw)':-2")
  // No fim do clipe o ultimo quadro pode ja ter passado: recua ate achar um.
  for (const recuo of [0, 0.08, 0.3, 1]) {
    const t = Math.max(0, Math.min(instante, info.durationSec) - recuo)
    await rodar(['-ss', t.toFixed(3), '-i', origem, '-frames:v', '1', '-vf', filtro, '-q:v', '2', alvo])
    if (existsSync(alvo) && statSync(alvo).size > 500) return
  }
  throw new Error('Não deu para tirar o quadro desta cena.')
}

const usado = (c: string): void => {
  const agora = new Date()
  try {
    utimesSync(c, agora, agora)
  } catch {
    // So a data da faxina; o arquivo continua valendo.
  }
}

async function recortar(placa: string, raiz: string, img: ImagemDoAnime): Promise<ImagemDoAnime> {
  const { largura: W, altura: H } = img
  const a = await mancha(placa, W, H)
  const m = medirMancha(a, W, H)
  if (!m) return img
  const { x, y, w, h } = m
  const ext = { top: FOLGA, bottom: FOLGA, left: FOLGA, right: FOLGA, background: '#00000000' }
  const recorte = `${raiz}-r.webp`
  const contorno = `${raiz}-c.webp`
  // Sem removeAlpha aqui: o sharp o aplica por ultimo, e levaria embora a transparencia que acabou de entrar.
  const inteiro = await sharp(placa).joinChannel(Buffer.from(a), { raw: { width: W, height: H, channels: 1 } }).png({ compressionLevel: 1 }).toBuffer()
  const aparado = await sharp(inteiro).extract({ left: x, top: y, width: w, height: h }).extend(ext).png({ compressionLevel: 1 }).toBuffer()
  await sharp(aparado).webp({ quality: 92, alphaQuality: 100 }).toFile(recorte)
  // O contorno: a mancha borrada e endurecida de novo, uns pixels maior que ele.
  const c = await sharp(aparado).extractChannel(3).blur(9).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < c.data.length; i++) c.data[i] = Math.max(0, Math.min(255, (c.data[i]! - 18) * 22))
  await sharp({ create: { width: c.info.width, height: c.info.height, channels: 3, background: '#fff' } })
    .joinChannel(c.data, { raw: { width: c.info.width, height: c.info.height, channels: 1 } })
    .webp({ quality: 80, alphaQuality: 100 })
    .toFile(contorno)
  const caixa = { x: (x - FOLGA) / W, y: (y - FOLGA) / H, w: (w + 2 * FOLGA) / W, h: (h + 2 * FOLGA) / H }
  return { ...img, recorte, contorno, caixa, toca: m.toca }
}

type Rosto = Pick<ImagemDoAnime, 'rosto' | 'tamanhoDoRosto'>

/**
 * Onde esta o rosto. O detector e conservador de proposito (faces.ts), e cabeca
 * inclinada escapa dele. Com o personagem ja separado do fundo da para insistir:
 * procura so nele, com menos exigencia e em tres inclinacoes.
 */
async function acharRosto(placa: string, img: ImagemDoAnime): Promise<Rosto> {
  const { largura: W, altura: H, caixa, recorte } = img
  const dentro = (x: number, y: number): boolean => !recorte || (x > caixa.x && x < caixa.x + caixa.w && y > caixa.y && y < caixa.y + caixa.h)
  const direto = await detectFace(placa)
  if (direto && dentro(direto.centroX, direto.centroY)) {
    return { rosto: { x: direto.centroX, y: direto.centroY }, tamanhoDoRosto: limita(Math.sqrt(direto.area * W * H) / W, 0.02, 1) }
  }
  // (2.31) De lado, de cima, de capuz: o detector de cabeca ve o que o de rosto nao ve.
  const cabeca = (await acharCabecas([placa]))[0]?.filter((k) => dentro(k.x + k.w / 2, k.y + k.h / 2)).sort((a, b) => b.w * b.h - a.w * a.h)[0]
  if (cabeca) return { rosto: { x: cabeca.x + cabeca.w / 2, y: cabeca.y + cabeca.h * 0.58 }, tamanhoDoRosto: limita(cabeca.w * 0.72, 0.02, 1) }
  if (!recorte) return { rosto: { x: 0.5, y: 0.4 }, tamanhoDoRosto: 0.2 }
  const cw = caixa.w * W
  const ch = caixa.h * H
  let melhor: (Rosto & { area: number }) | null = null
  for (const graus of [0, -22, 22]) {
    const liso = await sharp(recorte).flatten({ background: '#8a8a8a' }).png({ compressionLevel: 1 }).toBuffer()
    const girado = await sharp(liso).rotate(graus, { background: '#8a8a8a' }).png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true })
    const f = await detectFace(girado.data, 3)
    if (!f) continue
    const { width: gw, height: gh } = girado.info
    const a = (-graus * Math.PI) / 180
    const dx = (f.centroX - 0.5) * gw
    const dy = (f.centroY - 0.5) * gh
    const x = cw / 2 + dx * Math.cos(a) - dy * Math.sin(a)
    const y = ch / 2 + dx * Math.sin(a) + dy * Math.cos(a)
    const lado = Math.sqrt(f.area * gw * gh)
    // Joelho e punho tambem enganam o detector: rosto mora da metade para cima, e tem tamanho.
    if (y > ch * 0.72 || lado < cw * 0.08) continue
    if (!melhor || lado * lado > melhor.area) {
      melhor = { area: lado * lado, rosto: { x: caixa.x + x / W, y: caixa.y + y / H }, tamanhoDoRosto: limita(lado / W, 0.02, 1) }
    }
  }
  if (melhor) return { rosto: melhor.rosto, tamanhoDoRosto: melhor.tamanhoDoRosto }
  // Cortado em cima e dos dois lados: e um close, e o rosto e quase a tela toda.
  if (img.toca.c && img.toca.e && img.toca.d) return { rosto: { x: 0.5, y: 0.46 }, tamanhoDoRosto: 0.55 }
  // Perfil, capuz, mascara: o alto do personagem e o melhor palpite.
  const alto = await altoDoPersonagem(recorte)
  return {
    rosto: { x: caixa.x + caixa.w * alto, y: caixa.y + caixa.h * (img.toca.c ? 0.42 : 0.24) },
    tamanhoDoRosto: limita(Math.min(caixa.w * 0.4, (caixa.h * 0.3 * H) / W), 0.02, 1),
  }
}

/** O meio da cabeca (de 0 a 1 na largura do recorte), pela mancha do terco de cima. */
async function altoDoPersonagem(recorte: string): Promise<number> {
  const { data, info } = await sharp(recorte).extractChannel(3).resize(80, 80, { fit: 'fill' }).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
  let soma = 0
  let peso = 0
  for (let y = 4; y < 26; y++)
    for (let x = 0; x < info.width; x++) {
      const v = data[y * info.width + x]!
      soma += x * v
      peso += v
    }
  return peso > 0 ? soma / peso / info.width : 0.5
}

/** A letra dos kanjis, no endereco desta sessao. null = este Windows nao tem uma. */
export async function abrirLetraJaponesa(): Promise<string | null> {
  const arquivo = await letraJaponesa(pasta())
  return arquivo && publish(arquivo)
}

const publicada = (imagem: ImagemDoAnime): CenaDeAnimePronta => ({
  imagem,
  urls: Object.fromEntries([imagem.placa, imagem.recorte, imagem.contorno].filter(Boolean).map((c) => [c, publish(c)])),
})

/**
 * A cena congelada de um clipe (ou print) num instante. `recortar` false = so a
 * placa, na hora. Com o modelo no PC, o recorte vem junto e fica guardado.
 */
export async function prepararCenaDeAnime(origem: string, instante: number, comRecorte: boolean): Promise<CenaDeAnimePronta> {
  if (!existsSync(origem)) throw new Error('O arquivo desta cena não está mais no lugar.')
  const t = VIDEO.test(origem) ? Math.max(0, instante) : 0
  const s = statSync(origem)
  const raiz = join(pasta(), hash([VERSAO, origem, s.size, Math.round(s.mtimeMs), Math.round(t * 1000)]))
  const ficha = `${raiz}.json`
  const ler = (): (ImagemDoAnime & { recortada: boolean }) | null => {
    try {
      const cru = JSON.parse(readFileSync(ficha, 'utf8')) as { imagem: unknown; recortada: boolean }
      const img = imagemDoAnimeSchema.parse(cru.imagem)
      return [img.placa, img.recorte, img.contorno].every((c) => !c || existsSync(c)) ? { ...img, recortada: cru.recortada } : null
    } catch {
      return null
    }
  }
  return naVez(async () => {
    const guardada = ler()
    const querRecorte = comRecorte && existsSync(modelo())
    if (guardada && (guardada.recortada || !querRecorte)) {
      const { recortada: _fora, ...img } = guardada
      for (const c of [ficha, img.placa, img.recorte, img.contorno]) if (c) usado(c)
      return publicada(img)
    }
    const placa = `${raiz}.jpg`
    if (!existsSync(placa)) {
      const meia = `${raiz}.meia.jpg`
      await fazerPlaca(origem, t, meia)
      renameSync(meia, placa)
    }
    const { width, height } = await sharp(placa).metadata()
    const luz = (await sharp(placa).greyscale().stats()).channels[0]!.mean / 255
    let img = imagemDoAnimeSchema.parse({ origem, instante: t, placa, luz, largura: width, altura: height })
    if (querRecorte) img = await recortar(placa, raiz, img)
    Object.assign(img, await acharRosto(placa, img))
    writeFileSync(ficha, JSON.stringify({ imagem: img, recortada: querRecorte }))
    return publicada(img)
  })
}

/** (2.31) Projeto de antes: os lados cortados eram so os que encostavam na borda do quadro. */
const medidos = new Map<string, ImagemDoAnime['toca'] | null>()
async function medirDeNovo(imagem: ImagemDoAnime): Promise<ImagemDoAnime> {
  const { recorte, largura: W, altura: H, caixa } = imagem
  if (!recorte) return imagem
  if (!medidos.has(recorte)) {
    try {
      const { data, info } = await sharp(recorte).extractChannel(3).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
      const x0 = Math.round(caixa.x * W)
      const y0 = Math.round(caixa.y * H)
      const a = new Uint8Array(W * H)
      for (let y = 0; y < info.height; y++) {
        const Y = y + y0
        if (Y < 0 || Y >= H) continue
        for (let x = Math.max(0, -x0); x < info.width && x + x0 < W; x++) a[Y * W + x + x0] = data[y * info.width + x]!
      }
      medidos.set(recorte, medirMancha(a, W, H)?.toca ?? null)
    } catch {
      medidos.set(recorte, null)
    }
  }
  const m = medidos.get(recorte)
  const t = imagem.toca
  // Nunca solta um lado que ja estava marcado.
  return m ? { ...imagem, toca: { c: t.c || m.c, b: t.b || m.b, e: t.e || m.e, d: t.d || m.d } } : imagem
}

/**
 * As imagens de um projeto reaberto: so publica. Arquivo que sumiu (outro PC,
 * faxina) e refeito do clipe; o rosto que ele marcou a mao continua.
 */
export async function abrirCenaDeAnime(imagem: ImagemDoAnime): Promise<CenaDeAnimePronta> {
  const arquivos = [imagem.placa, imagem.recorte, imagem.contorno].filter(Boolean)
  if (arquivos.every((c) => existsSync(c))) {
    arquivos.forEach(usado)
    return publicada(await medirDeNovo(imagem))
  }
  const nova = await prepararCenaDeAnime(imagem.origem, imagem.instante, Boolean(imagem.recorte))
  return { ...nova, imagem: { ...nova.imagem, rosto: imagem.rosto, tamanhoDoRosto: imagem.tamanhoDoRosto } }
}

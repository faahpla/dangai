import { existsSync, renameSync, utimesSync, writeFileSync } from 'node:fs'
import sharp, { type Sharp } from 'sharp'
import type { ImagemDoAnime } from '@shared/anime'
import type { CamadasProntas, FundoPronto } from '@shared/channels'
import { publish } from './media-server'
import { prepararCenaDeAnime } from './cena-de-anime'
import { engordar, taparFundo } from './tapar-fundo'

/**
 * (2.33) O FUNDO SEM O PERSONAGEM de uma cena parada ja recortada
 * (cena-de-anime.ts): a mesma placa com o buraco tapado (tapar-fundo.ts), num
 * arquivo do lado dela. Fica guardado; a conta e feita uma vez.
 */

/** Mudou a conta, muda o nome: o fundo antigo nao e reaproveitado. */
const VERSAO = 2

const fazendo = new Map<string, Promise<void>>()

/** Sem recorte nao ha buraco: o fundo e a propria placa. */
export async function fundoSemPersonagem(img: Pick<ImagemDoAnime, 'placa' | 'recorte' | 'caixa' | 'largura' | 'altura'>): Promise<FundoPronto> {
  if (!img.recorte) return { caminho: img.placa, url: publish(img.placa) }
  const alvo = img.placa.replace(/\.jpg$/i, '') + `-f${VERSAO}.jpg`
  await umaVez([alvo], () => gravar(img, alvo))
  return { caminho: alvo, url: publish(alvo) }
}

/** Arquivo pronto e so marcado como usado (a faxina olha a data); dois pedidos iguais fazem a conta uma vez. */
async function umaVez(arquivos: readonly string[], fazer: () => Promise<void>): Promise<void> {
  if (arquivos.every((a) => existsSync(a))) {
    for (const a of arquivos) {
      try {
        utimesSync(a, new Date(), new Date())
      } catch {
        // So a data.
      }
    }
    return
  }
  const chave = arquivos.join('|')
  if (!fazendo.has(chave)) fazendo.set(chave, fazer().finally(() => fazendo.delete(chave)))
  await fazendo.get(chave)
}

// ------------------------------------------------------- as camadas do parallax

const VIDEO = /\.(mp4|mov|webm|mkv|avi|m4v)$/i
/** O lado que enche a tela (1920) e ainda aguenta a imagem crescer um pouco sem borrar. */
const LADO = 2160
/** O personagem ocupando isto da imagem: nao sobra fundo para andar em outro ritmo. */
const QUASE_TUDO = 0.93

/**
 * (2.33) O personagem e o fundo sem ele, no tamanho da tela, para o parallax
 * (shared/parallax.ts). A mancha vem da cena parada (ate 1920 px); as cores, do
 * arquivo original quando ele e maior. null = nao ha quem recortar.
 */
export async function camadasDoParallax(origem: string, instante: number, deitado: boolean): Promise<CamadasProntas | null> {
  const { imagem } = await prepararCenaDeAnime(origem, instante, true)
  if (!imagem.recorte) return null
  const raiz = `${imagem.placa.replace(/\.jpg$/i, '')}-x${VERSAO}${deitado ? 'd' : 'p'}`
  const [fundo, pessoa, nada] = [`${raiz}f.jpg`, `${raiz}p.webp`, `${raiz}.nada`]
  if (existsSync(nada)) return null
  await umaVez([fundo, pessoa], async () => {
    const { largura: W, altura: H, caixa } = imagem
    const alfa = await manchaInteira(imagem)
    let cheios = 0
    for (const a of alfa) if (a > 128) cheios++
    if (cheios / alfa.length > QUASE_TUDO) {
      writeFileSync(nada, '')
      return
    }
    const semEle = (await fundoSemPersonagem(imagem)).caminho
    const fonte = VIDEO.test(origem) ? imagem.placa : origem
    const real = await sharp(fonte).rotate().toBuffer({ resolveWithObject: true })
    const maior = deitado ? real.info.width : real.info.height
    const alvo = Math.max(LADO, Math.min(maior, LADO * 1.25))
    const e = Math.min(deitado ? alvo / W : alvo / H, Math.sqrt(9_500_000 / (W * H)))
    const w = Math.round(W * e)
    const h = Math.round(H * e)
    const cores = await sharp(real.data).flatten({ background: '#000' }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).toColourspace('srgb').raw().toBuffer()
    const umCanal = (de: Uint8Array): Sharp => sharp(Buffer.from(de), { raw: { width: W, height: H, channels: 1 } })
    const grande = (s: Sharp): Promise<Buffer> => s.resize(w, h, { fit: 'fill', kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer()

    // O fundo: a imagem de verdade, e so no buraco (com a beirada macia) o que foi inventado.
    // So 2 pixels alem dele: mais que isso o fundo inventado aparece como uma aureola em volta.
    const buraco = engordar(Uint8Array.from(alfa, (a) => (a > 10 ? 1 : 0)), W, H, 2).map((v) => v * 255)
    const remendo = await sharp(semEle).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).removeAlpha().toColourspace('srgb').raw().toBuffer()
    const quanto = await grande(umCanal(buraco).blur(1.6))
    for (let i = 0; i < quanto.length; i++) {
      const q = quanto[i]! / 255
      if (q > 0) for (let c = 0; c < 3; c++) remendo[i * 3 + c] = Math.round(remendo[i * 3 + c]! * q + cores[i * 3 + c]! * (1 - q))
      else for (let c = 0; c < 3; c++) remendo[i * 3 + c] = cores[i * 3 + c]!
    }
    const cru = { raw: { width: w, height: h, channels: 3 as const } }
    await sharp(remendo, cru).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toFile(`${fundo}.meia`)

    // O personagem, na mesma caixa do recorte (com a margem dele, que pode passar da imagem).
    const mancha = await grande(umCanal(alfa))
    const [x0, y0, x1, y1] = [Math.round(caixa.x * w), Math.round(caixa.y * h), Math.round((caixa.x + caixa.w) * w), Math.round((caixa.y + caixa.h) * h)]
    const [cx, cy, cw, ch] = [Math.max(0, x0), Math.max(0, y0), Math.min(w, x1) - Math.max(0, x0), Math.min(h, y1) - Math.max(0, y0)]
    const inteiro = await sharp(cores, cru).joinChannel(mancha, { raw: { width: w, height: h, channels: 1 } }).png({ compressionLevel: 1 }).toBuffer()
    await sharp(inteiro)
      .extract({ left: cx, top: cy, width: cw, height: ch })
      .extend({ left: cx - x0, top: cy - y0, right: x1 - cx - cw, bottom: y1 - cy - ch, background: '#00000000' })
      .webp({ quality: 93, alphaQuality: 100 })
      .toFile(`${pessoa}.meia`)
    renameSync(`${fundo}.meia`, fundo)
    renameSync(`${pessoa}.meia`, pessoa)
  })
  if (!existsSync(pessoa)) return null
  const { largura, altura, caixa, toca, rosto } = imagem
  return { camadas: { fundo: publish(fundo), pessoa: publish(pessoa), imagem: { largura, altura, caixa, toca, rosto } } }
}

/** A mancha do personagem do tamanho da placa. */
async function manchaInteira(img: Pick<ImagemDoAnime, 'recorte' | 'caixa' | 'largura' | 'altura'>): Promise<Uint8Array> {
  const { largura: W, altura: H, caixa } = img
  const { data, info } = await sharp(img.recorte).extractChannel(3).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
  const x0 = Math.round(caixa.x * W)
  const y0 = Math.round(caixa.y * H)
  const alfa = new Uint8Array(W * H)
  for (let y = 0; y < info.height; y++) {
    const Y = y + y0
    if (Y < 0 || Y >= H) continue
    for (let x = Math.max(0, -x0); x < info.width && x + x0 < W; x++) alfa[Y * W + x + x0] = data[y * info.width + x]!
  }
  return alfa
}

async function gravar(img: Pick<ImagemDoAnime, 'placa' | 'recorte' | 'caixa' | 'largura' | 'altura'>, alvo: string): Promise<void> {
  const { largura: W, altura: H } = img
  const rgb = await sharp(img.placa).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const alfa = await manchaInteira(img)
  const cheio = await taparFundo(rgb, alfa, W, H)
  const meia = `${alvo}.meia.jpg`
  await sharp(cheio, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(meia)
  renameSync(meia, alvo)
}

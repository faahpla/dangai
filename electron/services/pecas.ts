import { existsSync, renameSync, utimesSync } from 'node:fs'
import sharp from 'sharp'
import type { ImagemDoAnime } from '@shared/anime'
import type { FundoPronto } from '@shared/channels'
import { publish } from './media-server'
import { taparFundo } from './tapar-fundo'

/**
 * (2.33) O FUNDO SEM O PERSONAGEM de uma cena parada ja recortada
 * (cena-de-anime.ts): a mesma placa com o buraco tapado (tapar-fundo.ts), num
 * arquivo do lado dela. Fica guardado; a conta e feita uma vez.
 */

/** Mudou a conta, muda o nome: o fundo antigo nao e reaproveitado. */
const VERSAO = 1

const fazendo = new Map<string, Promise<void>>()

/** Sem recorte nao ha buraco: o fundo e a propria placa. */
export async function fundoSemPersonagem(img: Pick<ImagemDoAnime, 'placa' | 'recorte' | 'caixa' | 'largura' | 'altura'>): Promise<FundoPronto> {
  if (!img.recorte) return { caminho: img.placa, url: publish(img.placa) }
  const alvo = img.placa.replace(/\.jpg$/i, '') + `-f${VERSAO}.jpg`
  if (existsSync(alvo)) {
    // A faxina olha a data: quem esta em uso nao vai embora.
    try {
      utimesSync(alvo, new Date(), new Date())
    } catch {
      // So a data.
    }
  } else {
    if (!fazendo.has(alvo)) fazendo.set(alvo, gravar(img, alvo).finally(() => fazendo.delete(alvo)))
    await fazendo.get(alvo)
  }
  return { caminho: alvo, url: publish(alvo) }
}

async function gravar(img: Pick<ImagemDoAnime, 'placa' | 'recorte' | 'caixa' | 'largura' | 'altura'>, alvo: string): Promise<void> {
  const { largura: W, altura: H, caixa } = img
  const rgb = await sharp(img.placa).removeAlpha().toColourspace('srgb').raw().toBuffer()
  const { data, info } = await sharp(img.recorte).extractChannel(3).toColourspace('b-w').raw().toBuffer({ resolveWithObject: true })
  const x0 = Math.round(caixa.x * W)
  const y0 = Math.round(caixa.y * H)
  const alfa = new Uint8Array(W * H)
  for (let y = 0; y < info.height; y++) {
    const Y = y + y0
    if (Y < 0 || Y >= H) continue
    for (let x = Math.max(0, -x0); x < info.width && x + x0 < W; x++) alfa[Y * W + x + x0] = data[y * info.width + x]!
  }
  const cheio = await taparFundo(rgb, alfa, W, H)
  const meia = `${alvo}.meia.jpg`
  await sharp(cheio, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(meia)
  renameSync(meia, alvo)
}

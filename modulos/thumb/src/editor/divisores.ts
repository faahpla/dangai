import { create } from 'zustand'
import {
  CENTRO_DO_DIVISOR,
  COR_ORIGINAL_DO_DIVISOR,
  degradeDaCor,
  FAIXA_DO_DIVISOR,
  PNG_DA_FORMA_DO_RASGO,
  PNG_DO_DIVISOR,
  brilhoPorDentro,
  recolorirDivisor,
  tomDoBrilho,
  type DivisorDaThumb,
  type ModeloComPng,
  type PixelsRgba,
  type Tinta,
} from '../../shared/thumb'
import type { DivisorPronto } from './desenho'

/**
 * [thumb] OS DIVISORES NA TELA: os PNGs dos modelos (modulos/thumb/assets/
 * divisores, embutidos no bundle como data: -- imagem de file:// "suja" o
 * canvas e o toBlob do Salvar PNG falharia), os pixels deles e o recolorido
 * de cada cor (shared/divisores.ts), guardados para a previa redesenhar sem
 * refazer a conta. A previa e o PNG final desenham o MESMO canvas, no
 * tamanho do arquivo (1080x1920): no PNG, 1 px dele = 1 px da thumb.
 */

/** Os PNGs como data: (o Vite embute; no teste sem DOM isto nunca roda). */
function arquivosEmbutidos(): Record<string, () => Promise<string>> {
  return import.meta.glob<string>('../../assets/divisores/*.png', { query: '?inline', import: 'default' })
}

/** Cada vez que um divisor fica pronto, a previa redesenha. */
export const useDivisoresProntos = create<{ versao: number }>(() => ({ versao: 0 }))

const pixels = new Map<string, Promise<PixelsRgba>>()
/** Os prontos: `modelo|cor` (cor vazia = a original). */
const prontos = new Map<string, DivisorPronto>()
const preparando = new Map<string, Promise<DivisorPronto | null>>()
/** O ultimo pronto de cada modelo: a previa mostra este enquanto a cor nova recolore (sem piscar). */
const ultimoDoModelo = new Map<string, DivisorPronto>()
/** Poucas cores guardadas (o seletor livre cria uma por arrastar). */
const MAXIMO_GUARDADO = 8

function semDom(): boolean {
  return typeof document === 'undefined' || typeof Image === 'undefined'
}

async function lerPixels(nome: string): Promise<PixelsRgba> {
  let p = pixels.get(nome)
  if (!p) {
    p = (async () => {
      const arquivos = arquivosEmbutidos()
      const chave = Object.keys(arquivos).find((k) => k.endsWith(`/${nome}`))
      if (!chave) throw new Error(`O divisor ${nome} nao esta no app.`)
      const url = await arquivos[chave]!()
      const img = new Image()
      img.src = url
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) throw new Error('O canvas nao abriu.')
      ctx.drawImage(img, 0, 0)
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height)
      return { largura: d.width, altura: d.height, dados: d.data }
    })()
    pixels.set(nome, p)
    p.catch(() => pixels.delete(nome))
  }
  return p
}

/**
 * O divisor como o desenho recebe: o da thumb e, desde 16/11, a TINTA dele
 * (o degrade do estilo, o proprio ou o da linha 2; thumbEfetiva). Sem `tinta`
 * (um chamador de antes), a `cor` com o degrade de luz, como sempre foi.
 */
type DivisorParaDesenhar = DivisorDaThumb & { tinta?: Tinta | null }

function tintaDo(d: DivisorParaDesenhar): Tinta | null {
  if (d.tinta !== undefined) return d.tinta
  return d.cor ? { paradas: degradeDaCor(d.cor), cor: d.cor } : null
}

function chaveDo(d: DivisorParaDesenhar): string {
  const brilho = d.modelo === 'rasgo-brilho' || d.modelo === 'rasgo-dentro' ? Math.round(d.brilho) : 0
  const fora = d.modelo === 'rasgo-dentro' ? Math.round(d.brilhoFora ?? 0) : 0
  const tinta = tintaDo(d)
  const daTinta = tinta ? `${tinta.cor}:${tinta.paradas.map((p) => `${p.em}${p.cor}`).join(',')}` : ''
  return `${d.modelo}|${d.modelo === 'linha' ? (tinta?.cor ?? '') : daTinta}|${d.modelo === 'linha' ? String(d.contorno) : ''}|${brilho}|${fora}`
}

/** A Linha: a cor principal da tinta (ou a branca de sempre). */
function linhaDo(d: DivisorParaDesenhar): DivisorPronto {
  return { tipo: 'linha', cor: tintaDo(d)?.cor ?? COR_ORIGINAL_DO_DIVISOR.linha, contorno: d.contorno }
}

/** O azul do brilho do Rasgo com brilho original (o do MEIO.png, um pouco mais claro). */
const BRILHO_ORIGINAL = '#2f74e0'

function misturar(hex: string, alvo: [number, number, number], quanto: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (alvo[i]! - v) * quanto))
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`
}

/**
 * (12/11) O BRILHO MAIOR do Rasgo com brilho (0-100): por baixo do PNG, a forma
 * do rasgo borrada e clara (o halo que cresce com o valor); por cima, a mesma
 * forma, nitida, na cor do brilho com um pouco de opacidade -- o meio do rasgo
 * fica menos escuro. Pedido do Levi comparando com o thumb de referencia.
 */
function comBrilho(
  base: HTMLCanvasElement,
  forma: PixelsRgba,
  cor: string | null,
  brilho: number,
  opcoes: { miolo?: boolean; embaixo?: HTMLCanvasElement | null } = {},
): HTMLCanvasElement {
  const b = Math.min(100, Math.max(0, brilho)) / 100
  const tom = cor ? tomDoBrilho(cor) : BRILHO_ORIGINAL
  const pintar = (cssCor: string): HTMLCanvasElement => {
    const c = document.createElement('canvas')
    c.width = forma.largura
    c.height = forma.altura
    const x = c.getContext('2d')!
    const d = new Uint8ClampedArray(forma.dados)
    x.putImageData(new ImageData(d as Uint8ClampedArray<ArrayBuffer>, forma.largura, forma.altura), 0, 0)
    x.globalCompositeOperation = 'source-in'
    x.fillStyle = cssCor
    x.fillRect(0, 0, c.width, c.height)
    return c
  }
  const halo = pintar(misturar(tom, [255, 255, 255], 0.45))
  const miolo = pintar(tom)
  const out = document.createElement('canvas')
  out.width = base.width
  out.height = base.height
  const ctx = out.getContext('2d')!
  // O halo e a forma ESTICADA na vertical em volta do centro (o rasgo e fino: so
  // borrar espalha pouca cor) e borrada; duas passadas, uma larga e uma perto.
  const centro = CENTRO_DO_DIVISOR['rasgo-brilho']
  const esticada = (k: number): void => {
    const h = out.height * k
    ctx.drawImage(halo, 0, centro - centro * k, out.width, h)
  }
  ctx.filter = `blur(${Math.round(40 + 160 * b)}px)`
  ctx.globalAlpha = 0.45 + 0.55 * b
  esticada(1 + 5 * b)
  esticada(1 + 5 * b)
  ctx.filter = `blur(${Math.round(12 + 48 * b)}px)`
  ctx.globalAlpha = 0.4 + 0.6 * b
  esticada(1 + 1.5 * b)
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  // (28/11) O Brilho fora do Brilho dentro: o brilho que ja vem no PNG do Rasgo com brilho entra por baixo.
  if (opcoes.embaixo) ctx.drawImage(opcoes.embaixo, 0, 0)
  ctx.drawImage(base, 0, 0)
  if (opcoes.miolo !== false) {
    ctx.globalAlpha = 0.75 * b
    ctx.drawImage(miolo, 0, 0)
    ctx.globalAlpha = 1
  }
  return out
}

/**
 * (28/11) O BRILHO FORA do Brilho dentro com a MESMA receita do Rasgo com brilho
 * (Levi: "n chega no mesmo nivel"): o brilho que o MEIO.png ja tem em volta (na cor
 * da tinta) aparece aos poucos ate 15, e o halo esticado e borrado do comBrilho
 * cresce com o valor -- 100 aqui = o Rasgo com brilho em 100 (sem clarear o miolo,
 * que e o brilho de dentro).
 */
async function comBrilhoFora(base: HTMLCanvasElement, forma: PixelsRgba, tinta: Tinta | null, fora: number): Promise<HTMLCanvasElement> {
  const meio = await lerPixels(PNG_DO_DIVISOR['rasgo-brilho'])
  const dados = tinta ? recolorirDivisor('rasgo-brilho', tinta, meio, forma) : new Uint8ClampedArray(meio.dados)
  const embaixo = document.createElement('canvas')
  embaixo.width = meio.largura
  embaixo.height = meio.altura
  const ctx = embaixo.getContext('2d')!
  ctx.putImageData(new ImageData(dados as Uint8ClampedArray<ArrayBuffer>, meio.largura, meio.altura), 0, 0)
  if (fora < 15) {
    // Aparece aos poucos: 0 = nada em volta (as thumbs de antes nao mudam).
    const fraco = document.createElement('canvas')
    fraco.width = embaixo.width
    fraco.height = embaixo.height
    const f = fraco.getContext('2d')!
    f.globalAlpha = fora / 15
    f.drawImage(embaixo, 0, 0)
    return comBrilho(base, forma, tinta?.cor ?? null, fora, { miolo: false, embaixo: fraco })
  }
  return comBrilho(base, forma, tinta?.cor ?? null, fora, { miolo: false, embaixo })
}

/** Os pixels do divisor (o original, ou recolorido) num canvas do tamanho do arquivo. */
async function montar(modelo: ModeloComPng, tinta: Tinta | null, brilho = 0, brilhoFora = 0): Promise<DivisorPronto> {
  const cor = tinta?.cor ?? null
  const png = await lerPixels(PNG_DO_DIVISOR[modelo])
  const forma = modelo === 'rasgo-brilho' && (tinta || brilho > 0) ? await lerPixels(PNG_DA_FORMA_DO_RASGO) : null
  // (17/11) O brilho por dentro e sempre desenhado (nao ha PNG pronto dele): a forma + a tinta.
  const dados =
    modelo === 'rasgo-dentro' ? brilhoPorDentro(png, tinta, brilho) : tinta ? recolorirDivisor(modelo, tinta, png, forma) : new Uint8ClampedArray(png.dados)
  const canvas = document.createElement('canvas')
  canvas.width = png.largura
  canvas.height = png.altura
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('O canvas nao abriu.')
  ctx.putImageData(new ImageData(dados as Uint8ClampedArray<ArrayBuffer>, png.largura, png.altura), 0, 0)
  if (modelo === 'rasgo-dentro' && brilhoFora > 0) {
    // (28/11) Com brilho fora, a faixa desenhada (inclinado) e a do Rasgo com brilho: a do rasgo cortaria o halo.
    const fonte = await comBrilhoFora(canvas, png, tinta, brilhoFora)
    return { tipo: 'imagem', fonte, largura: png.largura, altura: png.altura, centro: CENTRO_DO_DIVISOR[modelo], faixa: FAIXA_DO_DIVISOR['rasgo-brilho'] }
  }
  const fonte = forma && brilho > 0 ? comBrilho(canvas, forma, cor, brilho) : canvas
  return { tipo: 'imagem', fonte, largura: png.largura, altura: png.altura, centro: CENTRO_DO_DIVISOR[modelo], faixa: FAIXA_DO_DIVISOR[modelo] }
}

/** O divisor pronto para o desenho (esperando o PNG ficar pronto). null = sem divisor. */
export async function prepararDivisor(d: DivisorParaDesenhar | null): Promise<DivisorPronto | null> {
  if (!d) return null
  if (d.modelo === 'linha') return linhaDo(d)
  if (semDom()) return null
  const chave = chaveDo(d)
  const pronto = prontos.get(chave)
  if (pronto) return pronto
  let p = preparando.get(chave)
  if (!p) {
    p = montar(d.modelo, tintaDo(d), d.modelo === 'rasgo-brilho' || d.modelo === 'rasgo-dentro' ? d.brilho : 0, d.modelo === 'rasgo-dentro' ? (d.brilhoFora ?? 0) : 0)
      .then((m) => {
        prontos.set(chave, m)
        ultimoDoModelo.set(d.modelo, m)
        // A mais antiga sai (Map guarda a ordem de entrada).
        while (prontos.size > MAXIMO_GUARDADO) prontos.delete(prontos.keys().next().value!)
        useDivisoresProntos.setState((s) => ({ versao: s.versao + 1 }))
        return m
      })
      .catch((e: unknown) => {
        console.warn('[thumb] o divisor nao abriu:', e)
        return null
      })
      .finally(() => preparando.delete(chave))
    preparando.set(chave, p)
  }
  return p
}

/** Para a previa: o pronto agora, ou null (e pede; quando ficar pronto, useDivisoresProntos muda). */
export function divisorAgora(d: DivisorParaDesenhar | null): DivisorPronto | null {
  if (!d) return null
  if (d.modelo === 'linha') return linhaDo(d)
  const pronto = prontos.get(chaveDo(d))
  if (pronto) return pronto
  void prepararDivisor(d)
  return ultimoDoModelo.get(d.modelo) ?? null
}

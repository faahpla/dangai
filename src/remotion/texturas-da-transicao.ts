/**
 * AS TEXTURAS DO GLITCH E DO PAPEL RASGADO (2.30), feitas num canvas na hora: sem
 * arquivo, no tamanho do quadro, e sempre as mesmas para a mesma semente -- o
 * preview e o MP4 mostram o mesmo rasgo.
 */

/** Sorteio com semente: 0..1. */
export function sorteio(semente: number): () => number {
  let s = (semente * 2654435761) >>> 0 || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const prontas = new Map<string, string>()
function desenhar(chave: string, w: number, h: number, pintar: (ctx: CanvasRenderingContext2D) => void): string {
  const ja = prontas.get(chave)
  if (ja) return ja
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  pintar(ctx)
  const url = canvas.toDataURL('image/png')
  prontas.set(chave, url)
  return url
}

/** Quantas poses o glitch tem: cada uma fica dois quadros na tela. */
export const POSES_DO_GLITCH = 6

/**
 * O mapa do deslocamento do glitch: vermelho = para o lado, verde = para cima ou
 * para baixo, 128 = parado. Faixas inteiras que escorregam, e uns blocos soltos.
 */
export function mapaDoGlitch(pose: number, deitado: boolean): string {
  const w = deitado ? 480 : 270
  const h = deitado ? 270 : 480
  return desenhar(`glitch-${pose}-${deitado}`, w, h, (ctx) => {
    const sorte = sorteio(pose * 97 + 13)
    ctx.fillStyle = 'rgb(128,128,0)'
    ctx.fillRect(0, 0, w, h)
    let y = 0
    while (y < h) {
      const alto = Math.round(h * (sorte() < 0.35 ? 0.008 + sorte() * 0.02 : 0.03 + sorte() * 0.12))
      if (sorte() < 0.62) {
        const forca = (sorte() < 0.25 ? 127 : 55) * (sorte() < 0.5 ? -1 : 1) * (0.35 + 0.65 * sorte())
        ctx.fillStyle = `rgb(${Math.round(128 + forca)},128,0)`
        ctx.fillRect(0, y, w, alto)
      }
      y += Math.max(1, alto)
    }
    for (let i = 0; i < 9; i++) {
      const lado = Math.round(w * 0.06)
      ctx.fillStyle = `rgb(${Math.round(sorte() * 255)},${Math.round(70 + sorte() * 116)},0)`
      ctx.fillRect(Math.floor((sorte() * w) / lado) * lado, Math.floor((sorte() * h) / lado) * lado, lado * (1 + Math.floor(sorte() * 4)), lado)
    }
  })
}

/** Em que ponto (0..1) da transicao cada faixa horizontal passa para a cena nova. */
export const FAIXAS_DO_GLITCH: readonly { de: number; ate: number; quando: number }[] = (() => {
  const sorte = sorteio(41)
  const faixas: { de: number; ate: number; quando: number }[] = []
  let y = 0
  while (y < 1) {
    const ate = Math.min(1, y + 0.02 + sorte() * 0.11)
    faixas.push({ de: y, ate, quando: 0.3 + 0.4 * sorte() })
    y = ate
  }
  return faixas
})()

/** Em quantas etapas a rachadura desce antes de o papel abrir. */
export const ETAPAS_DA_FENDA = 3

export interface Rasgo {
  /** A metade da esquerda (cheia); a da direita e o resto. */
  esquerda: string
  /** O miolo branco do papel na beira de cada metade, com a sombra que ela faz no vao. */
  beiraEsquerda: string
  beiraDireita: string
  /** A rachadura descendo, antes de as metades se separarem. */
  fendas: string[]
}

const rasgos = new Map<string, Rasgo>()

/** O rasgo de um quadro de w x h: a linha torta de cima a baixo e a fibra do papel. */
export function rasgoDoPapel(largura: number, altura: number): Rasgo {
  const chave = `${largura}x${altura}`
  const ja = rasgos.get(chave)
  if (ja) return ja
  const k = Math.min(1, 1280 / Math.max(largura, altura))
  const w = Math.round(largura * k)
  const h = Math.round(altura * k)
  const base = Math.min(w, h)
  const sorte = sorteio(2030)

  // Ruido em oitavas: a curva grande do rasgo, os degraus e o serrilhado.
  const ruido = (celulas: number): ((y: number) => number) => {
    const v = Array.from({ length: celulas + 2 }, () => sorte() * 2 - 1)
    return (y) => {
      const p = (y / h) * celulas
      const i = Math.floor(p)
      const f = p - i
      const s = f * f * (3 - 2 * f)
      return v[i]! * (1 - s) + v[i + 1]! * s
    }
  }
  const oitavas = [ruido(4), ruido(11), ruido(34), ruido(110)]
  const largoA = [ruido(9), ruido(45), ruido(190)]
  const largoB = [ruido(13), ruido(60), ruido(210)]
  const linha: number[] = []
  const brancoA: number[] = []
  const brancoB: number[] = []
  for (let y = 0; y < h; y++) {
    const u = y / h
    linha.push(
      w * (0.6 - 0.2 * u) +
        base * (0.05 * oitavas[0]!(y) + 0.022 * oitavas[1]!(y) + 0.009 * oitavas[2]!(y) + 0.0035 * oitavas[3]!(y)) +
        (sorte() - 0.5) * 1.6,
    )
    // Uma beira larga e uma fina, como papel de verdade: um lado leva o miolo.
    brancoA.push(base * Math.max(0.012, 0.034 + 0.016 * largoA[0]!(y) + 0.008 * largoA[1]!(y) + 0.004 * largoA[2]!(y)))
    brancoB.push(base * Math.max(0.004, 0.012 + 0.008 * largoB[0]!(y) + 0.005 * largoB[1]!(y) + 0.003 * largoB[2]!(y)))
  }

  const metade = (): string =>
    desenhar(`rasgo-esq-${chave}`, w, h, (ctx) => {
      ctx.fillStyle = '#000'
      for (let y = 0; y < h; y++) ctx.fillRect(0, y, linha[y]!, 1)
    })

  const papel = (ctx: CanvasRenderingContext2D, y: number, de: number, ate: number, impresso: 'de' | 'ate'): void => {
    if (ate - de < 0.5) return
    const g = ctx.createLinearGradient(de, 0, ate, 0)
    // Encostado na impressao o papel e mais escuro (ela faz sombra); na ponta, afina e clareia.
    const [a, b] = impresso === 'de' ? [0, 1] : [1, 0]
    g.addColorStop(a, '#cfc8bb')
    g.addColorStop(Math.abs(a - 0.22), '#ece7dd')
    g.addColorStop(b, '#fbf9f4')
    ctx.fillStyle = g
    ctx.fillRect(de, y, ate - de, 1)
    // A fibra: um risquinho mais claro ou mais escuro em cada linha.
    const x = de + sorte() * (ate - de)
    ctx.fillStyle = sorte() < 0.5 ? 'rgba(150,140,125,0.22)' : 'rgba(255,255,255,0.75)'
    ctx.fillRect(x, y, Math.min(ate - x, 2 + sorte() * 7), 1)
  }

  const beira = (nome: string, lado: -1 | 1): string =>
    desenhar(`rasgo-${nome}-${chave}`, w, h, (ctx) => {
      const vao = base * 0.05
      for (let y = 0; y < h; y++) {
        const x = linha[y]!
        // A sombra no vao: mais larga de um lado, como a luz que vem de cima.
        const s = ctx.createLinearGradient(x, 0, x - lado * vao, 0)
        s.addColorStop(0, 'rgba(0,0,0,0.6)')
        s.addColorStop(0.35, 'rgba(0,0,0,0.25)')
        s.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = s
        ctx.fillRect(lado < 0 ? x : x - vao, y, vao, 1)
        // Um pixel a mais para dentro do vao, para cobrir a beira da imagem.
        if (lado < 0) papel(ctx, y, x - brancoA[y]!, x + 1, 'de')
        else papel(ctx, y, x - 1, x + brancoB[y]!, 'ate')
      }
    })

  const fenda = (etapa: number): string =>
    desenhar(`rasgo-fenda${etapa}-${chave}`, w, h, (ctx) => {
      const ate = (h * (etapa + 1)) / ETAPAS_DA_FENDA
      const ultima = etapa === ETAPAS_DA_FENDA - 1
      for (let y = 0; y < Math.min(h, ate); y++) {
        // Afina ate a ponta, que ainda esta rasgando.
        const f = ultima ? 1 : Math.min(1, (ate - y) / (h * 0.3)) ** 0.8
        papel(ctx, y, linha[y]! - brancoA[y]! * f, linha[y]!, 'de')
        papel(ctx, y, linha[y]!, linha[y]! + brancoB[y]! * f, 'ate')
        ctx.fillStyle = 'rgba(20,16,12,0.55)'
        ctx.fillRect(linha[y]! - 0.8 * f, y, 1.6 * f, 1)
      }
    })

  const pronto: Rasgo = {
    esquerda: metade(),
    beiraEsquerda: beira('besq', -1),
    beiraDireita: beira('bdir', 1),
    fendas: Array.from({ length: ETAPAS_DA_FENDA }, (_, i) => fenda(i)),
  }
  rasgos.set(chave, pronto)
  return pronto
}

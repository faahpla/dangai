import type { Aviso } from './preflight'
import { amostrarCamera, coberturaDaFonte, fonteDaCamera, janelaDaCamera } from './camera'
import { duracaoDoTrecho, segundosDoClipe, VIDEO_FPS, type CaptionBlock, type ImageAsset, type Scene, type Transcript } from './contract'
import { acimaDaVoz, encaixarNoCorte, estaloDoTrecho } from './encaixar-som'
import { tamanhoDaCabeca, type Cabeca } from './plano-da-cena'

/**
 * O CONFERIR (2.30): o que se descobria so assistindo o video pronto -- close
 * demais, barra preta, personagem cortado, cena repetida, som alto ou fora do
 * corte. A conta e daqui; quem olha os quadros e o main (conferir-quadros.ts) e
 * quem mede o som, medirSom.
 *
 * Calibrado nos videos que ele finalizou: aviso que apareceria em cena que ele
 * aprovou ensina o olho a ignorar a lista.
 */
export const REGUA = {
  /** A cabeca na TELA, em alturas dela: acima disto e o "super close" que ele devolve. */
  superClose: 0.95,
  /**
   * Quanto da cabeca precisa aparecer (do que caberia na tela). Abaixo de
   * `deProposito` ela mal encosta: a tela esta mostrando OUTRA coisa.
   */
  cabecaVisivel: 0.6,
  deProposito: 0.12,
  /** O som bate perto do corte, mas nao nele (s). */
  foraDoCorte: [0.15, 0.35] as const,
  /** Acima da voz (dB). */
  somAlto: 0,
}

/** O que o main viu num quadro da cena, em fracao da imagem ORIGINAL. */
export interface QuadroVisto {
  cabecas: Cabeca[]
  /** Quanto e faixa preta em cada borda da imagem. */
  barra: { cima: number; baixo: number; esquerda: number; direita: number }
  /** Largura/altura da imagem. */
  aspecto: number
}

/** Uma cena a olhar: o arquivo e o instante dele no meio da cena. */
export interface CenaParaOlhar {
  cena: number
  path: string
  instante: number
  duracao?: number
}

const meio = (s: Scene): number => (s.end - s.start) / 2

/** As cenas que valem olhar: tela cheia, sem o rosto dele, sem giro nem imagem inteira. */
export function cenasParaOlhar(scenes: readonly Scene[], images: readonly ImageAsset[], capaDoRosto: string | null): CenaParaOlhar[] {
  return scenes.flatMap((s, i) => {
    const im = images[s.imageIndex]
    if (!im || im.path === capaDoRosto || s.imageIndexB !== null || s.rotation !== 0) return []
    if (s.rosto !== undefined && s.rosto !== 'nenhum' && s.rosto !== 'janela') return []
    if ((im as { inteira?: boolean }).inteira || im.invertido) return []
    return [{ cena: i, path: im.path, instante: im.kind === 'video' ? s.sourceStart + segundosDoClipe(s, meio(s)) : 0, ...(im.durationSec ? { duracao: im.durationSec } : {}) }]
  })
}

/** O pedaco da imagem original que a cena mostra no meio dela. */
export function janelaVista(s: Scene, im: ImageAsset, quadro: number): { left: number; top: number; width: number; height: number } {
  const aspecto = im.width / Math.max(im.height, 1)
  const cob = coberturaDaFonte(aspecto, quadro)
  const recorte = { left: (1 - cob.largura) * im.focusX, top: (1 - cob.altura) * im.focusY, width: cob.largura, height: cob.altura }
  if (s.camera) {
    const j = janelaDaCamera(amostrarCamera(s.camera, 0.5), fonteDaCamera(im, s.camera, quadro).aspecto, quadro)
    // Camera antiga anda dentro do recorte 9:16, e nao da imagem original.
    return s.camera.source === true && im.urlSource
      ? j
      : { left: recorte.left + j.left * recorte.width, top: recorte.top + j.top * recorte.height, width: j.width * recorte.width, height: j.height * recorte.height }
  }
  const z = (s.escala ?? 1) * (s.effect === 'zoom-in' || s.effect === 'zoom-out' ? 1 + s.intensity / 2 : 1)
  const o = s.escala !== undefined ? (s.escalaOrigem ?? { x: 0.5, y: 0.5 }) : { x: 0.5, y: 0.5 }
  const width = recorte.width / z
  const height = recorte.height / z
  return { left: recorte.left + (recorte.width - width) * o.x, top: recorte.top + (recorte.height - height) * o.y, width, height }
}

/** O que os quadros contam: super close, barra preta e personagem cortado ou de lado. */
export function conferirQuadros(
  scenes: readonly Scene[],
  images: readonly ImageAsset[],
  quadro: number,
  vistos: readonly { cena: number; visto: QuadroVisto | null }[],
): Aviso[] {
  const avisos: Aviso[] = []
  for (const { cena, visto } of vistos) {
    const s = scenes[cena]
    const im = s && images[s.imageIndex]
    if (!s || !im || !visto) continue
    const j = janelaVista(s, im, quadro)
    const n = cena + 1

    const b = visto.barra
    const preto = Math.max(b.cima - j.top, b.esquerda - j.left, j.top + j.height - (1 - b.baixo), j.left + j.width - (1 - b.direita))
    if (preto > 0.012) avisos.push({ tipo: 'barra-preta', texto: `Cena ${n}: a barra preta do anime aparece na tela. Aproxime um pouco para ela sair.`, scene: cena })

    const naTela = visto.cabecas.map((c) => {
      const x0 = Math.max(c.x, j.left)
      const x1 = Math.min(c.x + c.w, j.left + j.width)
      const y0 = Math.max(c.y, j.top)
      const y1 = Math.min(c.y + c.h, j.top + j.height)
      return {
        t: tamanhoDaCabeca(c, visto.aspecto) / j.height,
        // De lado e que o corte incomoda: a testa fora do quadro e o anime de sempre.
        visivel: Math.max(0, x1 - x0) / Math.min(c.w, j.width),
        aparece: x1 > x0 && y1 > y0,
      }
    })
    const maior = naTela.filter((c) => c.aparece && c.visivel >= REGUA.cabecaVisivel).sort((a, b) => b.t - a.t)[0]
    // Alguem inteiro na tela junto com a cabeca enorme: a enorme e a nuca de quem
    // esta na frente, e a cena e do outro.
    const outroInteiro = naTela.some((c) => c !== maior && c.t >= 0.2 && c.t < 0.7 && c.visivel >= 0.9)
    if (maior && maior.t >= REGUA.superClose && !outroInteiro) {
      avisos.push({ tipo: 'super-close', texto: `Cena ${n}: o rosto toma a tela inteira (super close).`, scene: cena })
      continue
    }
    // So quando NINGUEM esta inteiro na tela: com dois, um deles sempre fica de lado.
    const grandes = naTela.filter((c) => c.t >= 0.2 && c.aparece && c.visivel >= REGUA.deProposito)
    if (grandes.length > 0 && !grandes.some((c) => c.visivel >= REGUA.cabecaVisivel)) {
      avisos.push({ tipo: 'personagem-cortado', texto: `Cena ${n}: o rosto está cortado pela borda da tela.`, scene: cena })
    }
  }
  return avisos
}

/** A mesma imagem de novo: o mesmo pedaco do mesmo clipe em duas cenas que nao sao continuacao. */
export function cenasRepetidas(scenes: readonly Scene[], images: readonly ImageAsset[], capaDoRosto: string | null): Aviso[] {
  const usos = new Map<string, { cena: number; de: number; ate: number; video: boolean }[]>()
  const avisos: Aviso[] = []
  scenes.forEach((s, cena) => {
    const im = images[s.imageIndex]
    if (!im || im.path === capaDoRosto || s.rosto === 'cheio') return
    const de = im.kind === 'video' ? s.sourceStart : 0
    const uso = { cena, de, ate: im.kind === 'video' ? de + segundosDoClipe(s, s.end - s.start) : 1, video: im.kind === 'video' }
    const antes = usos.get(im.path.toLowerCase()) ?? []
    const igual = antes.find((a) => {
      // A cena cortada em duas segue de onde parou: e a mesma cena, e nao repeticao.
      if (a.cena === cena - 1 && uso.video && Math.abs(a.ate - uso.de) < 0.15) return false
      return Math.min(a.ate, uso.ate) - Math.max(a.de, uso.de) > 0.25 * Math.min(a.ate - a.de, uso.ate - uso.de)
    })
    if (igual) avisos.push({ tipo: 'cena-repetida', texto: `Cena ${cena + 1}: a mesma imagem da cena ${igual.cena + 1}.`, scene: cena })
    usos.set(im.path.toLowerCase(), [...antes, uso])
  })
  return avisos
}

export interface SomParaConferir {
  id: string
  fileName: string
  at: number
  durationSec: number
  inicioSec: number
  usarSec: number | null
  gainDb: number
  medida: { ataqueSec?: number; lufsMomentaneoMax: number | null } | null | undefined
}

/**
 * Projeto de antes da 2.30: a imagem troca num ponto e a legenda num outro, a um ou
 * tres quadros. Depois do "Arrumar" o aviso nunca volta -- corte que ele puxou de
 * proposito nao e erro.
 */
export function conferirSincronia(
  scenes: readonly Scene[],
  captions: readonly Pick<CaptionBlock, 'from'>[],
  transcript: Pick<Transcript, 'alinhado' | 'noSom'> | null,
): Aviso[] {
  if (!transcript?.alinhado || transcript.noSom || captions.length === 0) return []
  const fora = scenes.slice(1).filter((s) => {
    const quadro = Math.round(s.start * VIDEO_FPS)
    const perto = Math.min(...captions.map((c) => Math.abs(c.from - quadro)))
    return perto >= 1 && perto <= 3
  }).length
  if (fora < 3) return []
  return [{ tipo: 'fora-da-fala', texto: `Em ${fora} cortes a imagem e a legenda trocam em pontos diferentes da voz. O Arrumar junta tudo no começo da fala.` }]
}

/** Som mais alto que a voz, e efeito que bate perto do corte sem cair nele. */
export function conferirSons(sons: readonly SomParaConferir[], scenes: readonly Scene[]): Aviso[] {
  const cortes = scenes.slice(1).map((s) => s.start)
  return sons.flatMap((som): Aviso[] => {
    if (!som.medida) return []
    const nome = som.fileName.replace(/\.[^.]+$/, '')
    const cena = Math.max(0, scenes.findIndex((s) => som.at >= s.start && som.at < s.end))
    const saida: Aviso[] = []
    const acima = acimaDaVoz(som.medida.lufsMomentaneoMax, som.gainDb)
    if (acima !== null && acima > REGUA.somAlto) {
      saida.push({ tipo: 'som-alto', texto: `"${nome}" (cena ${cena + 1}) está ${Math.max(1, Math.round(acima))} dB mais alto que a voz.`, scene: cena, som: som.id })
    }
    const estalo = estaloDoTrecho(som, som.medida.ataqueSec)
    const certo = encaixarNoCorte(som, som.medida.ataqueSec, cortes, REGUA.foraDoCorte[1])
    if (estalo !== undefined && certo && duracaoDoTrecho(som) <= 4) {
      const erro = Math.abs(som.at + estalo - certo.corte)
      if (erro > REGUA.foraDoCorte[0] && erro <= REGUA.foraDoCorte[1]) {
        saida.push({ tipo: 'som-fora-do-corte', texto: `"${nome}" (cena ${cena + 1}) bate ${erro.toFixed(1).replace('.', ',')} s ${som.at + estalo > certo.corte ? 'depois' : 'antes'} do corte.`, scene: cena, som: som.id })
      }
    }
    return saida
  })
}

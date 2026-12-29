import { z } from 'zod'
import { corpoNaTela, type Retangulo } from './lugar-do-personagem'
import { imagemDoAnimeSchema, limita } from './anime'
import type { SceneEffect } from './contract'

/**
 * (2.33) O PARALLAX: numa imagem parada (manga, arte, capa, ou o quadro de um
 * clipe congelado) o personagem e o fundo andam em ritmos diferentes, como se a
 * camera se mexesse na frente deles.
 *
 * Duas camadas: o personagem recortado, e a mesma imagem sem ele (o buraco ja
 * tapado). As regras que nao mudam: a borda da imagem nunca aparece, e o lado em
 * que o quadro cortou o personagem sai pela borda da tela (lugar-do-personagem.ts).
 * Quando nao ha recorte, ou quando nao da para esconder o corte, a cena usa o
 * movimento comum parecido (`movimentoComum`).
 */

export const DIRECOES_DO_PARALLAX = ['aproximar', 'afastar', 'esquerda', 'direita', 'cima', 'baixo'] as const
export type DirecaoDoParallax = (typeof DIRECOES_DO_PARALLAX)[number]

export const parallaxSchema = z.object({
  forca: z.number().min(0).max(1).default(0.5),
  /** Para onde o personagem vai, ou se a camera chega perto. */
  direcao: z.enum(DIRECOES_DO_PARALLAX).default('aproximar'),
})
export type Parallax = z.infer<typeof parallaxSchema>
export const PARALLAX_PADRAO: Parallax = { forca: 0.5, direcao: 'aproximar' }

/** As duas camadas prontas (caminho no main, endereco da sessao no desenho). Medidas em fracao: o tamanho do arquivo nao importa. */
export const camadasSchema = z.object({
  fundo: z.string(),
  pessoa: z.string(),
  imagem: imagemDoAnimeSchema.pick({ largura: true, altura: true, caixa: true, toca: true, rosto: true }),
})
export type Camadas = z.infer<typeof camadasSchema>

/** De que arquivo e de que instante sai a imagem de uma metade do bloco: a chave das camadas. */
export function origemDoParallax(
  imagem: { path: string; kind?: string; invertido?: boolean | undefined; caminhoInvertido?: string | undefined },
  entrada: number,
): { origem: string; instante: number; chave: string } {
  const origem = imagem.invertido && imagem.caminhoInvertido ? imagem.caminhoInvertido : imagem.path
  const instante = imagem.kind === 'video' ? Math.max(0, entrada) : 0
  return { origem, instante, chave: `${origem}|${Math.round(instante * 1000)}` }
}

/** O movimento pronto mais parecido, para quando nao da para separar o personagem. */
export function movimentoComum(p: Parallax): { effect: SceneEffect; intensity: number } {
  const efeito = { aproximar: 'zoom-in', afastar: 'zoom-out', esquerda: 'pan-left', direita: 'pan-right', cima: 'pan-up', baixo: 'pan-down' } as const
  return { effect: efeito[p.direcao], intensity: 0.05 + 0.1 * p.forca }
}

/** Ate quanto a imagem cresce para esconder as bordas. Passou disso, o enquadramento dele mudaria demais. */
const CRESCE = 1.35
/** Quanto a imagem pode sair do enquadramento pedido, em fracao da janela. */
const DESVIO = 0.12
/** O corte passa da borda por isto (fracao da janela): a beirada do recorte e serrilhada. */
const SOBRA = 0.004

/** Ele sempre um triz maior que o buraco: aparece menos do fundo inventado em volta. */
const MAIOR = 1.015

const SENTIDO: Readonly<Record<DirecaoDoParallax, readonly [number, number]>> = {
  aproximar: [0, 0],
  afastar: [0, 0],
  esquerda: [-1, 0],
  direita: [1, 0],
  cima: [0, -1],
  baixo: [0, 1],
}

interface Camada {
  escala: number
  dx: number
  dy: number
}

/** Quanto cada camada anda e cresce, com `u` de 0 a 1 (o ritmo do bloco ja aplicado). */
function passo(p: Parallax, w: number, h: number, u: number): { pessoa: Camada; fundo: Camada } {
  const [sx, sy] = SENTIDO[p.direcao]
  if (sx === 0 && sy === 0) {
    const v = p.direcao === 'aproximar' ? u : 1 - u
    return { pessoa: { escala: MAIOR + 0.2 * p.forca * v, dx: 0, dy: 0 }, fundo: { escala: 1 + 0.05 * p.forca * v, dx: 0, dy: 0 } }
  }
  const k = 2 * u - 1
  const anda = 0.085 * p.forca * Math.min(w, h) * k
  return { pessoa: { escala: MAIOR, dx: anda * sx, dy: anda * sy }, fundo: { escala: 1, dx: anda * 0.25 * sx, dy: anda * 0.25 * sy } }
}

export interface LugarDoParallax {
  fundo: Retangulo
  /** O recorte (com a margem transparente dele). */
  pessoa: Retangulo
}

export interface JanelaDoParallax {
  w: number
  h: number
  /** O enquadramento dele, 0 a 1 em cada eixo (o mesmo do bloco). */
  focoX: number
  focoY: number
}

/**
 * De onde as duas camadas crescem: entre o rosto e o pe dele. Crescendo do rosto, o
 * ombro descia e deixava a mostra o fundo inventado; dali para baixo o contorno
 * inteiro anda para fora e tapa o proprio buraco.
 */
function ancora(img: Camadas['imagem']): { x: number; y: number } {
  return { x: img.rosto.x, y: img.rosto.y + (img.caixa.y + img.caixa.h - img.rosto.y) * 0.6 }
}

/** A imagem parada na janela, antes de qualquer movimento: o canto dela e o tamanho. */
function assentar(img: Camadas['imagem'], j: JanelaDoParallax, p: Parallax): Retangulo | null {
  const asp = img.largura / img.altura
  const base = Math.max(j.w, j.h * asp)
  const corpo = corpoNaTela(img, { x: img.caixa.x, y: img.caixa.y, w: img.caixa.w, h: img.caixa.h })
  const de = ancora(img)
  const pontas = [passo(p, j.w, j.h, 0), passo(p, j.w, j.h, 1)]
  // Em cada eixo: o canto da imagem so pode ficar entre dois numeros.
  const eixo = (tam: number, janela: number, foco: number, meio: number, de: number, ate: number, cortaDe: boolean, cortaAte: boolean, anda: 'dx' | 'dy'): number | null => {
    let min = -Infinity
    let max = Infinity
    // A camada cresce em volta de um ponto da imagem: a borda `b` dela cai em x + tam * (r + (b - r) * escala) + anda.
    const borda = (b: number, r: number, c: Camada): number => tam * (r + (b - r) * c.escala) + c[anda]
    for (const t of pontas) {
      max = Math.min(max, -borda(0, meio, t.fundo))
      min = Math.max(min, janela - borda(1, meio, t.fundo))
      if (cortaDe) max = Math.min(max, -borda(de, meio, t.pessoa) - SOBRA * janela)
      if (cortaAte) min = Math.max(min, janela - borda(ate, meio, t.pessoa) + SOBRA * janela)
    }
    if (min > max) return null
    const pedido = (janela - tam) * foco
    const certo = limita(pedido, min, max)
    return Math.abs(certo - pedido) > DESVIO * janela ? null : certo
  }
  for (let z = 1; z <= CRESCE + 1e-6; z += 0.005) {
    const w = base * z
    const h = w / asp
    const x = eixo(w, j.w, j.focoX, de.x, corpo.x, corpo.x + corpo.w, img.toca.e, img.toca.d, 'dx')
    const y = eixo(h, j.h, j.focoY, de.y, corpo.y, corpo.y + corpo.h, img.toca.c, img.toca.b, 'dy')
    if (x !== null && y !== null) return { x, y, w, h }
  }
  return null
}

/** Onde cada camada fica no ponto `u` do bloco. null = nao da sem mostrar um corte: use o movimento comum. */
export function lugarDoParallax(img: Camadas['imagem'], j: JanelaDoParallax, p: Parallax, u: number): LugarDoParallax | null {
  const r = assentar(img, j, p)
  if (!r) return null
  const t = passo(p, j.w, j.h, u)
  const de = ancora(img)
  const por = (c: Camada, caixa: Retangulo): Retangulo => ({
    x: r.x + r.w * (de.x + (caixa.x - de.x) * c.escala) + c.dx,
    y: r.y + r.h * (de.y + (caixa.y - de.y) * c.escala) + c.dy,
    w: r.w * caixa.w * c.escala,
    h: r.h * caixa.h * c.escala,
  })
  return { fundo: por(t.fundo, { x: 0, y: 0, w: 1, h: 1 }), pessoa: por(t.pessoa, img.caixa) }
}

/** Da para mexer sem mostrar corte nenhum, neste enquadramento? */
export const cabeParallax = (img: Camadas['imagem'], j: JanelaDoParallax, p: Parallax): boolean => assentar(img, j, p) !== null

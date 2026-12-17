import { z } from 'zod'

/**
 * (2.25) AS CENAS DE ANIME: "quero algo mais pro anime mesmo, que tenha
 * identidade propria". Um motion em que a CENA vira desenho junto com a letra:
 * o quadro congela, o personagem sai do fundo e passa na frente do titulo.
 *
 * O quadro congelado e um arquivo (a PLACA), tirado do clipe na hora de criar.
 * O recorte e o contorno do personagem sao feitos dela uma vez e guardados:
 * o preview e o render so mostram imagens paradas, e saem iguais.
 */
/** Os calmos, de pagina: sem impacto, com versao clara e escura. */
export const CARTAZES = ['cartaz', 'perfil', 'muro', 'olhar', 'retrato'] as const
export const MODELOS_DE_ANIME = ['entrada', 'golpe', 'manga', 'impacto', 'duelo', 'posto', 'episodio', 'fala', ...CARTAZES] as const
export type ModeloDeAnime = (typeof MODELOS_DE_ANIME)[number]
/**
 * (2.26) Os que a galeria ainda oferece: "o que for muito extravagante tu tira
 * fora". Os outros so continuam desenhados para os projetos que ja os usam.
 */
export const MOMENTOS = ['entrada', 'retrato', 'olhar', 'muro'] as const satisfies readonly ModeloDeAnime[]
export const ehDeAnime = (m: string): m is ModeloDeAnime => (MODELOS_DE_ANIME as readonly string[]).includes(m)

export const ehCartaz = (m: string): boolean => (CARTAZES as readonly string[]).includes(m)
/** Os que tem pagina para virar clara ou escura, e como cada um nasce. */
export const PAGINA_DO_MODELO: Partial<Record<ModeloDeAnime, 'clara' | 'escura'>> = { cartaz: 'clara', perfil: 'escura', olhar: 'clara', retrato: 'clara', episodio: 'clara' }

const fracao = z.number().finite()
export const imagemDoAnimeSchema = z.object({
  /** De onde saiu: o clipe e o instante dele. Com isso o app refaz os arquivos se sumirem. */
  origem: z.string(),
  instante: z.number().default(0),
  placa: z.string(),
  /** A luz media do quadro, de 0 a 1: a cena escura e clareada antes de virar tinta, senao sai uma mancha preta. */
  luz: z.number().min(0).max(1).default(0.4),
  largura: z.number().positive(),
  altura: z.number().positive(),
  /** O personagem sem o fundo, e a mancha um pouco maior que ele (o contorno de tinta). Vazios = sem recorte. */
  recorte: z.string().default(''),
  contorno: z.string().default(''),
  /** O retangulo do recorte, em fracao da placa. */
  caixa: z.object({ x: fracao, y: fracao, w: fracao, h: fracao }).default({ x: 0, y: 0, w: 1, h: 1 }),
  /** Que bordas do quadro cortam o personagem: cima, baixo, esquerda, direita. */
  toca: z.object({ c: z.boolean(), b: z.boolean(), e: z.boolean(), d: z.boolean() }).default({ c: false, b: true, e: false, d: false }),
  /** O meio do rosto, em fracao da placa. */
  rosto: z.object({ x: fracao, y: fracao }).default({ x: 0.5, y: 0.35 }),
  /** O tamanho do rosto, em fracao da largura da placa: o quanto chegar perto num close. */
  tamanhoDoRosto: z.number().min(0.02).max(1).default(0.2),
})
export type ImagemDoAnime = z.infer<typeof imagemDoAnimeSchema>

/** As imagens prontas com o endereco delas nesta sessao (caminho -> URL). */
export interface CenaDeAnimePronta {
  imagem: ImagemDoAnime
  urls: Record<string, string>
}
/** O modelo que tira o personagem do fundo: baixa uma vez, quando ele pede. */
export interface EstadoDoRecorte {
  pronto: boolean
  baixando: boolean
  mb: number
}

/**
 * Tira da mancha do personagem os pedacos soltos e pequenos (um brilho, uma
 * folha) que o modelo deixa para tras. Pedaco grande fica: pode ser a espada.
 */
export function limparMancha(a: Uint8Array, w: number, h: number, menor = 0.03): Uint8Array {
  const dono = new Int32Array(w * h)
  const areas = [0]
  const pilha: number[] = []
  for (let i = 0; i < a.length; i++) {
    if (a[i]! < 64 || dono[i]) continue
    const n = areas.length
    let area = 0
    dono[i] = n
    pilha.push(i)
    while (pilha.length) {
      const p = pilha.pop()!
      area += 1
      const x = p % w
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < a.length && !dono[q] && a[q]! >= 64) {
          dono[q] = n
          pilha.push(q)
        }
      }
    }
    areas.push(area)
  }
  const maior = areas.reduce((m, x) => Math.max(m, x), 0)
  const fica = areas.map((x, i) => i > 0 && x >= maior * menor)
  // A beirada macia (abaixo do corte) vive de quem esta encostado nela.
  return a.map((v, i) => {
    if (v === 0 || fica[dono[i]!]) return v
    if (dono[i]) return 0
    const x = i % w
    const perto = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w, i - 2 * w, i + 2 * w, x > 1 ? i - 2 : -1, x < w - 2 ? i + 2 : -1]
    return perto.some((q) => q >= 0 && q < a.length && fica[dono[q]!]) ? v : 0
  })
}

/** O retangulo do personagem em pixels e que bordas o cortam. null = nao ha personagem nenhum (ou e a tela inteira). */
export function medirMancha(a: Uint8Array, W: number, H: number): { x: number; y: number; w: number; h: number; toca: ImagemDoAnime['toca'] } | null {
  let x0 = W
  let y0 = H
  let x1 = -1
  let y1 = -1
  let area = 0
  let firme = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (a[y * W + x]! <= 60) continue
      area += 1
      if (a[y * W + x]! > 220) firme += 1
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  const fracaoDaTela = area / (W * H)
  if (fracaoDaTela < 0.02 || fracaoDaTela > 0.94) return null
  // Meio transparente de ponta a ponta: o modelo nao tinha certeza, e sairia um fantasma.
  if (firme < area * 0.62) return null
  const m = Math.max(2, Math.round(H * 0.006))
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, toca: { c: y0 < m, b: y1 > H - 1 - m, e: x0 < m, d: x1 > W - 1 - m } }
}

export const limita = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v))

/** Um desenho a cada dois quadros: o compasso do anime (12 por segundo). */
export const PASSO = 2
export const desenhoEm = (quadro: number): number => Math.floor(quadro / PASSO)

/** A pose do desenho `d` numa sequencia escolhida a mao; depois da ultima, fica nela. Antes da hora, null. */
export function pose(d: number, poses: readonly number[]): number | null {
  if (d < 0) return null
  return poses[Math.min(d, poses.length - 1)]!
}

const canais = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
export function misturar(a: string, b: string, t: number): string {
  const x = canais(a)
  const y = canais(b)
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`
}
export const canaisDe = (hex: string): [number, number, number] => canais(hex).map((v) => v / 255) as [number, number, number]

/** As palavras em linhas de ate `max` letras, sem cortar palavra. */
export function emLinhas(texto: string, max: number): string[] {
  const linhas: string[] = []
  for (const trecho of texto.replace(/\*/g, '').split(/\r?\n/)) {
    let linha = ''
    for (const p of trecho.split(/\s+/).filter(Boolean)) {
      if (linha && linha.length + 1 + p.length > max) {
        linhas.push(linha)
        linha = p
      } else linha = linha ? `${linha} ${p}` : p
    }
    if (linha) linhas.push(linha)
  }
  return linhas
}

/** As mesmas linhas de `emLinhas`, mas parecidas entre si: nada de uma palavra sozinha na ultima. */
export function equilibradas(texto: string, max: number): string[] {
  const alvo = emLinhas(texto, max)
  for (let m = 6; m < max; m++) {
    const l = emLinhas(texto, m)
    if (l.length === alvo.length && l.every((x) => x.length <= max)) return l
  }
  return alvo
}

/** No maximo `linhas` linhas, sem perder palavra: texto comprido alarga a linha (a letra encolhe), em vez de ser cortado. */
export function quebradas(texto: string, max: number, linhas: number): string[] {
  let m = max
  while (emLinhas(texto, m).length > linhas) m++
  return equilibradas(texto, m)
}

/** O espaco entre as linhas, com folga para o acento da letra maiuscula quando ha um. */
export const entreLinhas = (texto: string, base: number): number => (/[\u0300-\u0304\u0308]/.test(texto.normalize('NFD')) ? Math.max(base, 1.46) : base)

/**
 * Quebra o titulo em linhas para ENCHER um espaco: entre todas as quebras, a
 * que deixa a letra maior (a menor das linhas manda).
 */
export function melhorQuebra(texto: string, largura: number, altura: number, larguraDe: (linha: string) => number, entre = 1.18): string[] {
  const p = texto.replace(/\*/g, '').split(/\s+/).filter(Boolean)
  if (p.length <= 1) return p
  let melhor: string[] = [p.join(' ')]
  let maior = 0
  // Com mais palavras que isto, as ultimas ficam juntas: as quebras dobram a cada palavra.
  const n = Math.min(p.length, 10)
  for (let mascara = 0; mascara < 1 << (n - 1); mascara++) {
    const linhas: string[] = []
    let atual = p[0]!
    for (let i = 1; i < p.length; i++) {
      if (i < n && mascara & (1 << (i - 1))) {
        linhas.push(atual)
        atual = p[i]!
      } else atual += ` ${p[i]}`
    }
    linhas.push(atual)
    const alturas = linhas.map((l) => (largura / larguraDe(l)) * 100)
    const pilha = alturas.reduce((a, b) => a + b * entre, 0)
    const menor = Math.min(...alturas) * Math.min(1, altura / pilha)
    if (menor > maior) {
      maior = menor
      melhor = linhas
    }
  }
  return melhor
}

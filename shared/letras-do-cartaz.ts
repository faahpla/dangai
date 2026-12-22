/**
 * (2.25) AS OUTRAS DUAS LETRAS DO DANGAI, para as cenas de cartaz (shared/anime.ts):
 *
 * - a ALTA, estreita e reta, que ESTICA: a haste cresce e a espessura do traco
 *   continua a mesma. Nao e uma letra achatada na vertical: cada peca sabe onde
 *   mora na altura;
 * - a de SPRAY, feita de riscos: cada letra e o caminho da mao, e por isso da
 *   para pinta-la na ordem em que se escreve.
 */
import { ehCartaz } from './anime'

type Ponto = readonly [number, number]
export type Forma = Ponto[]

/** A espessura da haste e da barra, em unidades da letra (largura comum: 48). */
const T = 17
const B = 15
/** O canto cortado, a mesma familia da letra principal. */
const C = 7

export interface GlifoAlto {
  largura: number
  formas: Forma[]
}

const ret = (x0: number, y0: number, x1: number, y1: number): Forma => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]

/** Todas para o mesmo lado: pecas que se cruzam somam, em vez de abrir buraco. */
function horario(f: Forma): Forma {
  let a = 0
  for (let i = 0; i < f.length; i++) {
    const [x, y] = f[i]!
    const [u, v] = f[(i + 1) % f.length]!
    a += x * v - u * y
  }
  return a < 0 ? [...f].reverse() : f
}

function desenhar(c: string, h: number): GlifoAlto | null {
  const w0 = { E: 42, F: 41, J: 44, L: 40, T: 46, M: 74, W: 76, N: 55, K: 50 }[c] ?? 48
  const m = h / 2
  const feito = (w: number, ...formas: Forma[]): GlifoAlto => ({ largura: w, formas: formas.map(horario) })
  const w = w0
  const E = (a: number, z: number): Forma => ret(0, a, T, z)
  const D = (a: number, z: number): Forma => ret(w - T, a, w, z)
  const M = (a: number, z: number): Forma => ret((w - T) / 2, a, (w + T) / 2, z)
  const H = (y: number, a = 0, z = w): Forma => ret(a, y, z, y + B)
  // Os quatro cantos, cada um com a metade da barra dele. `y` = a borda de fora.
  const se = (y = 0): Forma => [[0, y + C], [C, y], [w / 2, y], [w / 2, y + B], [T, y + B], [T, y + B + 1], [0, y + B + 1]]
  const sd = (y = 0): Forma => [[w, y + C], [w - C, y], [w / 2, y], [w / 2, y + B], [w - T, y + B], [w - T, y + B + 1], [w, y + B + 1]]
  const ie = (y = h): Forma => [[0, y - C], [C, y], [w / 2, y], [w / 2, y - B], [T, y - B], [T, y - B - 1], [0, y - B - 1]]
  const id = (y = h): Forma => [[w, y - C], [w - C, y], [w / 2, y], [w / 2, y - B], [w - T, y - B], [w - T, y - B - 1], [w, y - B - 1]]
  const q = B / 2
  switch (c) {
    case ' ': return { largura: 20, formas: [] }
    // Ombros bem cortados: no cartaz o personagem tapa o meio da letra, e o A tem de se ler so pelo alto.
    case 'A': return feito(w, [[0, 30], [15, 0], [w - 15, 0], [w, 30], [w, 32], [w - T, 32], [w - T - 5, B], [T + 5, B], [T, 32], [0, 32]], E(31, h), D(31, h), H(h * 0.56, T - 1, w - T + 1))
    case 'B': return feito(w, E(0, h), H(0, 0, w / 2), sd(), D(B, m - q), H(m - q, 0, w - 5), D(m + q, h - B), id(), H(h - B, 0, w / 2))
    case 'C': return feito(w, se(), sd(), ie(), id(), E(B, h - B), D(B, h * 0.31), D(h * 0.69, h - B))
    case 'D': return feito(w, E(0, h), H(0, 0, w / 2), sd(), D(B, h - B), id(), H(h - B, 0, w / 2))
    case 'E': return feito(w, E(0, h), H(0), H(m - q, 0, w - 6), H(h - B))
    case 'F': return feito(w, E(0, h), H(0), H(m - q, 0, w - 6))
    case 'G': return feito(w, se(), sd(), ie(), id(), E(B, h - B), D(B, h * 0.29), D(m, h - B), H(m, w * 0.46))
    case 'H': return feito(w, E(0, h), D(0, h), H(m - q))
    case 'I': return feito(T, ret(0, 0, T, h))
    case 'J': return feito(w, D(0, h - B), id(), ie(), E(h * 0.74, h - B))
    case 'K': return feito(w, E(0, h), D(0, m - 13), D(m + 13, h), [[T - 1, m - 9], [w - T, m - 24], [w, m - 13], [w - 9, m], [w, m + 13], [w - T, m + 24], [T - 1, m + 9]])
    case 'L': return feito(w, E(0, h), H(h - B))
    case 'M': {
      const v = Math.max(46, Math.min(h * 0.46, 110))
      return feito(w, E(0, h), D(0, h), [[1, 0], [T + 2, 0], [w / 2, v - 30], [w - T - 2, 0], [w - 1, 0], [w / 2 + 7, v], [w / 2 - 7, v]])
    }
    case 'N': return feito(w, E(0, h), D(0, h), [[0, 0], [T + 3, 0], [w, h], [w - T - 3, h]])
    case 'O':
    case '0': return feito(w, se(), sd(), ie(), id(), E(B, h - B), D(B, h - B))
    case 'P': {
      const p = h * 0.57
      return feito(w, E(0, h), H(0, 0, w / 2), sd(), D(B, p - B), id(p), H(p - B, 0, w / 2))
    }
    case 'Q': return feito(w, se(), sd(), ie(), id(), E(B, h - B), D(B, h - B), [[w * 0.46, h - B - 10], [w * 0.72, h - B - 10], [w + 7, h + 10], [w - 11, h + 10]])
    case 'R': {
      const p = h * 0.54
      return feito(w, E(0, h), H(0, 0, w / 2), sd(), D(B, p - B), H(p - B, 0, w - 5), D(p, h))
    }
    case 'S': return feito(w, se(), sd(), D(B, h * 0.28), E(B, m - q), ie(m + q), sd(m - q), D(m + q, h - B), id(), ie(), E(h * 0.72, h - B))
    case 'T': return feito(w, H(0), M(0, h))
    case 'U': return feito(w, E(0, h - B), D(0, h - B), ie(), id())
    case 'V': {
      const p = h - Math.min(64, h * 0.4)
      return feito(w, E(0, p), D(0, p), [[0, p], [T, p], [w / 2, p + (h - p) * 0.6], [w - T, p], [w, p], [w / 2 + 9, h], [w / 2 - 9, h]])
    }
    case 'W': return feito(w, E(0, h - B), D(0, h - B), ie(), id(), M(h * 0.28, h))
    case 'X': {
      const v = Math.min(36, h * 0.24)
      return feito(w, E(0, m - v), D(0, m - v), E(m + v, h), D(m + v, h), [[0, m - v], [T + 1, m - v], [w, m + v], [w - T - 1, m + v]], [[w, m - v], [w - T - 1, m - v], [0, m + v], [T + 1, m + v]])
    }
    case 'Y': return feito(w, E(0, m - B), D(0, m - B), ie(m), id(m), M(m - B, h))
    case 'Z': return feito(w, H(0), H(h - B), [[w - T - 4, B - 1], [w, B - 1], [T + 4, h - B + 1], [0, h - B + 1]])
    case '1': return { largura: 32, formas: [ret(32 - T, 0, 32, h), [[0, 20], [32 - T, 0], [32 - T, 21], [0, 38]] as Forma].map(horario) }
    case '2': return feito(w, se(), sd(), E(B, h * 0.28), D(B, m - q), id(m + q), se(m - q), E(m + q, h), H(h - B))
    case '3': return feito(w, se(), sd(), E(B, h * 0.26), D(B, m - q), H(m - q, w * 0.28, w - 5), D(m + q, h - B), id(), ie(), E(h * 0.74, h - B))
    case '4': return feito(w, E(0, m + B), H(m), D(0, h))
    case '5': return feito(w, H(0), E(0, m + q), H(m - q, 0, w / 2), sd(m - q), D(m + q, h - B), id(), ie(), E(h * 0.74, h - B))
    case '6': return feito(w, se(), sd(), D(B, h * 0.27), E(B, h - B), H(m - q, 0, w / 2), sd(m - q), D(m + q, h - B), ie(), id())
    case '7': return feito(w, H(0), [[w - T, B - 1], [w, B - 1], [w * 0.62, h], [w * 0.62 - T, h]])
    case '8': return feito(w, se(), sd(), ie(), id(), E(B, m - q), E(m + q, h - B), D(B, m - q), D(m + q, h - B), H(m - q, 5, w - 5))
    case '9': return feito(w, se(), sd(), ie(), id(), E(B, m - q), ie(m + q), H(m - q, w / 2, w), D(B, h - B), E(h * 0.73, h - B))
    case '!': return { largura: T, formas: [ret(0, 0, T, h - B * 1.9), ret(0, h - B, T, h)] }
    case '?': return feito(w, se(), sd(), E(B, h * 0.27), D(B, m - q), id(m + q), M(m - q, h - B * 1.9), M(h - B, h))
    case '.': return { largura: T, formas: [ret(0, h - B, T, h)] }
    case ',': return { largura: T, formas: [horario([[0, h - B], [T, h - B], [T, h], [T * 0.4, h + 13], [0, h + 13], [4, h]])] }
    case ':': return { largura: T, formas: [ret(0, h - B, T, h), ret(0, m - q, T, m + q)] }
    case '+': return { largura: 40, formas: [ret(0, m - q, 40, m + q), ret(20 - q, m - 20, 20 + q, m + 20)] }
    case '=': return { largura: 44, formas: [ret(0, m - 18, 44, m - 18 + B), ret(0, m + 18 - B, 44, m + 18)] }
    case '×': return { largura: 46, formas: [horario([[0, m - 23], [12, m - 23], [46, m + 23], [34, m + 23]]), horario([[34, m - 23], [46, m - 23], [12, m + 23], [0, m + 23]])] }
    case '÷': return { largura: 44, formas: [ret(0, m - q, 44, m + q), ret(22 - q, m - 28, 22 + q, m - 28 + B), ret(22 - q, m + 28 - B, 22 + q, m + 28)] }
    case '¥': return feito(w, E(0, m - B), D(0, m - B), ie(m), id(m), M(m - B, h), H(m + 8, 3, w - 3), H(m + 14 + B, 3, w - 3))
    case '/': return { largura: 34, formas: [horario([[34 - T, 0], [34, 0], [T, h], [0, h]])] }
    case '%': return { largura: 62, formas: [ret(0, 0, 26, 26), ret(36, h - 26, 62, h), horario([[44, 0], [60, 0], [18, h], [2, h]])] }
    case '$': return feito(w, se(8), sd(8), E(B + 8, m - q), H(m - q, 5, w - 5), D(m + q, h - B - 8), ie(h - 8), id(h - 8), M(-6, 10), M(h - 10, h + 6))
    case '-': return { largura: 26, formas: [ret(0, m - q, 26, m + q)] }
    case "'": return { largura: 12, formas: [ret(0, 0, 12, 24)] }
    case '&': return feito(w, se(), sd(), E(B, m - q), H(m - q, 0, w), E(m + q, h - B), ie(), id(), D(m - q, h - B))
    default: return null
  }
}

function acento(c: string, w: number, h: number): Forma[] {
  const x = w / 2
  switch (c) {
    case '́': return [[[x - 12, -8], [x + 1, -27], [x + 20, -27], [x + 4, -8]]]
    case '̀': return [[[x + 12, -8], [x - 1, -27], [x - 20, -27], [x - 4, -8]]]
    case '̂': return [[[x - 24, -8], [x - 7, -27], [x + 7, -27], [x + 24, -8], [x + 8, -8], [x, -17], [x - 8, -8]]]
    case '̃': return [[[x - 24, -8], [x - 21, -22], [x - 9, -27], [x + 5, -19], [x + 12, -27], [x + 24, -26], [x + 20, -12], [x + 8, -8], [x - 6, -15], [x - 13, -8]]]
    case '̈': return [ret(x - 20, -24, x - 6, -10), ret(x + 6, -24, x + 20, -10)]
    case '̧': return [[[x - 5, h - 1], [x + 8, h - 1], [x + 8, h + 8], [x + 10, h + 13], [x - 3, h + 24], [x - 15, h + 24], [x - 3, h + 12]]]
    default: return []
  }
}

const soAlta = (texto: string): string[] =>
  texto.replace(/[’‘]/g, "'").replace(/[—–−]/g, '-').replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR').split('')

export interface LetraAlta {
  x: number
  largura: number
  formas: Forma[]
}

/** Uma linha na letra alta, com `h` de altura. A largura nao muda com a altura: e o que deixa ela esticar. */
export function emLetraAlta(texto: string, h: number, espaco = 9): { letras: LetraAlta[]; largura: number } {
  const letras: LetraAlta[] = []
  let x = 0
  for (const c of soAlta(texto)) {
    const [base, ...marcas] = [...c.normalize('NFD')]
    const g = desenhar(base!, h)
    if (!g) continue
    letras.push({ x, largura: g.largura, formas: [...g.formas, ...marcas.flatMap((k) => acento(k, g.largura, h).map(horario))] })
    x += g.largura + espaco
  }
  return { letras, largura: Math.max(1, x - espaco) }
}

export const larguraAlta = (texto: string, espaco = 9): number => emLetraAlta(texto, 100, espaco).largura
export const temAcentoEmCima = (texto: string): boolean => /[̀-̄̈]/.test(texto.normalize('NFD'))

// ----------------------------------------------------------------- o spray

/** Largura e riscos de cada letra, na ordem da mao, em caixa de 100. */
const RISCOS: Record<string, [number, string]> = {
  A: [76, 'M6 100 C16 70 28 30 39 2 C50 32 62 70 72 100|M14 66 C32 60 52 60 68 63'],
  B: [68, 'M11 0 C9 34 9 68 8 100|M11 2 C62 -8 66 42 12 47 C80 40 78 106 8 98'],
  C: [70, 'M66 17 C50 -9 8 4 8 52 C8 102 50 108 69 80'],
  D: [74, 'M11 0 C9 34 9 68 8 100|M11 2 C86 -6 88 102 8 98'],
  E: [66, 'M63 3 C44 5 26 4 12 7 C9 38 9 68 9 97 C28 95 46 95 65 93|M11 50 C26 47 40 47 55 46'],
  F: [64, 'M63 2 C44 4 26 4 12 7 C9 38 9 70 7 102|M11 51 C26 48 40 48 54 47'],
  G: [76, 'M68 17 C50 -9 8 4 8 54 C8 106 68 106 69 60 C60 61 50 61 40 62'],
  H: [72, 'M11 0 C9 34 9 68 8 102|M64 -2 C62 32 62 66 61 100|M9 54 C26 49 44 49 62 48'],
  I: [22, 'M12 0 C10 34 10 68 9 100'],
  J: [58, 'M50 0 C49 26 49 48 48 70 C46 108 8 106 6 74'],
  K: [68, 'M11 0 C9 34 9 68 8 102|M62 0 C46 26 30 42 12 56 C32 68 50 84 66 102'],
  L: [60, 'M12 0 C9 34 9 66 9 96 C26 94 42 94 59 92'],
  M: [88, 'M6 102 C8 68 10 34 15 2 C24 28 34 50 43 68 C52 48 62 26 72 2 C76 34 80 68 82 102'],
  N: [74, 'M8 102 C9 68 10 34 13 2 C28 36 44 70 61 100 C62 66 64 32 66 -2'],
  O: [80, 'M42 2 C-2 0 -4 98 38 98 C84 100 84 0 38 3'],
  P: [66, 'M11 0 C9 34 9 68 8 102|M11 2 C78 -8 76 62 10 57'],
  Q: [84, 'M42 2 C-2 0 -4 98 38 98 C84 100 84 0 38 3|M50 72 C60 84 70 94 80 106'],
  R: [70, 'M11 0 C9 34 9 68 8 102|M11 2 C74 -8 72 54 12 52 C30 66 48 84 66 102'],
  S: [70, 'M62 15 C44 -9 8 2 11 27 C16 53 66 44 63 74 C60 107 14 106 6 80'],
  T: [72, 'M4 7 C26 3 48 3 69 3|M37 4 C35 36 35 68 34 102'],
  U: [74, 'M11 0 C9 24 9 46 10 64 C12 110 62 110 64 64 C65 42 66 22 66 -2'],
  V: [72, 'M4 0 C14 34 24 68 35 100 C46 66 56 32 68 0'],
  W: [96, 'M4 0 C10 34 16 68 24 100 C32 74 40 50 48 28 C56 52 62 76 71 100 C78 66 84 32 91 0'],
  X: [70, 'M6 0 C24 34 44 68 65 102|M64 -2 C44 32 24 66 4 102'],
  Y: [70, 'M4 0 C14 18 24 34 35 50 C46 34 56 16 66 -2|M35 50 C33 68 33 84 32 102'],
  Z: [72, 'M6 5 C26 3 44 3 64 2 C44 34 24 66 6 97 C26 95 46 95 68 94'],
  '0': [72, 'M38 2 C0 0 0 98 36 98 C74 98 74 0 34 3'],
  '1': [38, 'M6 24 C14 17 21 9 28 0 C27 34 26 68 25 102'],
  '2': [70, 'M8 24 C10 -8 64 -6 60 28 C57 54 14 76 6 97 C26 94 46 94 67 93'],
  '3': [68, 'M8 11 C50 -12 72 42 26 47 C82 44 70 114 5 90'],
  '4': [74, 'M48 -2 C36 24 22 46 6 66 C28 63 48 63 70 62|M53 34 C51 58 50 80 49 102'],
  '5': [70, 'M60 3 C44 5 30 4 17 6 C15 20 13 32 12 45 C68 30 78 106 7 94'],
  '6': [70, 'M54 2 C16 18 2 58 10 78 C18 110 68 100 63 69 C58 42 18 48 10 72'],
  '7': [66, 'M5 6 C26 3 44 3 62 2 C48 34 36 68 27 102'],
  '8': [74, 'M37 48 C-4 36 6 0 37 1 C70 2 72 36 37 48 C-6 60 0 99 37 99 C76 99 74 58 34 47'],
  '9': [70, 'M61 30 C58 -8 6 -6 9 30 C12 60 58 56 61 26 C60 52 56 78 50 102'],
  '!': [26, 'M15 0 C14 24 13 46 12 66|M11 95 L11.5 96'],
  '?': [66, 'M8 22 C10 -8 62 -6 57 26 C54 48 31 44 30 68|M29 95 L29.5 96'],
  '.': [22, 'M10 95 L10.5 96'],
  ',': [22, 'M12 92 C12 100 10 106 6 112'],
  '-': [48, 'M6 53 C18 50 30 50 42 49'],
  "'": [20, 'M10 -2 C10 6 9 12 8 20'],
  ':': [22, 'M11 36 L11.5 37|M10 92 L10.5 93'],
  '&': [76, 'M68 98 C44 70 12 36 22 12 C32 -8 58 6 46 28 C36 44 6 56 10 80 C16 108 56 96 66 60'],
}
const MARCAS: Record<string, (w: number) => string> = {
  '́': (w) => `M${w / 2 - 4} -14 L${w / 2 + 12} -30`,
  '̀': (w) => `M${w / 2 - 12} -30 L${w / 2 + 4} -14`,
  '̂': (w) => `M${w / 2 - 17} -13 L${w / 2} -30 L${w / 2 + 17} -13`,
  '̃': (w) => `M${w / 2 - 20} -15 C${w / 2 - 8} -34 ${w / 2 + 4} -8 ${w / 2 + 20} -25`,
  '̈': (w) => `M${w / 2 - 12} -22 L${w / 2 - 11} -21`,
  '̧': (w) => `M${w / 2 + 2} 102 C${w / 2 + 14} 112 ${w / 2 + 4} 124 ${w / 2 - 10} 120`,
}

export interface LetraDeSpray {
  x: number
  largura: number
  riscos: string[]
}
/** Uma linha em riscos. Cada risco e um caminho aberto, para ser pintado com o traco crescendo. */
export function emSpray(texto: string, espaco = 12): { letras: LetraDeSpray[]; largura: number } {
  const letras: LetraDeSpray[] = []
  let x = 0
  for (const c of soAlta(texto)) {
    if (c === ' ') {
      x += 34
      continue
    }
    const [base, ...marcas] = [...c.normalize('NFD')]
    const r = RISCOS[base!]
    if (!r) continue
    letras.push({ x, largura: r[0], riscos: [...r[1].split('|'), ...marcas.flatMap((m) => (MARCAS[m] ? [MARCAS[m]!(r[0])] : []))] })
    x += r[0] + espaco
  }
  return { letras, largura: Math.max(1, x - espaco) }
}

// ----------------------------------------------------------------- o kanji

/**
 * PALAVRAS DE ANIME EM KANJI, pelo que ele esta falando: "o rei dos piratas" na
 * fala vira 海賊王 no cartaz. So palavra conferida entra aqui: kanji errado num
 * video grande e vergonha que fica.
 */
export const KANJI: readonly { kanji: string; nome: string; acha: RegExp }[] = [
  { kanji: '海賊王', nome: 'rei dos piratas', acha: /rei dos piratas/ },
  { kanji: '海賊', nome: 'pirata', acha: /\bpirat/ },
  { kanji: '悪魔', nome: 'demônio', acha: /\bdemoni|\bdiab/ },
  { kanji: '魔法', nome: 'magia', acha: /\bmagi(a|co|ca)\b|\bfeitic/ },
  { kanji: '最強', nome: 'o mais forte', acha: /mais fort|mais poderos|invencive/ },
  { kanji: '復讐', nome: 'vingança', acha: /\bvinga/ },
  { kanji: '裏切り', nome: 'traição', acha: /\btrai(cao|dor|u)|\btraic/ },
  { kanji: '絶望', nome: 'desespero', acha: /\bdesesper/ },
  { kanji: '希望', nome: 'esperança', acha: /\besperanca/ },
  { kanji: '伝説', nome: 'lenda', acha: /\blend(a|ari)/ },
  { kanji: '英雄', nome: 'herói', acha: /\bhero(i|is|ina)\b/ },
  { kanji: '呪い', nome: 'maldição', acha: /\bmaldic|\bamaldic/ },
  { kanji: '戦争', nome: 'guerra', acha: /\bguerra/ },
  { kanji: '怪物', nome: 'monstro', acha: /\bmonstr/ },
  { kanji: '巨人', nome: 'titã, gigante', acha: /\btita|\bgigante/ },
  { kanji: '忍者', nome: 'ninja', acha: /\bninja|\bshinobi/ },
  { kanji: '侍', nome: 'samurai', acha: /\bsamurai/ },
  { kanji: '龍', nome: 'dragão', acha: /\bdragao|\bdragoes/ },
  { kanji: '鬼', nome: 'oni', acha: /\bonis?\b/ },
  { kanji: '剣', nome: 'espada', acha: /\bespad/ },
  { kanji: '王', nome: 'rei', acha: /\brei\b|\breis\b/ },
  { kanji: '神', nome: 'deus', acha: /\bdeus(es)?\b/ },
  { kanji: '死', nome: 'morte', acha: /\bmort|\bmorr|\bmata(r|ram|va)?\b/ },
  { kanji: '血', nome: 'sangue', acha: /\bsangu/ },
  { kanji: '夢', nome: 'sonho', acha: /\bsonh/ },
  { kanji: '愛', nome: 'amor', acha: /\bamor\b|\bapaixon/ },
  { kanji: '友情', nome: 'amizade', acha: /\bamizade|\bamig/ },
  { kanji: '家族', nome: 'família', acha: /\bfamilia/ },
  { kanji: '運命', nome: 'destino', acha: /\bdestin/ },
  { kanji: '秘密', nome: 'segredo', acha: /\bsegred/ },
  { kanji: '真実', nome: 'verdade', acha: /\bverdade/ },
  { kanji: '勇気', nome: 'coragem', acha: /\bcoragem|\bcoraj/ },
  { kanji: '勝利', nome: 'vitória', acha: /\bvitori/ },
  { kanji: '仲間', nome: 'companheiros', acha: /\bcompanheir/ },
  { kanji: '騎士', nome: 'cavaleiro', acha: /\bcavaleir/ },
  { kanji: '自由', nome: 'liberdade', acha: /\bliberdade|\blivre/ },
  { kanji: '恐怖', nome: 'medo, terror', acha: /\bmedo|\bterror/ },
  { kanji: '怒り', nome: 'raiva', acha: /\braiva|\bfuria|\bodio/ },
  { kanji: '涙', nome: 'lágrima', acha: /\blagrima|\bchor(o|a|ar|ou|ando)\b/ },
  { kanji: '魂', nome: 'alma', acha: /\balmas?\b/ },
  { kanji: '闇', nome: 'escuridão', acha: /\bescurid|\btrevas/ },
  { kanji: '光', nome: 'luz', acha: /\bluz(es)?\b/ },
  { kanji: '罪', nome: 'pecado', acha: /\bpecad/ },
  { kanji: '嘘', nome: 'mentira', acha: /\bmentir/ },
  { kanji: '過去', nome: 'passado', acha: /\bpassado\b/ },
  { kanji: '未来', nome: 'futuro', acha: /\bfuturo\b/ },
  { kanji: '始まり', nome: 'começo', acha: /\bcomeco\b|\binicio\b/ },
  { kanji: '終わり', nome: 'fim', acha: /\bfim\b|\bfinal\b/ },
  { kanji: '力', nome: 'poder', acha: /\bpoder\b|\bforca\b/ },
  { kanji: '天才', nome: 'gênio', acha: /\bgenio/ },
  { kanji: '孤独', nome: 'solidão', acha: /\bsolidao|\bsozinh/ },
]

/** A palavra do que ele esta dizendo, ou '' quando nenhuma combina. */
export function kanjiDaFala(fala: string): string {
  const limpa = fala.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  return KANJI.find((k) => k.acha.test(limpa))?.kanji ?? ''
}

/**
 * O kanji que um cartaz mostra: o que ele escolheu ('-' = nenhum) ou, vazio, o
 * da palavra que esta no titulo ("Coragem" -> 勇気). Nome de gente nao tem: fica
 * so o katakana.
 */
export const kanjiDoCartaz = (m: { modelo: string; titulo: string; kanji: string }): string =>
  !ehCartaz(m.modelo) || m.kanji === '-' ? '' : m.kanji.trim() || kanjiDaFala(m.titulo)

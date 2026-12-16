import { sorteio } from './estilo-do-motion'

/**
 * (2.25) A LETRA DO DANGAI: "algo mais pro anime mesmo, que tenha identidade propria".
 *
 * Um alfabeto desenhado aqui, ponto por ponto, e nao uma fonte baixada: caixa
 * alta pesada, so com retas, as pontas cortadas como por uma lamina. O katakana
 * usa o mesmo corte, entao o nome em portugues e o nome em japones parecem
 * escritos pela mesma mao.
 *
 * Cada letra e um poligono numa caixa de 100 de altura (0 = topo, 100 = base).
 * Por ser desenho, da para fatiar, tremer e encher de imagem.
 */
type Ponto = readonly [number, number]
export interface Glifo {
  /** Os contornos: os de fora giram para um lado e os furos para o outro (a regra de sempre do SVG). */
  formas: Ponto[][]
  largura: number
}

const formas = (d: string): Ponto[][] =>
  d.split('|').map((f) =>
    f
      .trim()
      .split(/\s+/)
      .map((p) => p.split(',').map(Number) as unknown as Ponto),
  )

/** A area com sinal: diz para que lado o contorno gira. */
const area = (f: readonly Ponto[]): number => f.reduce((s, [x, y], i) => s + x * f[(i + 1) % f.length]![1] - f[(i + 1) % f.length]![0] * y, 0)
const virado = (f: Ponto[], horario: boolean): Ponto[] => (area(f) > 0 === horario ? f : [...f].reverse())
const dentroDe = ([x, y]: Ponto, f: readonly Ponto[]): boolean =>
  f.reduce((d, [x1, y1], i) => {
    const [x2, y2] = f[(i + 1) % f.length]!
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !d : d
  }, false)
/** Furo gira ao contrario do resto: assim pecas que se cruzam se soldam, e o furo continua furo. */
const soldadas = (t: Ponto[][]): Ponto[][] => t.map((f, i) => virado(f, !t.some((o, j) => j !== i && Math.abs(area(o)) > Math.abs(area(f)) && f.every((p) => dentroDe(p, o)))))

const ROMANAS: Record<string, [number, string]> = {
  A: [76, '-2,100 21,0 53,0 78,100 50,100 46,80 28,80 23,100|32,59 43,59 38,28'],
  B: [66, '0,0 48,0 62,13 62,36 53,48 66,60 66,86 52,100 0,100|25,20 38,20 38,39 25,39|25,58 41,58 41,80 25,80'],
  C: [61, '14,0 65,0 58,24 26,24 26,76 63,76 56,100 14,100 0,86 0,14'],
  D: [66, '0,0 46,0 66,20 66,80 46,100 0,100|25,23 35,23 41,31 41,69 35,77 25,77'],
  E: [59, '0,0 63,0 56,22 25,22 25,39 53,39 48,59 25,59 25,78 62,78 55,100 0,100'],
  F: [56, '0,0 63,0 56,23 25,23 25,43 53,43 47,64 25,64 25,92 17,100 0,100'],
  G: [66, '14,0 65,0 58,24 26,24 26,76 41,76 41,62 32,62 37,42 66,42 66,86 52,100 14,100 0,86 0,14'],
  H: [67, '0,0 25,0 25,38 42,38 42,0 67,0 67,100 42,100 42,61 25,61 25,100 0,100'],
  I: [25, '0,0 25,0 25,100 0,100'],
  J: [58, '33,0 58,0 58,84 43,100 6,100 -1,77 33,77'],
  K: [71, '0,0 25,0 25,36 44,0 75,0 47,47 78,100 47,100 29,66 25,73 25,100 0,100'],
  L: [54, '0,0 25,0 25,77 61,77 54,100 0,100'],
  M: [90, '0,0 28,0 45,44 62,0 90,0 90,100 66,100 66,46 52,82 38,82 24,46 24,100 0,100'],
  N: [69, '0,0 26,0 45,50 45,0 69,0 69,100 44,100 24,50 24,100 0,100'],
  O: [68, '14,0 54,0 68,14 68,86 54,100 14,100 0,86 0,14|26,24 42,24 42,76 26,76'],
  P: [62, '0,0 50,0 64,14 64,54 50,68 25,68 25,100 0,100|25,22 39,22 39,47 25,47'],
  Q: [70, '14,0 54,0 68,14 68,82 84,112 56,112 49,100 14,100 0,86 0,14|26,24 42,24 42,76 26,76'],
  R: [67, '0,0 50,0 64,14 64,48 54,60 74,100 45,100 30,66 25,66 25,100 0,100|25,22 39,22 39,45 25,45'],
  S: [62, '14,0 63,0 56,23 26,23 26,38 50,38 64,52 64,86 50,100 -3,100 4,77 39,77 39,62 14,62 0,48 0,14'],
  T: [60, '-3,0 66,0 59,24 43,24 43,100 18,100 18,24 -3,24'],
  U: [67, '0,0 25,0 25,76 42,76 42,0 67,0 67,86 53,100 14,100 0,86'],
  V: [74, '-3,0 25,0 38,60 50,0 78,0 52,100 24,100'],
  W: [104, '-3,0 24,0 33,58 42,16 62,16 71,58 80,0 107,0 88,100 60,100 52,56 44,100 16,100'],
  X: [74, '-3,0 28,0 38,28 48,0 78,0 54,49 80,100 50,100 38,71 26,100 -5,100 22,49'],
  Y: [72, '-3,0 26,0 37,36 48,0 76,0 50,60 50,100 25,100 25,60'],
  Z: [64, '-4,0 66,0 66,20 32,77 68,77 61,100 -2,100 -2,80 33,23 -4,23'],
  '0': [64, '14,0 50,0 64,14 64,86 50,100 14,100 0,86 0,14|25,24 39,24 39,76 25,76'],
  '1': [42, '-4,24 18,0 42,0 42,100 16,100 16,31 -4,31'],
  '2': [62, '3,0 48,0 62,14 62,44 30,77 66,77 59,100 0,100 0,74 37,38 37,23 -4,23'],
  '3': [62, '3,0 48,0 62,14 62,38 53,49 62,60 62,86 48,100 -4,100 3,77 37,77 37,60 13,60 18,39 37,39 37,23 -4,23'],
  '4': [67, '18,0 45,0 28,56 38,56 38,32 62,32 62,56 72,56 66,78 62,78 62,100 38,100 38,78 -1,78 -1,60'],
  '5': [62, '2,0 63,0 56,23 26,23 26,38 48,38 62,52 62,86 48,100 -4,100 3,77 37,77 37,60 2,60'],
  '6': [62, '14,0 59,0 52,23 25,23 25,38 48,38 62,52 62,86 48,100 14,100 0,86 0,14|25,58 37,58 37,79 25,79'],
  '7': [60, '-3,0 64,0 64,20 37,100 8,100 35,24 -5,24'],
  '8': [62, '14,0 48,0 62,14 62,38 54,49 62,60 62,86 48,100 14,100 0,86 0,60 8,49 0,38 0,14|25,21 37,21 37,39 25,39|25,59 37,59 37,79 25,79'],
  '9': [62, '48,100 3,100 10,77 37,77 37,62 14,62 0,48 0,14 14,0 48,0 62,14 62,86|37,42 25,42 25,21 37,21'],
  '!': [29, '1,0 30,0 23,64 9,64|4,75 27,75 24,100 1,100'],
  '?': [58, '2,0 45,0 59,14 59,42 40,60 40,66 16,66 16,50 34,36 34,23 -4,23|15,76 40,76 37,100 12,100'],
  '.': [24, '2,75 26,75 23,100 -1,100'],
  ',': [24, '2,75 26,75 18,116 2,116'],
  ':': [24, '4,24 28,24 25,48 1,48|2,75 26,75 23,100 -1,100'],
  ';': [24, '4,24 28,24 25,48 1,48|2,75 26,75 18,116 2,116'],
  '-': [40, '4,40 44,40 38,62 -2,62'],
  '+': [58, '18,28 40,28 40,42 60,42 55,62 40,62 40,78 18,78 18,62 0,62 4,42 18,42'],
  '/': [50, '34,-4 56,-4 18,106 -4,106'],
  "'": [18, '2,0 22,0 14,34 2,34'],
  '"': [40, '2,0 20,0 14,34 2,34|24,0 42,0 36,34 24,34'],
  '%': [86, '0,0 34,0 34,46 0,46|13,13 21,13 21,33 13,33|60,-2 78,-2 26,102 8,102|52,54 86,54 86,100 52,100|65,67 73,67 73,87 65,87'],
  '&': [74, '14,0 48,0 58,12 58,36 46,48 56,60 60,48 78,48 70,76 82,100 54,100 50,92 42,100 12,100 0,88 0,60 10,49 4,38 4,12|26,20 36,20 36,34 26,34|24,62 24,80 40,80 30,62'],
  '(': [32, '16,-6 38,-6 26,20 26,80 38,106 16,106 0,84 0,16'],
  ')': [32, '16,-6 -6,-6 6,20 6,80 -6,106 16,106 32,84 32,16'],
  '#': [74, '20,4 40,4 37,26 50,26 53,4 73,4 70,26 80,26 77,46 67,46 65,58 76,58 73,78 62,78 59,98 39,98 42,78 29,78 26,98 6,98 9,78 -2,78 1,58 12,58 14,46 3,46 6,26 17,26|34,46 32,58 45,58 47,46'],
}

/** Os acentos, com o meio em x = 0: sentam em cima da letra que ja esta la. */
const ACENTOS: Record<string, string> = {
  '\u0301': '-2,-10 10,-38 36,-38 14,-10',
  '\u0300': '2,-10 -10,-38 -36,-38 -14,-10',
  '\u0302': '-34,-10 -12,-38 12,-38 34,-10 12,-10 0,-22 -12,-10',
  '\u0303': '-35,-12 -30,-34 -8,-34 8,-24 14,-24 18,-36 37,-36 30,-11 8,-11 -8,-21 -14,-21 -18,-12',
  '\u0308': '-30,-34 -8,-34 -11,-12 -33,-12|10,-34 32,-34 29,-12 7,-12',
  '\u0304': '-28,-32 32,-32 26,-12 -34,-12',
  '\u0327': '-6,98 14,98 12,108 18,114 14,128 -12,128 -9,117 0,117 -4,110',
}

/**
 * O KATAKANA em pincelada reta: cada traco e uma linha quebrada com a grossura
 * no comeco e no fim. A grossura que cai e a varrida do pincel.
 */
const KANA: Record<string, string> = {
  ア: '8,17 88,17 60,48:17,9|48,34 45,62 18,95:17,5',
  イ: '84,8 8,58:20,7|54,36 54,98:19,19',
  ウ: '50,0 50,22:18,18|15,26 15,54:17,15|9,26 86,26 76,66 34,97:17,5',
  エ: '14,19 86,19:17,17|50,19 50,81:19,19|4,82 96,82:18,18',
  オ: '6,31 94,31:17,17|62,4 62,94 42,86:19,10|58,36 8,82:17,5',
  カ: '8,32 86,32 79,91 56,84:17,10|44,4 40,50 8,96:18,5',
  キ: '10,31 86,23:16,16|4,61 94,52:17,17|39,3 59,98:19,17',
  ク: '40,4 6,50:17,6|34,22 87,22 72,64 24,97:17,5',
  ケ: '32,4 6,50:17,6|24,30 96,30:17,17|64,30 57,66 26,97:18,5',
  コ: '10,20 85,20 85,92:18,18|8,82 85,82:18,18',
  サ: '4,32 96,32:17,17|28,6 28,64:18,15|71,6 68,60 34,97:18,5',
  シ: '16,10 40,25:18,14|6,40 30,55:18,14|10,92 56,74 92,22:20,5',
  ス: '12,17 82,17 58,57 6,95:17,5|54,56 94,95:17,20',
  セ: '4,44 92,30 70,62:17,8|34,6 34,84 92,84:19,17',
  ソ: '12,12 28,46:20,13|87,8 74,58 26,97:19,5',
  タ: '40,4 6,50:17,6|34,22 87,22 72,64 24,97:17,5|36,44 70,68:13,15',
  チ: '84,8 18,23:17,12|4,47 96,47:17,17|53,18 52,62 24,97:18,5',
  ツ: '8,22 22,50:19,12|38,15 51,43:19,12|90,12 74,62 26,97:19,5',
  テ: '18,15 82,15:16,16|4,43 96,43:17,17|54,43 50,70 24,97:18,5',
  ト: '34,2 34,98:20,20|36,36 84,62:18,16',
  ナ: '4,36 96,36:17,17|55,4 52,56 22,97:19,5',
  ニ: '18,25 82,25:18,18|6,80 94,80:19,19',
  ヌ: '12,17 84,17 62,60 10,95:17,5|28,42 90,85:15,18',
  ネ: '46,0 58,14:17,15|12,26 84,26 6,76:16,5|50,54 50,99:18,18|60,52 92,74:15,15',
  ノ: '84,6 66,60 12,96:20,5',
  ハ: '36,20 6,88:19,9|60,18 96,88:13,21',
  ヒ: '20,6 20,84 92,84:19,17|86,26 22,47:17,15',
  フ: '8,19 88,19 70,66 18,96:18,5',
  ヘ: '4,62 36,28 96,80:14,21',
  ホ: '6,30 94,30:17,17|50,4 50,97:19,19|28,48 8,82:15,8|72,48 92,82:12,18',
  マ: '6,19 92,19 48,68:17,7|32,50 64,90:17,17',
  ミ: '22,7 82,22:17,14|20,37 78,52:17,14|12,68 88,92:18,15',
  ム: '46,4 14,80:18,15|6,83 86,76:17,15|64,46 94,96:15,18',
  メ: '82,6 60,56 8,96:19,5|22,31 84,82:16,18',
  モ: '14,17 84,17:16,16|4,47 96,47:17,17|42,17 42,86 90,86:18,17',
  ヤ: '4,40 92,26 68,58:17,8|30,6 53,98:19,17',
  ユ: '16,23 76,23 69,82:17,17|4,82 96,82:18,18',
  ヨ: '14,17 84,17 84,94:17,18|16,50 84,50:16,16|10,85 84,85:17,17',
  ラ: '18,12 82,12:16,16|8,39 90,39 76,70 26,97:17,5',
  リ: '24,6 24,60:19,16|77,4 74,62 36,97:19,5',
  ル: '30,10 28,60 4,94:18,5|58,6 58,88 96,54:19,7',
  レ: '24,6 24,90 90,46:20,7',
  ロ: '12,21 87,21 87,90:17,18|18,14 18,90:18,18|12,81 87,81:17,17',
  ワ: '15,20 15,50:18,15|8,20 88,20 76,62 28,97:17,5',
  ヲ: '10,18 86,18 72,66 24,97:17,5|12,46 78,46:15,15',
  ン: '10,15 40,32:20,14|10,92 60,73 92,24:20,5',
  ー: '4,44 96,44:20,16',
  '・': '38,50 62,50:24,24',
  '！': '50,2 50,68:24,14|50,80 50,100:20,20',
}
const PEQUENAS: Record<string, string> = { ッ: 'ツ', ャ: 'ヤ', ュ: 'ユ', ョ: 'ヨ', ァ: 'ア', ィ: 'イ', ゥ: 'ウ', ェ: 'エ', ォ: 'オ' }

/** Um traco do pincel vira um poligono: a linha engrossada dos dois lados, com as pontas cortadas na diagonal. */
function traco(linha: string): Ponto[] {
  const [pontos, pesos] = linha.split(':')
  const p = pontos!.split(' ').map((x) => x.split(',').map(Number) as unknown as Ponto)
  // Um quarto mais grosso que o risco anotado: o katakana pesa o mesmo que o alfabeto.
  const [de, ate] = pesos!.split(',').map((x) => Number(x) * 1.28) as [number, number]
  const seg = p.slice(1).map((b, i) => Math.hypot(b[0] - p[i]![0], b[1] - p[i]![1]))
  const total = seg.reduce((a, b) => a + b, 0)
  let andou = 0
  const ida: Ponto[] = []
  const volta: Ponto[] = []
  p.forEach((q, i) => {
    if (i > 0) andou += seg[i - 1]!
    // O peso cai so na ultima parte: o comeco do traco fica cheio.
    const u = andou / total
    const w = (de + (ate - de) * u ** 1.6) / 2
    const dir = (a: Ponto, b: Ponto): Ponto => {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]
    }
    const antes = i > 0 ? dir(p[i - 1]!, q) : dir(q, p[1]!)
    const depois = i < p.length - 1 ? dir(q, p[i + 1]!) : antes
    const t: Ponto = [antes[0] + depois[0], antes[1] + depois[1]]
    const n = Math.hypot(t[0], t[1]) || 1
    const nx = -t[1] / n
    const ny = t[0] / n
    // A quina: anda mais para fora quando o traco dobra, sem deixar a ponta crescer demais.
    const m = Math.min(1.7, 1 / Math.max(0.3, nx * -antes[1] + ny * antes[0]))
    // As pontas saem cortadas: um lado avanca um pouco mais que o outro.
    const corte = (i === 0 ? -1 : i === p.length - 1 ? 1 : 0) * w * 0.45
    ida.push([q[0] + nx * w * m + antes[0] * corte, q[1] + ny * w * m + antes[1] * corte])
    volta.unshift([q[0] - nx * w * m - antes[0] * corte * 0.6, q[1] - ny * w * m - antes[1] * corte * 0.6])
  })
  return virado([...ida, ...volta], true)
}

const VOZEADAS: Record<string, string> = Object.fromEntries(
  [...'ガカギキグクゲケゴコザサジシズスゼセゾソダタヂチヅツデテドトバハビヒブフベヘボホヴウ'].reduce<[string, string][]>((s, c, i, t) => (i % 2 === 0 ? [...s, [c, t[i + 1]!]] : s), []),
)
const MEIO_VOZEADAS: Record<string, string> = { パ: 'ハ', ピ: 'ヒ', プ: 'フ', ペ: 'ヘ', ポ: 'ホ' }

const cache = new Map<string, Glifo | null>()
/** O desenho de um caractere. null = nao ha (o chamador pula). */
export function glifo(c: string): Glifo | null {
  const ja = cache.get(c)
  if (ja !== undefined) return ja
  const g = desenhar(c)
  cache.set(c, g)
  return g
}
function desenhar(c: string): Glifo | null {
  if (c === ' ') return { formas: [], largura: 30 }
  const pequena = PEQUENAS[c]
  if (pequena) {
    const base = glifo(pequena)!
    return { largura: 78, formas: base.formas.map((f) => f.map(([x, y]) => [x * 0.68 + 6, y * 0.68 + 31] as const)) }
  }
  const voz = VOZEADAS[c]
  if (voz) {
    const base = glifo(voz)!
    return { largura: 104, formas: [...base.formas.map((f) => f.map(([x, y]) => [x * 0.94, y * 0.95 + 5] as const)), traco('76,-8 86,10:14,9'), traco('94,-13 104,5:14,9')] }
  }
  const meia = MEIO_VOZEADAS[c]
  if (meia) {
    const base = glifo(meia)!
    return { largura: 104, formas: [...base.formas.map((f) => f.map(([x, y]) => [x * 0.94, y * 0.95 + 5] as const)), ...soldadas(formas('88,-14 104,-6 104,8 90,16 78,8 78,-6|91,-5 97,-2 97,4 91,7 86,4 86,-2'))] }
  }
  const kana = KANA[c]
  if (kana) return { largura: 100, formas: kana.split('|').map(traco) }

  const [base, ...marcas] = [...c.toLocaleUpperCase('pt-BR').normalize('NFD')]
  const r = ROMANAS[{ '\u2019': "'", '\u2018': "'", '\u201c': '"', '\u201d': '"', '\u2014': '-', '\u2013': '-' }[base!] ?? base!]
  if (!r) return null
  const todas = soldadas(formas(r[1]))
  for (const m of marcas) if (ACENTOS[m]) todas.push(...formas(ACENTOS[m]!).map((f) => virado(f.map(([x, y]) => [x + r[0] / 2, y] as const), true)))
  return { largura: r[0], formas: todas }
}

export interface LetraPosta {
  c: string
  x: number
  y: number
  largura: number
  formas: Ponto[][]
}
/** Um texto posto em linha (ou em coluna, para o katakana), em caixa de 100. */
export function porEmLinha(texto: string, espaco = 6, emPe = false): { letras: LetraPosta[]; largura: number; altura: number } {
  const letras: LetraPosta[] = []
  let x = 0
  for (const c of texto.replace(/\s+/g, ' ').trim()) {
    const g = glifo(c)
    if (!g) continue
    // Em pe, o prolongamento do som fica em pe tambem.
    const f = emPe && c === 'ー' ? g.formas.map((p) => p.map(([a, b]) => [100 - b - 4, a] as const)) : g.formas
    letras.push(emPe ? { c, x: 0, y: x, largura: g.largura, formas: f } : { c, x, y: 0, largura: g.largura, formas: f })
    x += (emPe ? (c === ' ' ? 40 : 100) : g.largura) + espaco
  }
  const t = Math.max(1, x - espaco)
  return emPe ? { letras, largura: 100, altura: t } : { letras, largura: t, altura: 100 }
}

/** O caminho SVG; `treme` sacode cada ponto um pouco (a linha redesenhada a cada desenho). */
export function caminho(f: readonly (readonly Ponto[])[], semente = 0, treme = 0): string {
  const r = treme > 0 ? sorteio(semente, 41) : null
  const n = (v: number): string => (v + (r ? (r() - 0.5) * 2 * treme : 0)).toFixed(1)
  return f.map((p) => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`).join('')
}

// --- O nome em katakana -------------------------------------------------------------

const CONHECIDOS: Record<string, string> = {
  luffy: 'ルフィ', zoro: 'ゾロ', sanji: 'サンジ', nami: 'ナミ', naruto: 'ナルト', sasuke: 'サスケ', goku: 'ゴクウ', vegeta: 'ベジータ', gojo: 'ゴジョウ', satoru: 'サトル',
  sukuna: 'スクナ', yuji: 'ユウジ', itadori: 'イタドリ', asta: 'アスタ', yuno: 'ユノ', yami: 'ヤミ', julius: 'ユリウス', liebe: 'リーベ', noelle: 'ノエル', eren: 'エレン', mikasa: 'ミカサ',
  levi: 'リヴァイ', tanjiro: 'タンジロウ', nezuko: 'ネズコ', denji: 'デンジ', power: 'パワー', makima: 'マキマ', light: 'ライト', ryuk: 'リューク', killua: 'キルア', gon: 'ゴン', ichigo: 'イチゴ',
  aizen: 'アイゼン', saitama: 'サイタマ', deku: 'デク', bakugo: 'バクゴウ', todoroki: 'トドロキ', kakashi: 'カカシ', itachi: 'イタチ', madara: 'マダラ', david: 'デイビッド', lucy: 'ルーシー', rebecca: 'レベッカ',
  black: 'ブラック', clover: 'クローバー', one: 'ワン', piece: 'ピース', bleach: 'ブリーチ', dragon: 'ドラゴン', ball: 'ボール', cyberpunk: 'サイバーパンク', smasher: 'スマッシャー', adam: 'アダム', maomao: 'マオマオ', jinshi: 'ジンシ',
  jaeger: 'イェーガー', yeager: 'イェーガー', ackerman: 'アッカーマン', armin: 'アルミン', frieren: 'フリーレン', fern: 'フェルン', himmel: 'ヒンメル', anya: 'アーニャ', loid: 'ロイド', yor: 'ヨル', roger: 'ロジャー', shanks: 'シャンクス', kaido: 'カイドウ', law: 'ロー', ace: 'エース',
  chopper: 'チョッパー', robin: 'ロビン', brook: 'ブルック', franky: 'フランキー', usopp: 'ウソップ', freeza: 'フリーザ', gohan: 'ゴハン', rengoku: 'レンゴク', zenitsu: 'ゼンイツ', inosuke: 'イノスケ', muzan: 'ムザン', geto: 'ゲトウ', megumi: 'メグミ', toji: 'トウジ', aki: 'アキ', pochita: 'ポチタ',
}
const SILABAS: Record<string, string> = {
  kya: 'キャ', kyu: 'キュ', kyo: 'キョ', gya: 'ギャ', gyu: 'ギュ', gyo: 'ギョ', sha: 'シャ', shi: 'シ', shu: 'シュ', she: 'シェ', sho: 'ショ', cha: 'チャ', chi: 'チ', chu: 'チュ', che: 'チェ', cho: 'チョ',
  tsu: 'ツ', nya: 'ニャ', nyu: 'ニュ', nyo: 'ニョ', hya: 'ヒャ', hyu: 'ヒュ', hyo: 'ヒョ', mya: 'ミャ', myu: 'ミュ', myo: 'ミョ', rya: 'リャ', ryu: 'リュ', ryo: 'リョ', bya: 'ビャ', byu: 'ビュ', byo: 'ビョ',
  a: 'ア', i: 'イ', u: 'ウ', e: 'エ', o: 'オ', ka: 'カ', ki: 'キ', ku: 'ク', ke: 'ケ', ko: 'コ', ga: 'ガ', gi: 'ギ', gu: 'グ', ge: 'ゲ', go: 'ゴ', sa: 'サ', si: 'シ', su: 'ス', se: 'セ', so: 'ソ',
  za: 'ザ', zi: 'ジ', zu: 'ズ', ze: 'ゼ', zo: 'ゾ', ja: 'ジャ', ji: 'ジ', ju: 'ジュ', je: 'ジェ', jo: 'ジョ', ta: 'タ', ti: 'ティ', tu: 'トゥ', te: 'テ', to: 'ト', da: 'ダ', di: 'ディ', du: 'ドゥ', de: 'デ', do: 'ド',
  na: 'ナ', ni: 'ニ', nu: 'ヌ', ne: 'ネ', no: 'ノ', ha: 'ハ', hi: 'ヒ', hu: 'フ', he: 'ヘ', ho: 'ホ', fa: 'ファ', fi: 'フィ', fu: 'フ', fe: 'フェ', fo: 'フォ', ba: 'バ', bi: 'ビ', bu: 'ブ', be: 'ベ', bo: 'ボ',
  pa: 'パ', pi: 'ピ', pu: 'プ', pe: 'ペ', po: 'ポ', ma: 'マ', mi: 'ミ', mu: 'ム', me: 'メ', mo: 'モ', ya: 'ヤ', yu: 'ユ', yo: 'ヨ', ra: 'ラ', ri: 'リ', ru: 'ル', re: 'レ', ro: 'ロ', wa: 'ワ', wi: 'ウィ', we: 'ウェ', wo: 'ヲ',
  va: 'ヴァ', vi: 'ヴィ', vu: 'ヴ', ve: 'ヴェ', vo: 'ヴォ',
}
const SOLTAS: Record<string, string> = { k: 'ク', g: 'グ', s: 'ス', z: 'ズ', t: 'ト', d: 'ド', h: '', f: 'フ', b: 'ブ', p: 'プ', m: 'ム', n: 'ン', r: 'ル', j: 'ジ', v: 'ヴ', y: 'イ', w: 'ウ' }

/**
 * Como soa em katakana. Os nomes conhecidos vem da lista; o resto, pela leitura
 * silaba a silaba -- que acerta nome japones e chega perto nos outros. Ele pode
 * escrever por cima.
 */
export function emKatakana(texto: string): string {
  return texto
    .replace(/\*/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map(palavraEmKatakana)
    .join('・')
}
function palavraEmKatakana(p: string): string {
  const feito = CONHECIDOS[p]
  if (feito) return feito
  const s = p.replace(/ch(?=[aeiou])/g, 'sh').replace(/lh/g, 'ri').replace(/nh/g, 'ny').replace(/qu(?=[ei])/g, 'k').replace(/c(?=[ei])/g, 's').replace(/ph/g, 'f').replace(/[cq]/g, 'k').replace(/x/g, 'sh').replace(/l/g, 'r').replace(/th/g, 't')
  let saida = ''
  for (let i = 0; i < s.length; ) {
    // Consoante dobrada (menos o n): o soluco pequeno.
    if (s[i] === s[i + 1] && !/[aeioun]/.test(s[i]!)) {
      saida += 'ッ'
      i++
      continue
    }
    const tres = SILABAS[s.slice(i, i + 3)]
    const dois = SILABAS[s.slice(i, i + 2)]
    if (tres) { saida += tres; i += 3; continue }
    if (dois) { saida += dois; i += 2; continue }
    const um = SILABAS[s[i]!] ?? SOLTAS[s[i]!] ?? ''
    saida += um
    i++
  }
  return saida
}

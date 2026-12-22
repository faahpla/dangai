/**
 * (2.31) O personagem que o quadro do anime cortou nunca aparece cortado na tela:
 * a regra (shared/lugar-do-personagem.ts), a medida do corte, e as pecas que a usam.
 * npx tsx --tsconfig tsconfig.node.json scripts/teste/v-recorte-sem-corte.ts
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { imagemDoAnimeSchema, limparMancha, medirMancha, semFantasma, type ImagemDoAnime } from '../../shared/anime'
import { cabeDosLados, corpoNaTela, corteAVista, esconderCortes, FOLGA_DO_RECORTE as F, lugarNaPagina, porNaTela, sumirNoPe } from '../../shared/lugar-do-personagem'

let falhas = 0
const confere = (ok: boolean, nome: string, extra: unknown = ''): void => {
  if (!ok) falhas++
  console.log(`${ok ? '  ok ' : 'FALHOU'} ${nome}${ok ? '' : ` ${JSON.stringify(extra)}`}`)
}
let semente = 7
const sorte = (a = 0, b = 1): number => {
  semente = (semente * 1103515245 + 12345) % 2147483648
  return a + (semente / 2147483648) * (b - a)
}
const W0 = 1920
const H0 = 1080
/** Um personagem em pixels da placa, com os lados que encostam na borda marcados como cortados. */
function gente(x0: number, y0: number, x1: number, y1: number, rosto: { x: number; y: number }, tamanho = 0.15): ImagemDoAnime {
  return imagemDoAnimeSchema.parse({
    origem: 'a.mp4', placa: 'a.jpg', recorte: 'a.webp', contorno: 'b.webp', largura: W0, altura: H0,
    caixa: { x: (x0 - F) / W0, y: (y0 - F) / H0, w: (x1 - x0 + 2 * F) / W0, h: (y1 - y0 + 2 * F) / H0 },
    toca: { c: y0 <= 0, b: y1 >= H0, e: x0 <= 0, d: x1 >= W0 }, rosto: { x: rosto.x / W0, y: rosto.y / H0 }, tamanhoDoRosto: tamanho,
  })
}
function qualquer(): ImagemDoAnime {
  const x0 = sorte() < 0.35 ? 0 : sorte(1, 900)
  const x1 = sorte() < 0.35 ? W0 : sorte(x0 + 250, W0 - 1)
  const y0 = sorte() < 0.6 ? 0 : sorte(1, 500)
  const y1 = sorte() < 0.8 ? H0 : sorte(y0 + 300, H0 - 1)
  return gente(x0, y0, Math.max(x1, x0 + 250), Math.max(y1, y0 + 300), { x: sorte(x0 + 60, Math.max(x1, x0 + 250) - 60), y: sorte(y0 + 40, y0 + (y1 - y0) * 0.6) }, sorte(0.05, 0.5))
}

// O caso que ele mandou: a testa do Asta cortada no alto do quadro.
const asta = gente(420, 0, 1500, H0, { x: 960, y: 420 }, 0.22)
for (const [nome, w, h] of [['deitado', 700, 1080], ['em pe', 1080, 1100]] as const) {
  const p = lugarNaPagina(asta, w, h)
  confere(p !== null && corpoNaTela(asta, p).y <= 0 && corteAVista(asta, p, { x: 0, y: 0, w, h }).length === 0, `o Asta de testa cortada encosta no alto do painel (${nome})`, p)
}

// A pagina, com qualquer personagem: ou encosta, ou fica sem recorte.
let postos = 0
let errados = 0
for (let i = 0; i < 4000; i++) {
  const m = qualquer()
  const [w, h] = [[700, 1080], [960, 1080], [1080, 1100], [560, 1080]][i % 4]!
  const p = lugarNaPagina(m, w!, h!)
  if (!p) continue
  postos++
  if (corteAVista(m, p, { x: 0, y: 0, w: w!, h: h! }).length > 0) errados++
}
confere(errados === 0 && postos > 3000, 'pagina: 4 mil personagens sorteados, nenhum corte a mostra', { postos, errados })
console.log(`      (${postos} de 4000 com recorte)`)

// As pecas de anime, com as areas de cada uma.
const cena = (W: number, H: number): { W: number; H: number; k: number } => ({ W, H, k: Math.min(W, H) / 1080 })
let usados = 0
errados = 0
for (let i = 0; i < 6000; i++) {
  const m = qualquer()
  const c = cena(...((i % 2 ? [1080, 1920] : [1920, 1080]) as [number, number]))
  const area = { x: c.W * sorte(0, 0.45), y: c.H * sorte(0, 0.45), w: c.W * sorte(0.4, 1), h: c.H * sorte(0.4, 1) }
  const janela = i % 3 === 0 ? { x: c.W * 0.42, y: 0, w: c.W * 0.58, h: c.H } : { x: 0, y: 0, w: c.W, h: c.H }
  const espelho = i % 5 === 0
  const p = porNaTela(c, m, area, 1, espelho, i % 4 ? 1 : 0.5, { janela })
  if (!p) continue
  usados++
  // O tranco da entrada (encolhe 1,5%) tambem nao mostra.
  const s = 0.985
  const tranco = { x: p.x + p.w * 0.5 * (1 - s), y: p.y + p.h * 0.62 * (1 - s), w: p.w * s, h: p.h * s }
  if (corteAVista(m, p, janela, { espelho }).length > 0 || corteAVista(m, tranco, janela, { espelho }).length > 0) errados++
}
confere(errados === 0 && usados > 800, 'pecas de anime: 6 mil sorteios, nenhum corte a mostra', { usados, errados })

// Quem veio inteiro nao muda de lugar.
const inteiro = gente(600, 120, 1200, 1000, { x: 900, y: 300 })
const pedido = { x: 100, y: 80, w: 500, h: 700 }
confere(JSON.stringify(esconderCortes(inteiro, pedido, { x: 0, y: 0, w: 1920, h: 1080 })) === JSON.stringify(pedido), 'personagem inteiro fica onde a peca pediu')
confere(esconderCortes(asta, { x: 800, y: 500, w: 300, h: 280 }, { x: 0, y: 0, w: 1920, h: 1080 }, { andaX: 100, andaY: 100 }) === null, 'sem jeito, volta sem recorte')
confere(corteAVista(asta, { x: 0, y: 200, w: 1080, h: 1080 }, { x: 0, y: 0, w: 1080, h: 1080 }).join() === 'c', 'o defeito de antes e reconhecido')

// A medida do corte: a barra de cinema corta reto longe da borda; cabelo redondo nao.
const [W, H] = [480, 270]
const desenho = (dentro: (x: number, y: number) => boolean): Uint8Array => Uint8Array.from({ length: W * H }, (_, i) => (dentro(i % W, Math.floor(i / W)) ? 255 : 0))
const oval = medirMancha(desenho((x, y) => ((x - 240) / 80) ** 2 + ((y - 160) / 110) ** 2 < 1 || (y > 200 && Math.abs(x - 240) < 60 + (y - 200) / 2)), W, H)
confere(oval !== null && !oval.toca.c && oval.toca.b && !oval.toca.e && !oval.toca.d, 'cabeca redonda: so o pe e corte', oval)
const barra = medirMancha(desenho((x, y) => y >= 36 && y < 234 && ((x - 240) / 80) ** 2 + ((y - 90) / 110) ** 2 < 1), W, H)
confere(barra !== null && barra.toca.c, 'cabeca cortada pela barra preta conta como corte', barra)

const deitado = medirMancha(desenho((x, y) => y < 200 + Math.round(3 * Math.sin(x / 9)) && ((x - 230) / 170) ** 2 + ((y - 200) / 90) ** 2 < 1), W, H)
confere(deitado !== null && deitado.toca.b && !deitado.toca.e && !deitado.toca.d, 'deitado numa pedra: a barriga reta desce ate a borda', deitado)
const emPe = medirMancha(desenho((x, y) => ((x - 240) / 34) ** 2 + ((y - 50) / 34) ** 2 < 1 || (y > 80 && y < 160 && Math.abs(x - 240) < 60 - (160 - y) / 8) || (y >= 160 && y < 245 && (Math.abs(x - 215) < 8 || Math.abs(x - 265) < 8))), W, H)
confere(emPe !== null && !emPe.toca.b && !emPe.toca.c, 'de corpo inteiro, em pe, nao e corte', emPe)

// O meio fantasma: cada area em duvida fica inteira ou some, e o miolo e sempre inteiro.
const [FW, FH] = [200, 120]
const duvida = new Uint8Array(FW * FH)
const pinta = (x0: number, y0: number, x1: number, y1: number, v: number): void => {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) duvida[y * FW + x] = v
}
pinta(80, 20, 130, 120, 255)
pinta(0, 30, 80, 90, 190)
pinta(130, 40, 180, 100, 90)
pinta(79, 95, 80, 120, 120)
const certa = semFantasma(duvida, FW, FH)
confere(certa[60 * FW + 40] === 255 && certa[60 * FW + 79] === 255 && certa[60 * FW + 2] === 255, 'a asa em duvida fica inteira, sem emenda e ate a borda do quadro', [certa[60 * FW + 40], certa[60 * FW + 79], certa[60 * FW + 2]])
confere(certa[70 * FW + 155] === 0 && certa[70 * FW + 132]! < 40, 'a nuvem que ele quase nao viu some', [certa[70 * FW + 155], certa[70 * FW + 132]])
confere(certa[110 * FW + 79] === 120, 'a beirada fina continua macia', certa[110 * FW + 79])

const fio = Uint8Array.from(certa)
for (let y = 0; y < 19; y++) for (const x of [100, 101]) fio[y * FW + x] = y % 4 === 0 ? 210 : 120
const semFio = limparMancha(limparMancha(fio, FW, FH), FW, FH, 0.002, 200)
confere(semFio[8 * FW + 100] === 0 && semFio[60 * FW + 100] === 255 && semFio[110 * FW + 79] === 120, 'o fio pontilhado some, o corpo e a beirada ficam', [semFio[8 * FW + 100], semFio[60 * FW + 100], semFio[110 * FW + 79]])

// A mascara que some com o pe chega a zero antes do corte.
const degrade = sumirNoPe(asta, { x: 0, y: -40, w: 700, h: 1000 }, 1080)!
const chega = Number(degrade.match(/transparent ([\d.]+)%/)![1])
confere((chega / 100) * 1080 <= corpoNaTela(asta, { x: 0, y: -40, w: 700, h: 1000 }).y + corpoNaTela(asta, { x: 0, y: -40, w: 700, h: 1000 }).h, 'o pe some antes do corte', degrade)
confere(cabeDosLados({ x: 100, y: 0, w: 200, h: 10 }, 90, 310) && !cabeDosLados({ x: 100, y: 0, w: 200, h: 10 }, 90, 310, 0.14), 'so passa da moldura quem cabe, contando o quanto ele cresce')

// Ninguem desenha recorte por fora da regra.
const pasta = join(__dirname, '../../src/remotion')
const soltos = readdirSync(pasta).filter((f) => /\.tsx$/.test(f) && /\.recorte\}|src=\{[a-z.]*recorte/.test(readFileSync(join(pasta, f), 'utf8')))
confere(soltos.sort().join() === 'AnimePecas.tsx,Pagina.tsx,Quadro.tsx', 'peca nova com recorte tem de entrar neste teste', soltos)

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)

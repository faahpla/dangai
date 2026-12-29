/**
 * (2.33) O PARALLAX: a borda da imagem nunca aparece, o lado em que ela corta o
 * personagem tambem nao, e onde nao cabe a cena usa o movimento comum.
 */
import { imagemDoAnimeSchema, type ImagemDoAnime } from '../../shared/anime'
import { scenePlanSchema, type ImageAsset, type Scene, type ScenePlan } from '../../shared/contract'
import { corpoNaTela, corteAVista, FOLGA_DO_RECORTE as F } from '../../shared/lugar-do-personagem'
import { cabeParallax, DIRECOES_DO_PARALLAX, lugarDoParallax, movimentoComum, origemDoParallax, parallaxSchema, type Camadas, type Parallax } from '../../shared/parallax'
import { faltasDeClipe, metadesTrocadas, mudancaDaCena } from '../../shared/passos'
import { janelaDaCena, toRenderProps } from '../../shared/plan'

let falhas = 0
const confere = (ok: boolean, nome: string, extra: unknown = ''): void => {
  if (!ok) falhas++
  console.log(`${ok ? '  ok ' : 'FALHOU'} ${nome}${ok ? '' : ` ${JSON.stringify(extra)}`}`)
}
let semente = 11
const sorte = (a = 0, b = 1): number => {
  semente = (semente * 1103515245 + 12345) % 2147483648
  return a + (semente / 2147483648) * (b - a)
}
function gente(W: number, H: number, x0: number, y0: number, x1: number, y1: number): ImagemDoAnime {
  return imagemDoAnimeSchema.parse({
    origem: 'a.mp4', placa: 'a.jpg', recorte: 'a.webp', contorno: 'b.webp', largura: W, altura: H,
    caixa: { x: (x0 - F) / W, y: (y0 - F) / H, w: (x1 - x0 + 2 * F) / W, h: (y1 - y0 + 2 * F) / H },
    toca: { c: y0 <= 0, b: y1 >= H, e: x0 <= 0, d: x1 >= W }, rosto: { x: (x0 + x1) / 2 / W, y: (y0 + (y1 - y0) * 0.25) / H }, tamanhoDoRosto: 0.15,
  })
}
const TAMANHOS = [[1920, 1080], [1272, 1920], [565, 370], [960, 594], [1080, 1080], [800, 1920]] as const
const JANELAS = [{ w: 1080, h: 1920 }, { w: 1920, h: 1080 }, { w: 1080, h: 960 }, { w: 960, h: 540 }, { w: 1080, h: 1056 }] as const

// ---- qualquer imagem, qualquer janela, qualquer direcao, do comeco ao fim
let postos = 0
let borda = 0
let corte = 0
let desvio = 0
const total = 12000
for (let i = 0; i < total; i++) {
  const [W, H] = TAMANHOS[i % TAMANHOS.length]!
  const j = { ...JANELAS[Math.floor(sorte(0, JANELAS.length))]!, focoX: sorte(), focoY: sorte() }
  const x0 = sorte() < 0.3 ? 0 : sorte(0.05, 0.5) * W
  const y0 = sorte() < 0.3 ? 0 : sorte(0.05, 0.4) * H
  const img = gente(W, H, x0, y0, sorte() < 0.3 ? W : sorte(x0 / W + 0.2, 0.97) * W, sorte() < 0.7 ? H : sorte(y0 / H + 0.3, 0.97) * H)
  const p: Parallax = { forca: sorte(), direcao: DIRECOES_DO_PARALLAX[i % 6]! }
  if (!cabeParallax(img, j, p)) continue
  postos++
  for (const u of [0, 0.25, 0.5, 0.9, 1]) {
    const l = lugarDoParallax(img, j, p, u)!
    const f = l.fundo
    if (f.x > 0.01 || f.y > 0.01 || f.x + f.w < j.w - 0.01 || f.y + f.h < j.h - 0.01) borda++
    if (corteAVista(img, l.pessoa, { x: 0, y: 0, w: j.w, h: j.h }).length > 0) corte++
    if (f.w > Math.max(j.w, (j.h * W) / H) * 1.5) desvio++
  }
}
confere(postos > total * 0.9, 'cabe em quase toda imagem (a borda dela ja fica fora da tela)', { postos, total })
confere(borda === 0, 'a borda da imagem nunca aparece', borda)
confere(corte === 0, 'nenhum lado cortado a mostra', corte)
confere(desvio === 0, 'a imagem nao cresce demais', desvio)
console.log(`      (${postos} de ${total} em parallax; o resto, movimento comum)`)

// ---- anda de verdade, e em ritmos diferentes
const meio = gente(1920, 1080, 600, 200, 1300, 1080)
const J = { w: 1080, h: 1920, focoX: 0.5, focoY: 0.5 }
for (const direcao of DIRECOES_DO_PARALLAX) {
  const [a, b] = [0, 1].map((u) => lugarDoParallax(meio, J, { forca: 0.5, direcao }, u))
  if (!a || !b) {
    confere(direcao === 'cima', `${direcao}: cabe num personagem cortado so embaixo`, direcao)
    continue
  }
  const [ca, cb] = [corpoNaTela(meio, a.pessoa), corpoNaTela(meio, b.pessoa)]
  const [px, py] = [cb.x + cb.w / 2 - ca.x - ca.w / 2, cb.y + cb.h / 2 - ca.y - ca.h / 2]
  const cresceu = [cb.w / ca.w, b.fundo.w / a.fundo.w]
  const certo =
    direcao === 'aproximar' ? cresceu[0]! > 1.05 && cresceu[0]! > cresceu[1]! + 0.03
    : direcao === 'afastar' ? cresceu[0]! < 0.95
    : direcao === 'esquerda' ? px < -25 && px < b.fundo.x - a.fundo.x - 15
    : direcao === 'direita' ? px > 25 && px > b.fundo.x - a.fundo.x + 15
    : direcao === 'cima' ? py < -25 : py > 25
  confere(certo, `${direcao}: ele e o fundo andam diferente`, { px, py, cresceu })
}
const parado = lugarDoParallax(meio, J, { forca: 0, direcao: 'direita' }, 1)!
confere(Math.abs(parado.fundo.x - lugarDoParallax(meio, J, { forca: 0, direcao: 'direita' }, 0)!.fundo.x) < 0.01, 'forca zero: parado')

// ---- no plano: camadas prontas, camadas faltando, e projeto antigo igual
const img = (id: string, kind: 'image' | 'video', mais: Partial<ImageAsset> = {}): ImageAsset =>
  ({ id, path: `C:/${id}`, fileName: id, url: `x:${id}`, kind, width: 1920, height: 1080, focusX: 0.5, focusY: 0.5, focusAuto: true, section: null, invertido: false, ...(kind === 'video' ? { durationSec: 1 } : {}), ...mais }) as ImageAsset
const imagens = [img('arte.png', 'image'), img('clipe.mp4', 'video')]
const cenas = (mais: Partial<Scene>[]): Scene[] => scenePlanSchema.parse({ scenes: mais.map((m, i) => ({ start: i * 2, end: i * 2 + 2, imageIndex: i % 2, effect: 'pan-left', intensity: 0.1, transitionIn: 'cut', imageIndexB: null, ...m })) }).scenes
const camadas = { fundo: 'f', pessoa: 'p', imagem: { largura: 1920, altura: 1080, caixa: meio.caixa, toca: meio.toca, rosto: meio.rosto } } satisfies Camadas
const renderizar = (lista: Scene[], prontas: Record<string, Camadas | null> = {}) =>
  toRenderProps({ scenes: lista } as ScenePlan, imagens, [], null, undefined, undefined, lista.length * 2, {}, '9:16', [], new Set(), null, [], prontas).scenes
const chave = (i: number, entrada = 0): string => origemDoParallax(imagens[i]!, entrada).chave
confere(chave(0, 3) === chave(0, 0) && chave(1, 0.3) !== chave(1, 0.8), 'imagem parada ignora a entrada; o clipe congela no ponto dela')
confere(movimentoComum({ forca: 0.5, direcao: 'aproximar' }).effect === 'zoom-in' && movimentoComum({ forca: 1, direcao: 'baixo' }).effect === 'pan-down', 'o movimento comum de cada direcao')
confere(parallaxSchema.parse({}).direcao === 'aproximar', 'ligar sem dizer nada: aproximar a 50%')

const comParallax: Partial<Scene> = { parallax: { forca: 0.5, direcao: 'direita' }, camera: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 2, x: 0, y: 0 }, source: true, keys: [] } }
const [semCamadas, comCamadas] = [renderizar(cenas([comParallax]))[0]!, renderizar(cenas([comParallax]), { [chave(0)]: camadas })[0]!]
confere(semCamadas.parallax === null && semCamadas.effect === 'pan-right' && semCamadas.camera === null, 'sem recorte: o movimento comum no lugar', semCamadas.effect)
confere(comCamadas.parallax?.camadas.pessoa === 'p' && comCamadas.effect === 'nenhum' && comCamadas.camera === null, 'com as camadas: so o parallax manda')
const cortado = { ...camadas, imagem: { ...camadas.imagem, toca: { c: false, b: false, e: true, d: false } } }
const naoCabe = renderizar(cenas([comParallax]), { [chave(0)]: { ...cortado, imagem: { ...cortado.imagem, caixa: { x: 0.45, y: 0.2, w: 0.2, h: 0.5 } } } })[0]!
confere(naoCabe.parallax === null && naoCabe.effect === 'pan-right', 'o corte ficaria a mostra no meio da tela: movimento comum')
const metade = renderizar(cenas([{ imageIndexB: 1, parallaxB: { forca: 0.5, direcao: 'cima' }, sourceStartB: 0.3 }]), { [chave(1, 0.3)]: { ...camadas, imagem: { ...camadas.imagem, toca: { c: false, b: false, e: false, d: false } } } })[0]!
confere(metade.parallax === null && metade.effect === 'pan-left' && metade.abaixo?.parallax?.direcao === 'cima', 'so a metade de baixo em parallax')
const velha = renderizar(cenas([{}, {}]))
confere(velha.every((c) => c.parallax === null && c.effect === 'pan-left'), 'projeto antigo desenha igual')

const antiga = cenas([{}])[0]!
confere(!('parallax' in antiga), 'projeto antigo: a cena nao ganha campo nenhum')
const nova = cenas([{ parallax: { forca: 0.3, direcao: 'cima' } }])[0]!
confere(nova.parallax?.forca === 0.3, 'vai e volta do arquivo')

// ---- pelo MCP
const mudar = (m: Parameters<typeof mudancaDaCena>[0], c: Scene): Scene => mudancaDaCena(m, c, imagens[0]!, imagens[1], '9:16', () => 0).cena
confere(mudar({ parallax: true }, antiga).parallax?.forca === 0.5, 'passos: parallax true liga com o padrao')
confere(mudar({ parallax: { direcao: 'direita' } }, nova).parallax?.forca === 0.3, 'passos: mudar a direcao guarda a forca')
confere(mudar({ parallax: false }, nova).parallax === null, 'passos: false desliga')
confere(mudar({ efeito: 'zoom-in' }, nova).parallax === null, 'passos: pedir outro efeito desliga o parallax')
confere(mudar({ intensidade: 0.1 }, nova).parallax !== null, 'passos: mexer em outra coisa nao desliga')
let erro = ''
try {
  mudar({ parallax: { direcao: 'torto' as never } }, antiga)
} catch (e) {
  erro = (e as Error).message
}
confere(erro.includes('aproximar'), 'passos: direcao que nao existe diz quais existem', erro)
const dividida = cenas([{ imageIndexB: 1, parallax: { forca: 0.2, direcao: 'cima' } }])[0]!
confere(metadesTrocadas(dividida).parallaxB?.forca === 0.2 && !metadesTrocadas(dividida).parallax, 'trocar as metades leva o parallax junto')
const curta = cenas([{ imageIndex: 1 }])
confere(faltasDeClipe({ scenes: curta } as never, imagens, null, 2).length === 1, 'clipe de 1 s numa cena de 2 s: falta')
confere(faltasDeClipe({ scenes: [{ ...curta[0]!, parallax: { forca: 0.5, direcao: 'cima' } }] } as never, imagens, null, 2).length === 0, 'em parallax ele congela de proposito: nao falta')
confere(janelaDaCena({ width: 1080, height: 1920 }, 'nao', null, 2, 0).h === 960 && janelaDaCena({ width: 1080, height: 1920 }, 'nao', null, 1, 90).w === 1920, 'a janela: metade, e deitada quando a cena gira')

console.log(falhas ? `\n${falhas} FALHARAM` : '\ntudo ok')
process.exitCode = falhas ? 1 : 0

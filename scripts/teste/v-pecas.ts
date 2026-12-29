/**
 * (2.33) As pecas de animar: o fundo sem o personagem (tapar-fundo.ts), o ponto
 * do clipe no lugar em que ele cai na tela (shared/na-tela.ts) e o ponto
 * seguido, com o quanto da para confiar nele (tracker.ts).
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { taparFundo } from '../../electron/services/tapar-fundo'
import { ffmpegPath } from '../../electron/services/ffmpeg-path'
import { perseguir } from '../../electron/services/tracker'
import { renderPropsSchema, type RenderProps } from '../../shared/contract'
import { cenaNoQuadro, iniciosDasCenas, instanteDoArquivo, pontoDoArquivo, pontoNaTela } from '../../shared/na-tela'

let falhas = 0
const confere = (nome: string, certo: boolean, extra: unknown = ''): void => {
  if (!certo) falhas++
  console.log(`${certo ? 'ok   ' : 'FALHA'} ${nome}`, certo ? '' : extra)
}
const perto = (a: number, b: number, folga = 1e-3): boolean => Math.abs(a - b) <= folga

type Cena = RenderProps['scenes'][number]
const cena = (x: Record<string, unknown> = {}): Cena =>
  renderPropsSchema.parse({ scenes: [{ url: 'a', durationInFrames: 25, effect: 'nenhum', intensity: 0.1, curve: 'linear', transitionIn: 'cut', transitionInFrames: 0, ...x }], captions: [], cards: [], captionColor: '#ffffff', captionY: 0.5 }).scenes[0]!

async function fundo(): Promise<void> {
  console.log('\n1. o fundo sem o personagem')
  const [W, H] = [320, 200]
  const rgb = new Uint8Array(W * H * 3)
  const alfa = new Uint8Array(W * H)
  const chao = (x: number, y: number): number[] => {
    const risca = Math.floor(x / 8) % 2 === 0 ? 40 : 0
    return [60 + risca + y / 4, 90 + risca, 160 - y / 4]
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dentro = ((x - 160) / 46) ** 2 + ((y - 110) / 80) ** 2 < 1
      const c = dentro ? [250, 20, 20] : chao(x, y)
      alfa[y * W + x] = dentro ? 255 : 0
      for (let k = 0; k < 3; k++) rgb[(y * W + x) * 3 + k] = c[k]!
    }
  const a = await taparFundo(rgb, alfa, W, H)
  let vermelho = 0
  let mexeu = 0
  let soma = 0
  let n = 0
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 3
      if (a[p]! > 200 && a[p + 1]! < 60) vermelho++
      const longe = ((x - 160) / 60) ** 2 + ((y - 110) / 95) ** 2 > 1
      if (longe && a[p] !== rgb[p]) mexeu++
      if (alfa[y * W + x]) {
        soma += Math.abs(a[p]! - chao(x, y)[0]!)
        n++
      }
    }
  confere('nada do personagem sobra', vermelho === 0, vermelho)
  confere('o que estava longe dele nao muda', mexeu === 0, mexeu)
  confere('o buraco fica com a cara do que esta em volta', soma / n < 26, soma / n)
  const b = await taparFundo(rgb, alfa, W, H)
  confere('a mesma imagem da sempre o mesmo fundo', Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0)
  confere('sem personagem, a imagem sai igual', Buffer.compare(Buffer.from(await taparFundo(rgb, new Uint8Array(W * H), W, H)), Buffer.from(rgb)) === 0)
  const tudo = await taparFundo(rgb, new Uint8Array(W * H).fill(255), W, H)
  confere('personagem ocupando tudo nao quebra', tudo.length === rgb.length)
}

function naTela(): void {
  console.log('\n2. o ponto do clipe na tela')
  const c = { largura: 1080, altura: 1920, aspectoDaFonte: 16 / 9 }
  const vai = (x: Record<string, unknown>, p: { x: number; y: number }, local = 0, mais = {}): { x: number; y: number } => pontoNaTela(cena(x), local, local, p, { ...c, ...mais })
  const meio = vai({}, { x: 0.5, y: 0.5 })
  confere('o meio do clipe cai no meio da tela', perto(meio.x, 0.5) && perto(meio.y, 0.5), meio)
  // Um quadro 9:16 mostra 0,3164 da largura do 16:9; com o foco em 1, a faixa da direita.
  confere('o foco escolhe a faixa', perto(vai({ focusX: 1 }, { x: 1, y: 0.2 }).x, 1) && perto(vai({ focusX: 1 }, { x: 1 - 0.31640625, y: 0.2 }).x, 0))
  const z = vai({ effect: 'zoom-in', intensity: 0.2 }, { x: 0.5, y: 0 }, 24)
  confere('o zoom do bloco afasta do meio', perto(z.y, 0.5 - 0.6), z)
  confere('o zoom fixo parte do ponto dele', perto(vai({ escala: 2, escalaOrigem: { x: 0.5, y: 0 } }, { x: 0.5, y: 0.3 }).y, 0.6))
  confere('espelhado troca de lado', perto(vai({ espelhar: true, focusX: 0 }, { x: 0, y: 0.5 }).x, 1))
  const cam = { source: true, from: { scale: 1, x: 20, y: 0 }, to: { scale: 2, x: -10, y: 5 }, keys: [] }
  const alvo = vai({ camera: cam }, { x: 0.3, y: 0.5 }, 0)
  confere('a camera livre poe o ponto dela no meio', perto(alvo.x, 0.5) && perto(alvo.y, 0.5), alvo)
  const fim = vai({ camera: cam }, { x: 0.6, y: 0.45 }, 24)
  confere('e no fim do caminho tambem', perto(fim.x, 0.5) && perto(fim.y, 0.5), fim)
  const dividida = { abaixo: { url: 'b', focusX: 0.5, focusY: 0.5 } }
  confere('na tela dividida, a de cima fica em cima', perto(vai(dividida, { x: 0.5, y: 0.5 }).y, 0.25))
  confere('e a de baixo, embaixo', perto(vai(dividida, { x: 0.5, y: 0.5 }, 0, { metade: 'baixo' }).y, 0.75))
  const giro = vai({ rotation: 90 }, { x: 0.5, y: 0 })
  confere('o giro de um quarto poe o topo do clipe na direita', perto(giro.x, 1) && perto(giro.y, 0.5), giro)
  let volta = true
  for (const x of [{}, { camera: cam }, { rotation: 90, focusX: 0.2 }, { espelhar: true, escala: 1.7, effect: 'pan-left', intensity: 0.2 }, dividida]) {
    const f = cena(x)
    const p = pontoDoArquivo(f, 9, 9, pontoNaTela(f, 9, 9, { x: 0.43, y: 0.61 }, c), c)
    volta &&= perto(p.x, 0.43, 1e-6) && perto(p.y, 0.61, 1e-6)
  }
  confere('a conta de volta acha o ponto do clipe', volta)

  const duas = [cena(), cena({ transitionIn: 'crossfade', transitionInFrames: 5 }), cena()]
  confere('a transicao sobrepoe as cenas', iniciosDasCenas(duas).join() === '0,20,45')
  confere('na emenda, a cena nova e a de cima', cenaNoQuadro(duas, 21)?.indice === 1 && cenaNoQuadro(duas, 19)?.indice === 0)
  confere('a velocidade anda no arquivo', perto(instanteDoArquivo(cena({ kind: 'video', velocidade: 0.5, sourceStartFrames: 10 }), 20, 'cima', 24), 20 / 24))
  confere('clipe que acabou fica no ultimo quadro', perto(instanteDoArquivo(cena({ kind: 'video', sourceDurationInFrames: 11 }), 20, 'cima', 24), 10 / 24))
}

async function seguir(): Promise<void> {
  console.log('\n3. seguir um ponto')
  const pasta = mkdtempSync(join(tmpdir(), 'dangai-pecas-'))
  try {
    const clipe = join(pasta, 'anda.mp4')
    // Um quadrado com desenho andando 120 px por segundo num fundo parado; em 1,5 s ele pula para longe.
    const r = spawnSync(ffmpegPath, ['-v', 'error', '-f', 'lavfi', '-i', 'gradients=s=960x540:c0=0x203040:c1=0x405060:d=2:r=24:speed=0.00001:seed=3', '-f', 'lavfi', '-i', 'testsrc2=s=120x120:d=2:r=24,trim=end_frame=1,loop=-1:1,setpts=N/24/TB', '-filter_complex', "[0][1]overlay=x='100+120*t+if(gte(t,1.5),420,0)':y=200:shortest=1", '-t', '2', '-pix_fmt', 'yuv420p', '-y', clipe], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error(r.stderr)
    const caixa = { x: 110 / 960, y: 210 / 540, width: 100 / 960, height: 100 / 540 }
    const p = await perseguir(clipe, 0, 1.3, caixa, { porSegundo: 24, conferir: true })
    const ultimo = p.caminho.at(-1)!
    const andou = (ultimo.centroX - p.caminho[0]!.centroX) * 960
    confere('acompanha ate o fim', p.ateOnde === 1, p.ateOnde)
    confere('e no lugar certo', perto(andou, 120 * ((p.quadros - 1) / 24), 4), andou)
    confere('com confianca alta', Math.min(...p.caminho.map((q) => q.confianca ?? 0)) > 0.7, p.caminho.map((q) => q.confianca))
    const q = await perseguir(clipe, 1, 0.95, caixaEm(100 + 120), { porSegundo: 24, conferir: true })
    confere('pulou para longe: perde o ponto ou avisa que nao confia', q.ateOnde < 1 || (q.caminho.at(-1)!.confianca ?? 1) < 0.5, [q.ateOnde, q.caminho.at(-1)])
    const velho = await perseguir(clipe, 0, 1, caixa)
    confere('sem pedir, a camera segue como sempre (12 por segundo, sem confianca)', velho.quadros === 12 && velho.caminho.every((k) => k.confianca === undefined), velho.quadros)
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}
const caixaEm = (x: number): { x: number; y: number; width: number; height: number } => ({ x: (x + 10) / 960, y: 210 / 540, width: 100 / 960, height: 100 / 540 })

async function tudo(): Promise<void> {
  await fundo()
  naTela()
  await seguir()
  console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo ok')
  process.exit(falhas ? 1 : 0)
}
void tudo()

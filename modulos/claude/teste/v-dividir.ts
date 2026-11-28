/**
 * [claude] dividir_cena sem app:
 *
 * - no segundo e na palavra; a 2a parte continua o clipe (sourceStart + o que andou)
 *   ou entra com outro clipe; imagem propria logo depois da original, com `rel`,
 *   e os indices das outras cenas andam; grid copia as duas metades;
 * - a camera livre e partida no corte (a 1a termina onde a 2a comeca);
 * - a aba Cenas (biblioteca.blocos/porBloco) divide junto e as chaves andam;
 * - erros: cena que nao existe, corte fora da cena, palavra que nao esta nela;
 * - com o projeto real do Black Clover (se existir neste PC): passa no esquema.
 *
 * npx esbuild modulos/claude/teste/v-dividir.ts --bundle --platform=node --packages=external \
 *   --tsconfig=tsconfig.node.json --outfile=modulos/claude/teste/_v-dividir.cjs && node modulos/claude/teste/_v-dividir.cjs
 */
import { existsSync, readFileSync } from 'node:fs'
import { projectFileSchema } from '../../../shared/project-file'
import { dividirCena } from '../shared/dividir'
import type { ArquivoDoProjeto } from '../shared/ferramentas'

let falhas = 0
function ok(cond: unknown, msg: string): void {
  if (cond) console.log('  ok', msg)
  else {
    falhas++
    console.log('  FALHOU', msg)
  }
}

function projeto(): ArquivoDoProjeto {
  return {
    images: [
      { path: 'C:/a/0001.mp4', rel: null, fileName: '0001.mp4', focusX: 0.5, focusY: 0.5, focusAuto: true },
      { path: 'C:/a/0002.mp4', rel: 'shots/0002.mp4', fileName: '0002.mp4', focusX: 0.3, focusY: 0.5, focusAuto: false },
      { path: 'C:/a/0003.mp4', rel: null, fileName: '0003.mp4', focusX: 0.6, focusY: 0.5, focusAuto: false },
      { path: 'C:/a/0004.mp4', rel: null, fileName: '0004.mp4', focusX: 0.4, focusY: 0.5, focusAuto: false },
    ],
    plan: {
      scenes: [
        { imageIndex: 0, imageIndexB: null, start: 0, end: 1.2, effect: 'zoom-in', intensity: 0.1, sourceStart: 0, camera: null, transitionIn: 'cut' },
        {
          imageIndex: 1,
          imageIndexB: 2,
          start: 1.2,
          end: 3.2,
          effect: 'zoom-in',
          intensity: 0.1,
          sourceStart: 0.4,
          sourceStartB: 1,
          curve: 'linear',
          camera: { from: { scale: 1, x: 30, y: 0 }, to: { scale: 1, x: -30, y: 0 }, source: true, keys: [] },
          transitionIn: 'cut',
        },
        { imageIndex: 3, imageIndexB: null, start: 3.2, end: 4, effect: 'zoom-out', intensity: 0.1, sourceStart: 2, transitionIn: 'cut', transitionOut: 'fade' },
      ],
    },
    transcript: {
      source: 'script',
      words: [
        { text: 'Mano,', start: 0, end: 0.3 },
        { text: 'o', start: 1.25, end: 1.4 },
        { text: 'Yuno', start: 1.5, end: 1.9 },
        { text: 'finalmente', start: 2.2, end: 2.8 },
        { text: 'consegue.', start: 2.9, end: 3.1 },
        { text: 'Fim.', start: 3.3, end: 3.8 },
      ],
      segments: [],
      text: '',
      cutCandidates: [],
    },
    biblioteca: {
      escolhidos: [],
      blocos: [
        { text: 'Mano,', start: 0, end: 1.2, sentence: 0 },
        { text: 'o Yuno finalmente consegue.', start: 1.2, end: 3.2, sentence: 1 },
        { text: 'Fim.', start: 3.2, end: 4, sentence: 2 },
      ],
      porBloco: { '0': ['C:/a/0001.mp4'], '1': ['C:/a/0002.mp4', 'C:/a/0003.mp4'], '2': ['C:/a/0004.mp4'] },
      pesos: { '2': [1] },
      unioes: { '1': [0] },
      cortes: { '1': [2] },
      ativo: 2,
    },
  }
}

const cenas = (p: ArquivoDoProjeto) => p.plan.scenes
const imagem = (p: ArquivoDoProjeto, i: unknown) => p.images[i as number]!

console.log('dividir no segundo, continuando o clipe (com grid e camera livre)')
{
  const p = projeto()
  const { arquivo: n, feito } = dividirCena(p, { cena: 2, em: 2.2 })
  const s = cenas(n)
  ok(cenas(p).length === 3 && p.images.length === 4, 'o original nao muda')
  ok(s.length === 4, `4 cenas (veio ${s.length})`)
  ok(s[1]!['end'] === 2.2 && s[2]!['start'] === 2.2 && s[2]!['end'] === 3.2, 'tempos 1,2-2,2 e 2,2-3,2')
  ok(Math.abs((s[2]!['sourceStart'] as number) - 1.4) < 1e-9 && Math.abs((s[2]!['sourceStartB'] as number) - 2) < 1e-9, 'a 2a parte continua o clipe (0,4+1 e 1+1)')
  ok(n.images.length === 6, `as duas metades ganharam copia (6 imagens, veio ${n.images.length})`)
  ok(s[2]!['imageIndex'] === 3 && s[2]!['imageIndexB'] === 4 && imagem(n, 3)['path'] === 'C:/a/0002.mp4' && imagem(n, 4)['path'] === 'C:/a/0003.mp4', 'copias logo depois da original')
  ok(s[3]!['imageIndex'] === 5 && imagem(n, 5)['path'] === 'C:/a/0004.mp4', 'a cena seguinte andou o indice')
  ok(n.images.every((i) => i['rel'] !== undefined), 'toda imagem com rel')
  const c1 = s[1]!['camera'] as { from: { x: number }; to: { x: number } }
  const c2 = s[2]!['camera'] as { from: { x: number }; to: { x: number } }
  ok(c1.from.x === 30 && c1.to.x === 0 && c2.from.x === 0 && c2.to.x === -30, `camera partida no meio (30 -> 0 | 0 -> -30), veio ${c1.to.x}/${c2.from.x}`)
  ok(s[3]!['transitionOut'] === 'fade', 'a saida do video continua no ultimo bloco')
  const b = n['biblioteca'] as { blocos: { text: string; start: number; end: number }[]; porBloco: Record<string, string[]>; pesos: Record<string, number[]>; unioes: Record<string, number[]>; cortes: Record<string, number[]>; ativo: number }
  ok(b.blocos.length === 4 && b.blocos[1]!.text === 'o Yuno' && b.blocos[2]!.text === 'finalmente consegue.' && b.blocos[2]!.start === 2.2, 'o trecho da aba Cenas dividiu pelas palavras')
  ok(b.porBloco['3']![0] === 'C:/a/0004.mp4' && b.porBloco['2']!.length === 2 && b.pesos['3']![0] === 1 && b.unioes['2']![0] === 0 && b.ativo === 3, 'porBloco/pesos/unioes/ativo andaram')
  ok(b.cortes['1'] === undefined, 'a fronteira puxada do trecho dividido morre')
  ok(/cena 2 dividida em 2.20/.test(feito), feito)
}

console.log('dividir na palavra, com outro clipe')
{
  const { arquivo: n, avisos } = dividirCena(projeto(), { cena: 2, em: 'FINALMENTE', clipe: 'C:/b/0099.mp4', entrada: 0.7, focoX: 0.2 })
  const s = cenas(n)
  ok(s[2]!['start'] === 2.2 && s[2]!['sourceStart'] === 0.7, 'corta no comeco da palavra, entrada pedida')
  const i = imagem(n, s[2]!['imageIndex'])
  ok(i['path'] === 'C:/b/0099.mp4' && i['rel'] === null && i['fileName'] === '0099.mp4' && i['focusX'] === 0.2, 'imagem nova com rel null e foco')
  ok(s[2]!['imageIndexB'] === null && s[2]!['camera'] === null && avisos.length === 1, 'clipe novo sai sem grid e sem camera (com aviso)')
  ok(n.images.length === 5, `so uma copia (5 imagens, veio ${n.images.length})`)
  const b = n['biblioteca'] as { porBloco: Record<string, string[]>; unioes: Record<string, number[]> }
  ok(b.porBloco['2']!.join() === 'C:/b/0099.mp4' && b.unioes['2'] === undefined, 'o trecho novo aponta para o clipe novo')
  const { arquivo: m } = dividirCena(projeto(), { cena: 1, em: 0.6 })
  ok(Math.abs((cenas(m)[1]!['sourceStart'] as number) - 0.6) < 1e-9 && cenas(m)[1]!['imageIndex'] === 1 && cenas(m)[2]!['imageIndex'] === 2, 'cena sem grid: uma copia so')
}

console.log('erros')
{
  const erros: string[] = []
  for (const pedido of [
    { cena: 9, em: 1 },
    { cena: 2, em: 0.5 },
    { cena: 2, em: 'Mano' },
    { cena: 2, em: 'Fim' },
  ])
    try {
      dividirCena(projeto(), pedido)
    } catch (e) {
      erros.push(String(e))
    }
  ok(erros.length === 4, `4 pedidos errados recusados (${erros.length}): ${erros.map((e) => e.slice(7, 50)).join(' | ')}`)
  // Sem aba Cenas um por cena: so a timeline divide, com aviso.
  const p = projeto()
  ;(p['biblioteca'] as { blocos: unknown[] }).blocos.pop()
  const r = dividirCena(p, { cena: 1, em: 0.5 })
  ok(r.avisos.some((a) => /trecho por cena/.test(a)) && (r.arquivo['biblioteca'] as { blocos: unknown[] }).blocos.length === 2, 'trechos que nao batem 1:1 ficam como estavam')
}

// O projeto real do Black Clover (o que corrompeu na mao em 28/11), se existir neste PC: so leitura.
const REAL = 'G:/tmp-medida/bc09/antes-split2.dangai'
if (existsSync(REAL)) {
  console.log('projeto real')
  const p = JSON.parse(readFileSync(REAL, 'utf8')) as ArquivoDoProjeto
  const antes = projectFileSchema.safeParse(p)
  ok(antes.success, 'o original passa no esquema')
  const { arquivo: n } = dividirCena(p, { cena: 2, em: 1.1 })
  const v = projectFileSchema.safeParse(n)
  ok(v.success, v.success ? 'dividido passa no projectFileSchema' : JSON.stringify(v.error.issues.slice(0, 3)))
  const { arquivo: m } = dividirCena(n, { cena: 50, em: (cenas(n)[49]!['start'] as number) + 0.7, clipe: 'C:/x/0001.mp4' })
  const v2 = projectFileSchema.safeParse(m)
  ok(v2.success && cenas(m).length === cenas(p).length + 2, 'duas divisoes seguidas (uma com clipe novo) passam')
  const b = m['biblioteca'] as { blocos: unknown[] }
  ok(b.blocos.length === cenas(m).length, `aba Cenas com um trecho por cena (${b.blocos.length})`)
}

console.log(falhas ? `\n${falhas} FALHARAM` : '\ntudo ok')
process.exitCode = falhas ? 1 : 0

/**
 * O render nao trava o PC nem espera para sempre (22/12: 24 minutos parado).
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-render-vigiado.ts`.
 *
 * - Chrome morto: o vigia percebe pelo silencio, para o trecho e diz o motivo;
 * - quadro lento, mas vivo, nao e parado;
 * - o espelho das transicoes desenha todo lado que o quadro alcanca, e nenhum a mais;
 * - o MP4 nunca volta aos reflexos do CSS (eram eles: 8 a 24 GB num quadro).
 */
import { readFileSync } from 'node:fs'
import { comVigia, TrechoParado } from '../../electron/services/vigia-do-render'
import { vizinhasDaPose } from '../../shared/espelho'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function oVigia(): Promise<void> {
  let parou = 0
  const curto = { silencioMs: 200, passoMs: 20, parar: () => void parou++ }

  const t0 = Date.now()
  const morto = await comVigia(curto, () => new Promise<void>(() => {})).catch((e: unknown) => e)
  ok('Chrome morto: o vigia desiste', morto instanceof TrechoParado && Date.now() - t0 < 2000)
  ok('e manda parar o trecho uma vez', parou === 1)

  parou = 0
  const lento = await comVigia(curto, async (vivo) => {
    for (let i = 0; i < 6; i++) {
      await espera(80)
      vivo(i + 1)
    }
    return 'pronto'
  }).catch((e: unknown) => e)
  ok('lento, mas desenhando: vai ate o fim', lento === 'pronto' && parou === 0, String(lento))

  parou = 0
  const repetido = await comVigia(curto, async (vivo) => {
    for (let i = 0; i < 40; i++) {
      vivo(Math.min(i, 3))
      await espera(20)
    }
    return 'pronto'
  }).catch((e: unknown) => e)
  ok('progresso repetido, sem quadro novo: parado', repetido instanceof TrechoParado && parou === 1)
  parou = 0

  const erro = await comVigia(curto, () => Promise.reject(new Error('clipe sumiu'))).catch((e: unknown) => e)
  ok('erro de verdade passa como veio', erro instanceof Error && erro.message === 'clipe sumiu')
  await espera(300)
  ok('acabou: o vigia nao dispara depois', parou === 0)
}

// O espelho: para cada pose, o ponto mais longe que o quadro busca tem de ter copia desenhada.
let faltou = 0
let sobrou = 0
let semente = 7
const sorte = (a: number, b: number): number => {
  semente = (semente * 16807) % 2147483647
  return a + ((b - a) * semente) / 2147483647
}
for (let i = 0; i < 20000; i++) {
  const pose = { s: sorte(0.6, 1.8), x: sorte(-60, 60), y: sorte(-60, 60) }
  const r = sorte(0.8, 1.25)
  const folga = sorte(0, 0.2)
  const v = vizinhasDaPose(pose, r, folga, folga)
  for (const [lados, desvio] of [[v.x, pose.x], [v.y, pose.y]] as const) {
    let min = Infinity
    let max = -Infinity
    for (const p of [-0.5 - folga, 0.5 + folga]) {
      for (const amplia of [r ** -0.5, r ** 0.5]) {
        const naCena = (p * amplia - desvio / 100) / pose.s
        min = Math.min(min, naCena)
        max = Math.max(max, naCena)
      }
    }
    if ((min < -0.5 && !lados.includes(-1)) || (max > 0.5 && !lados.includes(1))) faltou++
    if ((min >= -0.499 && lados.includes(-1)) || (max <= 0.499 && lados.includes(1))) sobrou++
  }
}
ok('nenhuma borda descoberta em 20 mil poses', faltou === 0, `${faltou}`)
ok('nem copia desenhada a toa', sobrou === 0, `${sobrou}`)
ok('cena parada: so ela', JSON.stringify(vizinhasDaPose({ s: 1, x: 0, y: 0 }, 1, 0, 0)) === '{"x":[0],"y":[0]}')

const fonte = readFileSync(new URL('../../src/remotion/Transition.tsx', import.meta.url), 'utf8')
const doEspelho = fonte.slice(fonte.indexOf('function Espelho('))
ok('no MP4 o espelho sai antes de chegar nos reflexos do CSS', doEspelho.indexOf('isRendering') > 0 && doEspelho.indexOf('isRendering') < doEspelho.indexOf('WebkitBoxReflect'))
ok('nao ha outro reflexo do CSS nas transicoes', fonte.split('WebkitBoxReflect').length === 2)

void oVigia().then(() => {
  if (falhas > 0) {
    console.log(`\n${falhas} falha(s)`)
    process.exit(1)
  }
  console.log('\ntudo certo')
})

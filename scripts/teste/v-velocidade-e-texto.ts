/**
 * (2.21) A VELOCIDADE do bloco e o TEXTO LIVRE.
 *
 * - um bloco em 0,5x gasta metade do clipe por segundo: um clipe de 2 s cobre
 *   4 s de video antes de congelar; em 2x, so 1 s;
 * - a velocidade chega ao render (playbackRate) e 1x continua 1x;
 * - `segundosDoClipe` e a mesma conta que o dividir e o inverter usam;
 * - o "digitando" e o "palavras" mostram o texto aos poucos e acabam inteiros.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-velocidade-e-texto.ts`.
 */
import { toRenderProps } from '../../shared/plan.ts'
import { segundosDoClipe, velocidadeDa, VIDEO_FPS, type ImageAsset, type ScenePlan } from '../../shared/contract.ts'
import { letrasVisiveis } from '../../shared/texto.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}

const clipe = {
  id: 'v', path: 'v.mp4', fileName: 'v.mp4', url: 'u', urlSource: null, width: 1920, height: 1080,
  thumbnail: '', focusX: 0.5, focusY: 0.5, focusAuto: false, kind: 'video', durationSec: 2,
} as unknown as ImageAsset

function cena(velocidade?: number) {
  const plan = {
    scenes: [{
      imageIndex: 0, imageIndexB: null, start: 0, end: 6, effect: 'nenhum', intensity: 0.1,
      effectB: null, intensityB: null, curve: 'linear', sourceStart: 0, sourceStartB: 0, curvePoints: null,
      camera: null, rotation: 0, transitionIn: 'cut', ...(velocidade !== undefined ? { velocidade } : {}),
    }],
  } as unknown as ScenePlan
  return toRenderProps(plan, [clipe], [], null, undefined, undefined, 6, {}, 'short', []).scenes[0]!
}

// A 1x o motor ja guarda um quadro de folga no fim do clipe (o ultimo nem
// sempre decodifica); as outras velocidades seguem a mesma conta.
const base = cena().sourceDurationInFrames ?? 0
{
  const s = cena()
  ok('sem velocidade: 1x', s.velocidade === 1, `${s.velocidade}`)
  ok('1x: clipe de 2 s cobre ~2 s', Math.abs(base - 2 * VIDEO_FPS) <= 1, `${base}`)
}
{
  const s = cena(0.5)
  ok('0,5x chega ao render', s.velocidade === 0.5, `${s.velocidade}`)
  ok('0,5x: clipe de 2 s cobre ~4 s', s.sourceDurationInFrames === base * 2, `${s.sourceDurationInFrames}`)
}
{
  const s = cena(2)
  ok('2x: clipe de 2 s cobre ~1 s', s.sourceDurationInFrames === Math.floor(base / 2), `${s.sourceDurationInFrames}`)
}
{
  const s = cena(0.25)
  // 2 s de clipe a 0,25x = 8 s, mais que o bloco de 6 s: nao congela.
  ok('0,25x: bloco de 6 s nao congela', s.sourceDurationInFrames === null, `${s.sourceDurationInFrames}`)
}

ok('velocidadeDa sem campo = 1', velocidadeDa({}) === 1)
ok('velocidadeDa presa em 4', velocidadeDa({ velocidade: 9 }) === 4)
ok('velocidadeDa presa em 0,25', velocidadeDa({ velocidade: 0.01 }) === 0.25)
ok('segundosDoClipe 3 s a 0,5x = 1,5 s', segundosDoClipe({ velocidade: 0.5 }, 3) === 1.5)
ok('segundosDoClipe 3 s a 2x = 6 s', segundosDoClipe({ velocidade: 2 }, 3) === 6)

// O texto que aparece aos poucos.
{
  const t = { conteudo: 'O plano da Gothel', animacao: 'digitar' as const }
  ok('digitando: no 1o quadro, 1 letra', letrasVisiveis(t, 0) === 1)
  ok('digitando: termina inteiro', letrasVisiveis(t, 10) === t.conteudo.length)
  const p = { conteudo: 'O plano da Gothel', animacao: 'palavras' as const }
  ok('palavras: no 1o quadro, so "O"', letrasVisiveis(p, 0) === 1)
  ok('palavras: depois, "O plano"', letrasVisiveis(p, 0.25) === 'O plano'.length)
  ok('palavras: termina inteiro', letrasVisiveis(p, 10) === p.conteudo.length)
  ok('nenhuma: inteiro de cara', letrasVisiveis({ conteudo: 'abc', animacao: 'nenhuma' }, 0) === 3)
}

console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)

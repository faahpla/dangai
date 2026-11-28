/**
 * [claude] O movimento por plano sem app:
 *
 * - a conta (mediana da diferenca media entre quadros vizinhos) e o cinza com os pesos do cv2;
 * - com um clipe de verdade (gerado pelo ffmpeg: quadro parado x ruido), parado ~0 e animado alto;
 * - o cache: segunda medida nao roda o ffmpeg, grava em JSON na pasta pedida, arquivo
 *   mudado = outra chave;
 * - com o Black Clover E09 deste PC (se existir): a escala do ranking-animacao.py
 *   (0293 muito animado > 25, 0351 parado < 1).
 *
 * npx esbuild modulos/claude/teste/v-movimento.ts --bundle --platform=node --packages=external \
 *   --tsconfig=tsconfig.node.json --outfile=modulos/claude/teste/_v-movimento.cjs && node modulos/claude/teste/_v-movimento.cjs
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ffmpegPath } from '../../../electron/services/ffmpeg-path'
import { CacheDeMovimento, cinza, medirMovimento, movimentoDosQuadros } from '../electron/movimento'

let falhas = 0
function ok(cond: unknown, msg: string): void {
  if (cond) console.log('  ok', msg)
  else {
    falhas++
    console.log('  FALHOU', msg)
  }
}

void (async () => {
  console.log('a conta')
  {
    const px = 4
    const q = (v: number[]): number[] => v
    // 4 quadros 2x2: diferencas 10, 20, 30 -> mediana 20.
    const b = Buffer.from([...q([0, 0, 0, 0]), ...q([10, 10, 10, 10]), ...q([30, 30, 30, 30]), ...q([60, 60, 60, 60])])
    ok(movimentoDosQuadros(b, 2, 2) === 20, `mediana das diferencas = 20 (veio ${movimentoDosQuadros(b, 2, 2)})`)
    ok(movimentoDosQuadros(Buffer.alloc(px), 2, 2) === null, 'um quadro so = null')
    ok(cinza(Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255])).join() === '76,150,29', 'cinza com os pesos do cv2')
  }

  const pasta = mkdtempSync(join(tmpdir(), 'v-movimento-'))
  try {
    console.log('clipes gerados')
    const parado = join(pasta, 'parado.mp4')
    const ruido = join(pasta, 'ruido.mp4')
    spawnSync(ffmpegPath, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=320x180:d=1:r=24', '-pix_fmt', 'yuv420p', parado])
    spawnSync(ffmpegPath, ['-v', 'error', '-f', 'lavfi', '-i', 'nullsrc=s=320x180:d=1:r=24,geq=random(1)*255:128:128', '-pix_fmt', 'yuv420p', ruido])
    const mp = await medirMovimento(parado)
    const mr = await medirMovimento(ruido)
    ok(mp !== null && mp < 1, `parado ~0 (${mp})`)
    ok(mr !== null && mr > 25, `ruido muito animado (${mr})`)
    const trecho = await medirMovimento(ruido, 0.2, 0.5)
    ok(trecho !== null && trecho > 25, `trecho do clipe (${trecho})`)

    console.log('cache')
    const cache = CacheDeMovimento.na(pasta)
    const a = await cache.medir([{ caminho: parado }, { caminho: ruido }, { caminho: join(pasta, 'nao-existe.mp4') }])
    ok(a[0] === mp && a[1] === mr && a[2] === null, 'mede o que falta; arquivo que nao existe = null')
    cache.gravar()
    const salvo = JSON.parse(readFileSync(join(pasta, 'movimento.json'), 'utf8')) as Record<string, { v: number }>
    ok(Object.keys(salvo).length === 2 && Object.values(salvo).some((e) => e.v === mr), 'gravou o JSON na pasta pedida')
    const outro = CacheDeMovimento.na(pasta)
    const t0 = Date.now()
    const b = await outro.medir([{ caminho: ruido }, { caminho: parado }])
    ok(b[0] === mr && b[1] === mp && Date.now() - t0 < 50, `segunda vez vem do cache (${Date.now() - t0} ms)`)
    const c = await outro.medir([{ caminho: ruido, de: 0.2, dur: 0.5 }])
    ok(c[0] === trecho, 'trecho tem chave propria')

    const EP = 'G:/App Corte Cenas/Output/Black Clover/S02E09/shots'
    if (existsSync(`${EP}/0293.mp4`)) {
      console.log('Black Clover E09 (so leitura)')
      const [golpe, quieto] = await outro.medir([{ caminho: `${EP}/0293.mp4` }, { caminho: `${EP}/0351.mp4` }])
      ok(golpe !== null && golpe > 25 && Math.abs(golpe - 56.8) < 3, `0293 (golpe largo) ~56,8 do ranking-animacao.py (${golpe})`)
      ok(quieto !== null && quieto < 1, `0351 parado (${quieto})`)
      ok(!existsSync(`${EP}/movimento.json`) && !existsSync(`${EP}/../movimento.json`), 'nada gravado na Biblioteca')
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
  console.log(falhas ? `\n${falhas} FALHARAM` : '\ntudo ok')
  process.exitCode = falhas ? 1 : 0
})()

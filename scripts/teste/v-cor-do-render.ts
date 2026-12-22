/**
 * A cor do MP4: o JPEG do render entra na conta certa (ver electron/services/cor-do-render.ts).
 * Se uma versao nova do Remotion mudar o filtro dele, o conserto deixaria de pegar em
 * silencio -- por isso o teste le o codigo instalado.
 */
import { readFileSync } from 'node:fs'
import { corCerta, FILTRO_CERTO, FILTRO_DO_REMOTION } from '../../electron/services/cor-do-render'

let falhas = 0
const ok = (nome: string, passou: boolean): void => {
  console.log(`${passou ? 'ok   ' : 'FALHA'} ${nome}`)
  if (!passou) falhas++
}

const args = ['-r', '24', '-vf', FILTRO_DO_REMOTION, '-crf', '18', 'saida.mp4']
const novo = corCerta({ args })
ok('troca so o filtro de cor', novo[3] === FILTRO_CERTO && novo.filter((a, i) => a !== args[i]).length === 1)
ok('sem o filtro (montagem ja codificada) o comando fica igual', corCerta({ args: ['-c:v', 'copy'] }).join(' ') === '-c:v copy')

const doRemotion = readFileSync('node_modules/@remotion/renderer/dist/ffmpeg-args.js', 'utf8')
ok('o Remotion instalado ainda usa o filtro que a gente troca', doRemotion.includes(`'${FILTRO_DO_REMOTION}'`))

const render = readFileSync('electron/services/render.ts', 'utf8')
ok('o render usa o conserto', render.includes('ffmpegOverride: corCerta') && render.includes("imageFormat: 'jpeg'"))

if (falhas > 0) process.exit(1)

// O upscale pula a fonte que ja e mais nitida que o video final (clipe 4K)
// e recorta sempre em medida par (impar saia torto, em diagonal).
import { execFileSync } from 'node:child_process'
import ffmpegEstatico from 'ffmpeg-static'
import { definirFormato } from '../../electron/services/formato'
import { fonteJaNitida, janelaDaFonte, janelaPar } from '../../electron/services/upscale'

let falhas = 0
const confere = (ok: boolean, msg: string): void => {
  console.log((ok ? 'ok   ' : 'FALHA ') + msg)
  if (!ok) falhas++
}

definirFormato('short')
confere(fonteJaNitida(3840, 2160), 'short: 4K ja e nitido (janela 1215x2160)')
confere(!fonteJaNitida(2560, 1440), 'short: 1440p ainda melhora (janela 810x1440)')
confere(!fonteJaNitida(1920, 1080), 'short: 1080p ainda melhora (janela 608x1080)')
confere(!fonteJaNitida(0, 0), 'sem medidas: melhora como antes')
definirFormato('long')
confere(fonteJaNitida(3840, 2160), 'long: 4K ja e nitido')
confere(!fonteJaNitida(1920, 1080), 'long: 1080p (do tamanho do video) ainda melhora, como antes')
confere(!fonteJaNitida(1080, 1920), 'short: clipe 1080x1920 (do tamanho do video) ainda melhora, como antes')
definirFormato('short')

definirFormato('short')
const quatroK = janelaDaFonte(3840, 2160, 0.5, 0.5)
confere(quatroK.width === 1215, 'a janela do 4K no short tem largura impar (1215): o caso do video torto')
const par = janelaPar(quatroK)
confere(par.width === 1214 && par.height === 2160 && par.left === quatroK.left, 'janelaPar: 1214x2160, mesmo canto')
const p720 = janelaPar(janelaDaFonte(1280, 720, 0.3, 0.5))
confere(p720.width % 2 === 0 && p720.height % 2 === 0, '720p: tambem sai par')

/*
 * Prova com o ffmpeg de verdade: um clipe yuv420p de cada tamanho, recortado
 * na janela par, entrega EXATAMENTE largura x altura x 3 bytes por quadro --
 * a conta que o upscale faz para separar um quadro do outro. Com a janela
 * impar, faltava uma coluna e a imagem saia em diagonal (4K e baixa qualidade).
 */
for (const [w, h] of [[3840, 2160], [2560, 1440], [1920, 1080], [1280, 720], [854, 480], [640, 360], [480, 360], [426, 240]] as const) {
  for (const foco of [0, 0.37, 1]) {
    const j = janelaPar(janelaDaFonte(w, h, foco, 0.5))
    const bytes = execFileSync(ffmpegEstatico as unknown as string, [
      '-v', 'error', '-f', 'lavfi', '-i', `testsrc=size=${w}x${h}:rate=1,format=yuv420p`, '-frames:v', '1',
      '-vf', `crop=${j.width}:${j.height}:${j.left}:${j.top}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ], { maxBuffer: 64 * 1024 * 1024 }).length
    if (bytes !== j.width * j.height * 3) confere(false, `${w}x${h} foco ${foco}: ${bytes} bytes, esperado ${j.width * j.height * 3}`)
  }
  confere(true, `${w}x${h}: o recorte do ffmpeg tem o tamanho que o upscale le`)
}

if (falhas) process.exit(1)

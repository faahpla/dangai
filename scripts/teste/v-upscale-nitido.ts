// O upscale pula a fonte que ja e mais nitida que o video final (clipe 4K)
// e recorta sempre em medida par (impar saia torto, em diagonal).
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

if (falhas) process.exit(1)

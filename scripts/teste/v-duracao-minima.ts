/** (2.33) O aviso dos 61 segundos: a conta da velocidade e quem fica de fora. */
import { avisoDaVelocidade, avisoDeVideoCurto, MINIMO_DO_SHORT_SEC } from '../../shared/duracao-minima'
import { GRUPOS_DE_AVISO, preflight } from '../../shared/preflight'

let falhas = 0
const confere = (nome: string, ok: boolean, extra = ''): void => {
  console.log(`${ok ? 'ok  ' : 'ERRO'} ${nome}${ok ? '' : `  ${extra}`}`)
  if (!ok) falhas++
}

confere('66 s a 110% = 60 s: avisa, e diz ate onde da', avisoDaVelocidade(66, 110, 'short')?.curto === 'Vai ficar com 60,0 s. Dá para ir até 108%', avisoDaVelocidade(66, 110, 'short')?.curto)
confere('na velocidade que ele sugere o aviso some', avisoDaVelocidade(66, 108, 'short') === null)
confere('exatamente 61 s passa', avisoDaVelocidade(61, 100, 'short') === null && avisoDeVideoCurto(61, 'short') === null)
confere('58 s a 100%: diz quanto falta falar', /Faltam 3,0 s de fala/.test(avisoDaVelocidade(58, 100, 'short')?.curto ?? ''), avisoDaVelocidade(58, 100, 'short')?.curto)
confere('video deitado nao tem minimo', avisoDaVelocidade(20, 120, 'long') === null && avisoDeVideoCurto(20, 'long') === null)
let erradas = 0
for (let d = 61; d < 90; d += 0.37)
  for (const v of [105, 110, 115, 120, 137.5]) {
    const m = /até (\d+)%/.exec(avisoDaVelocidade(d, v, 'short')?.curto ?? '')
    if ((d * 100) / v < MINIMO_DO_SHORT_SEC !== (m !== null)) erradas++
    if (m && ((d * 100) / +m[1]! < MINIMO_DO_SHORT_SEC - 1e-6 || (d * 100) / (+m[1]! + 1) >= MINIMO_DO_SHORT_SEC)) erradas++
  }
confere('a velocidade sugerida e sempre a maior que ainda passa', erradas === 0, String(erradas))

const plano = (ate: number): never => ({ scenes: [{ imageIndex: 0, start: 0, end: ate }] }) as never
const lista = (dur: number, formato: 'short' | 'long'): string[] =>
  preflight({ plan: plano(dur), images: [], captions: [], captionsEnabled: true, durationSec: dur, formato }).map((a) => a.tipo)
confere('entra na lista antes do render', lista(59, 'short').includes('video-curto') && GRUPOS_DE_AVISO['video-curto'].importante)
confere('e so quando e o caso', !lista(64, 'short').includes('video-curto') && !lista(59, 'long').includes('video-curto'))

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)

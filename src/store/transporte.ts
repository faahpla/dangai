import { VIDEO_FPS } from '@shared/contract'
import { useProject } from './project'

/**
 * O TRANSPORTE: andar a agulha por quadro, por corte, ate o comeco e o fim.
 * Um lugar so para o teclado (App) e os botoes da barra do visor -- os dois
 * fazem exatamente a mesma coisa.
 */
export type PassoDoTransporte =
  | 'quadroAnterior'
  | 'quadroSeguinte'
  | 'corteAnterior'
  | 'corteSeguinte'
  | 'inicio'
  | 'fim'
  | 'marcadorAnterior'
  | 'marcadorSeguinte'

export function andar(passo: PassoDoTransporte): void {
  const store = useProject.getState()
  const scenes = store.plan?.scenes ?? []
  const irPara = (t: number): void => {
    store.setPlayhead(Math.max(0, t))
    const sob = scenes.findIndex((c) => t >= c.start && t < c.end)
    if (sob !== -1) store.selectScene(sob)
  }
  switch (passo) {
    case 'quadroAnterior':
      store.setPlayhead(Math.max(0, Math.round(store.playhead * VIDEO_FPS) - 1) / VIDEO_FPS)
      break
    case 'quadroSeguinte':
      store.setPlayhead((Math.round(store.playhead * VIDEO_FPS) + 1) / VIDEO_FPS)
      break
    case 'corteAnterior': {
      // Um pouco de folga: parado EM um corte, o anterior e o de antes dele.
      const antes = scenes.map((c) => c.start).filter((t) => t < store.playhead - 0.01)
      irPara(antes.length > 0 ? antes[antes.length - 1]! : 0)
      break
    }
    case 'corteSeguinte': {
      const depois = scenes.map((c) => c.start).find((t) => t > store.playhead + 0.01)
      irPara(depois ?? scenes[scenes.length - 1]?.end ?? store.playhead)
      break
    }
    case 'inicio':
      irPara(0)
      break
    case 'fim':
      store.setPlayhead(scenes[scenes.length - 1]?.end ?? store.audio?.durationSec ?? 0)
      break
    /*
     * (2.21) ENTRE OS MARCADORES: so a agulha anda -- o bloco e o clipe
     * escolhidos continuam escolhidos (o marcador e lembrete, nao selecao).
     */
    case 'marcadorAnterior': {
      const antes = store.marcadores.filter((m) => m.at < store.playhead - 0.01)
      const alvo = antes[antes.length - 1]
      if (alvo) store.setPlayhead(alvo.at)
      break
    }
    case 'marcadorSeguinte': {
      const alvo = store.marcadores.find((m) => m.at > store.playhead + 0.01)
      if (alvo) store.setPlayhead(alvo.at)
      break
    }
  }
}

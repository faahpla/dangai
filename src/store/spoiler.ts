import { tocaDaSobreposicao, type SobreposicaoSalva } from '@shared/contract'
import { instanteDaTroca } from '@shared/dinamica'
import { novaSemente } from '@shared/estilo-do-motion'
import { INFO_DO_MODELO, novoMotion, type MotionDoClipe } from '@shared/motion'
import { ALERTA_SEC, alertaEmSegundos, alturaComRosto, BATE_SEC, capituloDaFala, escreverCapitulo } from '@shared/spoiler'
import type { SomPronto } from '@shared/texto'
import { avisar } from './aviso'
import { clipeSemArquivo, rostoEm } from './motion'
import { useProject } from './project'
import { porSomNoTexto } from './texto-na-palavra'
import { fecharPassoAgora } from './undo'

/**
 * (2.32) O ALERTA DE SPOILER no projeto: na agulha o video vira manga, com o som
 * na pancada da letra. A conta em shared/spoiler.ts, o desenho em
 * src/remotion/Spoiler.tsx.
 */

const CHAVE = 'dangai.spoiler.jeito'
type Jeito = Partial<Pick<MotionDoClipe, 'titulo' | 'apoio' | 'corDeDestaque'>>
/** A palavra, o "do manga" e a cor que ele escolheu valem para os proximos alertas do canal. */
function jeitoDoSpoiler(): Jeito {
  try {
    const j: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '{}')
    if (!j || typeof j !== 'object') return {}
    const de = j as Record<string, unknown>
    return {
      ...(typeof de['titulo'] === 'string' && de['titulo'].trim() ? { titulo: de['titulo'] } : {}),
      ...(typeof de['apoio'] === 'string' ? { apoio: de['apoio'] } : {}),
      ...(typeof de['corDeDestaque'] === 'string' && /^#[0-9a-fA-F]{6}$/.test(de['corDeDestaque']) ? { corDeDestaque: de['corDeDestaque'] } : {}),
    }
  } catch {
    return {}
  }
}
function lembrar(patch: Jeito): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...jeitoDoSpoiler(), ...patch }))
  } catch {
    /* vale so neste */
  }
}

export const ehSpoiler = (o: Pick<SobreposicaoSalva, 'motion'>): boolean => o.motion?.modelo === 'spoiler'
export const nomeDoSpoiler = (m: Pick<MotionDoClipe, 'titulo' | 'extra'>): string => `Alerta: ${m.titulo.trim() || 'SPOILER'}${m.extra.trim() ? ` ${m.extra.trim()}` : ''}`

const fimDoVideo = (): number => useProject.getState().audio?.durationSec ?? 0
/** Ate onde o selo deste alerta pode ir: o proximo alerta, ou o fim do video. */
export function fimDoSelo(id: string, at: number): number {
  return Math.min(fimDoVideo(), ...useProject.getState().sobreposicoes.filter((o) => o.id !== id && ehSpoiler(o) && o.at > at).map((o) => o.at))
}

export interface PedidoDoSpoiler {
  /** Sem isto: na agulha. */
  em?: number
  /** Sem isto: o capitulo que ele cita por ali, ou nenhum. */
  capitulo?: string
  /** O selo fica no canto ate este segundo. Sem isto: so o alerta. */
  ate?: number
  som?: SomPronto | null
}

/** Poe o alerta na agulha (no corte ou na palavra mais perto). Um passo de Ctrl+Z. Devolve o id do clipe. */
export async function porSpoiler({ em, capitulo, ate, som = 'impacto' }: PedidoDoSpoiler = {}): Promise<string | null> {
  const s = useProject.getState()
  if (!s.audio || !s.plan) return null
  const palavras = s.transcript?.words ?? []
  const at = instanteDaTroca(em ?? s.playhead, s.plan.scenes.map((c) => c.start), palavras)
  const aqui = s.sobreposicoes.find((o) => ehSpoiler(o) && at >= o.at - 0.05 && at < o.at + alertaEmSegundos(tocaDaSobreposicao(o)))
  if (aqui) {
    s.selecionarClipe({ tipo: 'video', id: aqui.id })
    avisar('Já tem um alerta aqui: ele está escolhido.')
    return aqui.id
  }
  const cabe = fimDoVideo() - at
  if (cabe < 1.2) {
    avisar('Não cabe um alerta tão perto do fim do vídeo.')
    return null
  }
  fecharPassoAgora()
  const n = capitulo === undefined ? capituloDaFala(palavras, at) : null
  const motion: MotionDoClipe = { ...novoMotion('spoiler'), ...jeitoDoSpoiler(), extra: capitulo !== undefined ? escreverCapitulo(capitulo) : n !== null ? escreverCapitulo(n) : '', semente: novaSemente() }
  const dur = Math.min(cabe, ALERTA_SEC)
  const toca = ate !== undefined && ate > at + dur ? Math.min(ate, fimDoSelo('', at)) - at : dur
  const cruzam = s.sobreposicoes.filter((o) => o.at < at + toca - 1e-3 && o.at + tocaDaSobreposicao(o) > at + 1e-3)
  const nova = clipeSemArquivo('spoiler', {
    fileName: nomeDoSpoiler(motion),
    tipo: 'motion',
    // Por cima do que ja houver ali: o manga e o video inteiro, com os clipes dele junto.
    faixa: cruzam.reduce((m, o) => Math.max(m, o.faixa + 1), 0),
    at,
    usarSec: toca,
    motion,
    semLegenda: true,
    y: s.rosto ? alturaComRosto(rostoEm(Math.min(at + dur / 2, fimDoVideo() - 0.01)), s.rosto.divisao) : INFO_DO_MODELO.spoiler.y.vertical,
  })
  useProject.setState((x) => ({ sobreposicoes: [...x.sobreposicoes, nova], clipeSelecionado: { tipo: 'video', id: nova.id }, outrosClipes: [], captionsOpen: false, binsOpen: false, projectDirty: true }))
  if (som) await porSomNoTexto(nova.id, som, BATE_SEC)
  fecharPassoAgora()
  return nova.id
}

export function mudarSpoiler(id: string, patch: Partial<Pick<MotionDoClipe, 'titulo' | 'apoio' | 'extra' | 'corDeDestaque'>>): void {
  const s = useProject.getState()
  const o = s.sobreposicoes.find((x) => x.id === id)
  if (!o?.motion) return
  const motion = { ...o.motion, ...patch }
  s.ajustarSobreposicao(id, { motion, fileName: nomeDoSpoiler(motion) })
  const { extra: _capitulo, ...jeito } = patch
  if (Object.keys(jeito).length > 0) lembrar(jeito)
}

/** Liga ou tira o selo: o clipe estica ate o fim do assunto (ou do video), ou volta ao tamanho do alerta. */
export function selarSpoiler(id: string, ate: number | null): void {
  const s = useProject.getState()
  const o = s.sobreposicoes.find((x) => x.id === id)
  if (!o) return
  const fim = fimDoSelo(id, o.at)
  s.ajustarSobreposicao(id, { usarSec: ate === null ? Math.min(ALERTA_SEC, fim - o.at) : Math.max(ALERTA_SEC, Math.min(ate, fim) - o.at) })
}

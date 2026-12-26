import { useEffect, useState } from 'react'
import { Player, Thumbnail } from '@remotion/player'
import { AbsoluteFill, Img, Sequence } from 'remotion'
import { framesDaTransicao, resolverTransicao, VIDEO_FPS, type AjusteDaTransicao, type Transition } from '@shared/contract'
import { Transicionada, type Ponta } from '@/remotion/Transition'

/**
 * A TRANSICAO EM MINIATURA (2.32), com as duas cenas do corte escolhido. "Arruma
 * a preview dessas transicoes que ta bem feio": parada, ela mostrava um quadro do
 * MEIO do movimento, so borrao. Agora, parada, as duas cenas nitidas no arranjo
 * que explica o gesto; com o mouse em cima, a transicao DE VERDADE -- o mesmo
 * desenho do video, com a duracao e o ajuste que estao no corte.
 */

const LARGO = 480
const ALTO = 270
/** Quantos quadros cada cena fica parada antes e depois da passagem. */
const SEGURA = 9

interface Cenas {
  tipo: Transition
  ajuste: AjusteDaTransicao | undefined
  de: string
  para: string
}

const cheia: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' }

/** As duas cenas e a passagem entre elas, montadas como no Video.tsx. */
function Passagem({ tipo, ajuste, de, para }: Cenas) {
  const frames = framesDaTransicao(tipo, ajuste)
  const ponta: Ponta = { ...resolverTransicao(tipo, ajuste, frames), borda: false }
  const dura = SEGURA + frames
  // No papel e a velha que se rasga por cima da nova.
  const rasga = tipo === 'papel'
  return (
    <AbsoluteFill style={{ backgroundColor: '#000', isolation: 'isolate' }}>
      <Sequence durationInFrames={dura} style={{ zIndex: rasga ? 1 : 0 }}>
        <Transicionada entrada={null} saida={ponta} duracao={dura}>
          <Img src={de} style={cheia} />
        </Transicionada>
      </Sequence>
      <Sequence from={SEGURA} durationInFrames={dura} style={{ zIndex: rasga ? 0 : 1 }}>
        <Transicionada entrada={ponta} saida={null} duracao={dura}>
          <Img src={para} style={cheia} />
        </Transicionada>
      </Sequence>
    </AbsoluteFill>
  )
}

/** O instante parado das que so se explicam no proprio desenho (0 a 1 da passagem). */
const PARADA: Partial<Record<Transition, number>> = { papel: 0.8, glitch: 0.45 }

export function MiniaturaDaTransicao({ tipo, ajuste, de, para, tocando }: Cenas & { tocando: boolean }) {
  // O mouse que so passa por cima, a caminho de outro lugar, nao liga nada.
  const [ligada, setLigada] = useState(false)
  useEffect(() => {
    if (!tocando || tipo === 'cut') return setLigada(false)
    const t = setTimeout(() => setLigada(true), 90)
    return () => clearTimeout(t)
  }, [tocando, tipo])

  const frames = framesDaTransicao(tipo, ajuste)
  const comum = { component: Passagem, inputProps: { tipo, ajuste, de, para }, compositionWidth: LARGO, compositionHeight: ALTO, fps: VIDEO_FPS, durationInFrames: frames + SEGURA * 2, style: { width: '100%', height: '100%' } }
  const parada = PARADA[tipo]
  return (
    <>
      {parada !== undefined ? <Thumbnail {...comum} inputProps={{ tipo, ajuste: undefined, de, para }} durationInFrames={framesDaTransicao(tipo, undefined) + SEGURA * 2} frameToDisplay={SEGURA + Math.round(framesDaTransicao(tipo, undefined) * parada)} /> : <Arranjo tipo={tipo} de={de} para={para} />}
      {ligada && (
        <span className="absolute inset-0 block bg-black">
          <Player key={`${tipo}-${frames}`} {...comum} autoPlay loop controls={false} clickToPlay={false} doubleClickToFullscreen={false} spaceKeyToPlayOrPause={false} acknowledgeRemotionLicense />
        </span>
      )}
    </>
  )
}

/** As duas cenas paradas e nitidas: lado a lado para onde o pan corre, uma por cima da outra no desliza, uma dentro da outra no zoom. */
function Arranjo({ tipo, de, para }: { tipo: Transition; de: string; para: string }) {
  const foto = (src: string, estilo: React.CSSProperties = {}): React.ReactNode => <span className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${src}")`, ...estilo }} />
  const recorte = (pontos: string, vao: string, src: string): React.ReactNode => (
    <span className="absolute inset-0" style={{ clipPath: `polygon(${pontos})`, transform: `translate(${vao})` }}>
      {foto(src)}
    </span>
  )
  switch (tipo) {
    case 'cut':
      return (
        <>
          {recorte('0 0, 60% 0, 40% 100%, 0 100%', '-1px, 0', de)}
          {recorte('60% 0, 100% 0, 100% 100%, 40% 100%', '1px, 0', para)}
        </>
      )
    case 'crossfade':
      return (
        <>
          {foto(para)}
          {foto(de, { maskImage: 'linear-gradient(90deg, #000 22%, transparent 78%)' })}
        </>
      )
    case 'light':
      // O clarao entre as duas: no meio de verdade a tela e so luz, e nao se ve cena nenhuma.
      return (
        <>
          {foto(para)}
          {foto(de, { maskImage: 'linear-gradient(90deg, #000 40%, transparent 60%)' })}
          <span className="absolute inset-0 mix-blend-screen" style={{ background: 'radial-gradient(60% 90% at 50% 50%, #ffe6c4 0%, #ffd9a8cc 26%, #ffb86866 52%, transparent 78%)' }} />
          <span className="absolute inset-0 mix-blend-screen" style={{ background: 'linear-gradient(90deg, transparent 43%, #fffaf0 50%, transparent 57%)' }} />
        </>
      )
    case 'zoom-in':
    case 'zoom-out': {
      // Entrando, a nova cresce do meio; saindo, a velha encolhe e a nova aparece em volta.
      const [fora, dentro] = tipo === 'zoom-in' ? [de, para] : [para, de]
      return (
        <>
          {foto(fora, { filter: 'brightness(.42) saturate(.8)' })}
          {[0.84, 0.7].map((s) => (
            <span key={s} className="absolute inset-0 rounded-[6px] border border-white/30" style={{ transform: `translateY(-5%) scale(${s})` }} />
          ))}
          <span className="absolute inset-0 overflow-hidden rounded-[8px] shadow-[0_4px_18px_rgba(0,0,0,.6)] ring-2 ring-white/90" style={{ transform: 'translateY(-5%) scale(.56)' }}>
            {foto(dentro)}
          </span>
        </>
      )
    }
    default: {
      const [eixo, sinal]: ['x' | 'y', 1 | -1] = tipo === 'pan-up' ? ['y', -1] : tipo === 'pan-down' ? ['y', 1] : tipo === 'pan-right' || tipo === 'slide-right' ? ['x', 1] : ['x', -1]
      const desliza = tipo === 'slide-left' || tipo === 'slide-right'
      const em = (p: number): string => (eixo === 'x' ? `translateX(calc(${p}% + ${p > 0 ? 1 : -1}px))` : `translateY(calc(${p}% + ${p > 0 ? 1 : -1}px))`)
      if (desliza) {
        return (
          <>
            {foto(de, { filter: 'brightness(.6)' })}
            <span className="absolute inset-0 shadow-[0_0_22px_rgba(0,0,0,.85)] ring-1 ring-white/70" style={{ transform: em(-sinal * 44) }}>
              {foto(para)}
            </span>
          </>
        )
      }
      return (
        <>
          {foto(de, { transform: em(sinal * 46) })}
          {foto(para, { transform: em(-sinal * 54) })}
        </>
      )
    }
  }
}

import { useEffect, useState } from 'react'
import type { Transition } from '@shared/contract'
import { poseNa } from '@/remotion/Transition'
import { FAIXAS_DO_GLITCH } from '@/remotion/texturas-da-transicao'
import { IconeDaTransicao } from './EditorDeTransicao'

/**
 * A TRANSICAO EM MINIATURA (2.30): as duas cenas do corte escolhido, e o efeito
 * tocando enquanto o mouse esta em cima. O nome "Zoom in" nao diz como ele fica;
 * a mesma conta do video diz.
 */

/** Quanto dura uma volta: segura a primeira, passa, segura a segunda. */
const VOLTA_MS = 1500

export function MiniaturaDaTransicao({ tipo, de, para, tocando }: { tipo: Transition; de: string | null; para: string | null; tocando: boolean }) {
  const [volta, setVolta] = useState(0)
  useEffect(() => {
    if (!tocando || tipo === 'cut') {
      setVolta(0)
      return
    }
    const comeco = performance.now()
    let quadro = 0
    const andar = (): void => {
      setVolta(((performance.now() - comeco) % VOLTA_MS) / VOLTA_MS)
      quadro = requestAnimationFrame(andar)
    }
    quadro = requestAnimationFrame(andar)
    return () => cancelAnimationFrame(quadro)
  }, [tocando, tipo])

  // Parada, mostra um instante que explica o efeito; tocando, a passagem inteira.
  const p = tocando ? Math.min(1, Math.max(0, (volta - 0.15) / 0.6)) : (PARADA[tipo] ?? 0.5)
  if (!de || !para || tipo === 'cut') {
    return (
      <span className="flex h-full w-full items-center justify-center text-ink-3">
        <IconeDaTransicao tipo={tipo} size={15} />
      </span>
    )
  }
  const foto = (src: string, style: React.CSSProperties, chave?: string) => (
    <span key={chave} className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${src}")`, ...style }} />
  )

  if (tipo === 'papel') {
    const abre = Math.max(0, (p - 0.2) / 0.8) ** 2 * 75
    const linha = '62% 0, 55% 20%, 60% 38%, 48% 60%, 52% 78%, 42% 100%'
    const volta2 = '42% 100%, 52% 78%, 48% 60%, 60% 38%, 55% 20%, 62% 0'
    const beira = 'drop-shadow(1.5px 0 0 #fbf9f4) drop-shadow(-1.5px 0 0 #fbf9f4)'
    const metade = (clip: string, x: number, chave: string) => (
      <span key={chave} className="absolute inset-0" style={{ filter: beira, transform: `translateX(${x}%)` }}>
        {foto(de, { clipPath: `polygon(${clip})` })}
      </span>
    )
    return (
      <>
        {foto(para, { filter: `brightness(${0.75 + 0.25 * p})` })}
        {p < 0.08 ? foto(de, {}) : [metade(`0 0, ${linha}, 0 100%`, -abre, 'e'), metade(`100% 0, 100% 100%, ${volta2}`, abre, 'd')]}
      </>
    )
  }

  if (tipo === 'glitch') {
    const forca = Math.sin(Math.PI * p)
    const pose = Math.floor(p * 5)
    return (
      <>
        {foto(de, {})}
        {FAIXAS_DO_GLITCH.map((f, i) => {
          const x = Math.sin(i * 7.3 + pose * 2.1) * 16 * forca
          return foto(p >= f.quando ? para : de, { clipPath: `inset(${f.de * 100}% 0 ${(1 - f.ate) * 100}% 0)`, transform: `translateX(${x}%)` }, String(i))
        })}
        <span className="absolute inset-0 mix-blend-screen" style={{ opacity: 0.5 * forca, background: 'linear-gradient(90deg, #ff2a6d, transparent 40%, transparent 60%, #19f0ff)' }} />
      </>
    )
  }

  const sai = poseNa(tipo, 'sai', p, 0.6)
  const entra = poseNa(tipo, 'entra', p, 0.6)
  const estilo = (q: typeof sai): React.CSSProperties => ({ opacity: q.o, transform: `translate(${q.x}%, ${q.y}%) scale(${q.s})`, filter: q.brilho !== 1 ? `brightness(${q.brilho})` : undefined })
  // Atras das duas, a que chega: no pan a beira nao fica preta (no video ela e espelhada).
  return (
    <>
      {foto(p < 0.5 ? de : para, { filter: 'blur(3px)' })}
      {foto(de, estilo(sai))}
      {foto(para, estilo(entra))}
      {tipo === 'light' && <span className="absolute inset-0 mix-blend-screen" style={{ opacity: Math.min(1, entra.luz), background: '#ffe6c4' }} />}
    </>
  )
}

/** O instante parado que melhor conta cada efeito. */
const PARADA: Partial<Record<Transition, number>> = {
  crossfade: 0.5,
  'zoom-in': 0.45,
  'zoom-out': 0.55,
  papel: 0.72,
  glitch: 0.5,
  light: 0.36,
  'pan-left': 0.42,
  'pan-right': 0.42,
  'pan-up': 0.42,
  'pan-down': 0.42,
  'slide-left': 0.5,
  'slide-right': 0.5,
}

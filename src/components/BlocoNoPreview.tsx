import { useEffect, useRef, useState } from 'react'
import { caixaDoAnime, ehDividido } from '@shared/rosto'
import { proporcaoDoQuadro } from './Framing'
import { useLugarDoBloco } from './RostoEdit'
import { useProject } from '@/store/project'
import { travaDeEixo } from './eixo'

/**
 * (2.22) O BLOCO PELA PROPRIA PREVIA, como no visor do DaVinci: com um bloco
 * escolhido e a agulha dentro dele, a previa grande vira o lugar de enquadrar.
 *
 * - arrastar: a imagem anda com a mao. Onde o arquivo sobra (um 16:9 num video
 *   em pe), anda o enquadramento -- o mesmo retangulo do painel; onde nao sobra
 *   e o zoom do bloco esta acima de 100%, anda o ponto para onde o zoom aponta;
 * - a roda do mouse: o zoom fixo do bloco (100% a 300%), o mesmo do painel;
 * - Shift: anda reto, num lado so (ver ./eixo).
 *
 * Com um clipe da faixa de video escolhido quem manda na previa e a caixa dele
 * (TransformNoPreview); este some. Bloco dividido em dois fica no painel: cada
 * metade tem o proprio enquadramento, e na previa nao ha como saber qual.
 */

const ESCALA_MAX = 3

export function BlocoNoPreview({ quadroRef }: { quadroRef: React.RefObject<HTMLDivElement | null> }) {
  const temClipe = useProject((s) => s.clipeSelecionado !== null)
  const index = useProject((s) => s.selectedScene)
  const scene = useProject((s) => (s.selectedScene !== null ? s.plan?.scenes[s.selectedScene] : undefined))
  const image = useProject((s) => (scene ? s.images[scene.imageIndex] : undefined))
  const ativo = useProject(
    (s) => scene !== undefined && s.playhead >= scene.start - 1e-3 && s.playhead < scene.end,
  )
  const formato = useProject((s) => s.formato)
  const lugar = useLugarDoBloco(index)
  const divisao = useProject((s) => s.rosto?.divisao ?? 0.5)
  const parte = caixaDoAnime(lugar !== null && ehDividido(lugar) ? lugar : 'nenhum', 'nenhum', { divisao })
  const ancora = useRef<HTMLDivElement | null>(null)
  const [arrastando, setArrastando] = useState(false)

  const valido = !temClipe && index !== null && scene !== undefined && image !== undefined && scene.imageIndexB === null && ativo

  // A roda: o zoom do bloco. Ctrl+roda continua sendo o zoom do visor.
  const atual = useRef({ index, escala: scene?.escala ?? 1 })
  atual.current = { index, escala: scene?.escala ?? 1 }
  useEffect(() => {
    const el = ancora.current
    if (!el || !valido) return
    const roda = (e: WheelEvent): void => {
      if (e.ctrlKey) return
      const { index: i, escala } = atual.current
      if (i === null) return
      e.preventDefault()
      const nova = Math.min(ESCALA_MAX, Math.max(1, escala * Math.exp(-e.deltaY * 0.0012)))
      const redonda = nova < 1.01 ? 1 : Math.round(nova * 100) / 100
      if (redonda !== escala) useProject.getState().updateScene(i, { escala: redonda })
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [valido])

  if (!valido || index === null || !scene || !image) return null

  const escala = scene.escala ?? 1
  const rotacao = (((scene.rotation ?? 0) % 360) + 360) % 360
  const deitado = rotacao === 90 || rotacao === 270
  // A camera livre manda no quadro: o enquadramento nao muda nada no video.
  const cameraManda = scene.camera != null && !deitado
  // Dividindo a tela com o rosto dele, a cena so ocupa um pedaco (o resto e do RostoNoPreview).
  const alvo = proporcaoDoQuadro(formato) * (parte.w / parte.h)
  const ratio = image.width / image.height
  const cropWidth = ratio > alvo ? alvo / ratio : 1
  const cropHeight = ratio > alvo ? 1 : ratio / alvo
  const podeEnquadrar = !cameraManda && !deitado && image.inteira !== true
  const sobraX = podeEnquadrar ? 1 - cropWidth : 0
  const sobraY = podeEnquadrar ? 1 - cropHeight : 0

  const pegar = (e: React.PointerEvent): void => {
    if (e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const r = (quadroRef.current ?? ancora.current)?.getBoundingClientRect()
    if (!r) return
    const st = useProject.getState()
    const img0 = st.images.find((m) => m.id === image.id)
    const fx0 = img0?.focusX ?? 0.5
    const fy0 = img0?.focusY ?? 0.5
    const o0 = scene.escalaOrigem ?? { x: 0.5, y: 0.5 }
    const x0 = e.clientX
    const y0 = e.clientY
    // O flip e por fora de tudo; o giro de 180 vira o enquadramento.
    const flip = scene.espelhar ? -1 : 1
    const vira = rotacao === 180 ? -1 : 1
    const trava = travaDeEixo()
    const preso = (v: number): number => Math.round(Math.min(Math.max(v, 0), 1) * 1000) / 1000
    let mexeuNoFoco = false
    setArrastando(true)

    const mover = (ev: PointerEvent): void => {
      const d = trava(ev.clientX - x0, ev.clientY - y0, ev.shiftKey)
      // Quanto a mao andou, em fracao do quadro (ja desfeito o espelho).
      const fx = ((d.dx / (r.width * parte.w)) * flip) / escala
      const fy = d.dy / (r.height * parte.h) / escala
      let focoX = fx0
      let focoY = fy0
      const origem = { ...o0 }
      // A imagem anda COM a mao: o recorte vai para o outro lado.
      if (sobraX > 0.001) focoX = preso(fx0 - (fx * vira * cropWidth) / sobraX)
      else if (escala > 1.001) origem.x = preso(o0.x - (fx * escala) / (escala - 1))
      if (sobraY > 0.001) focoY = preso(fy0 - (fy * vira * cropHeight) / sobraY)
      else if (escala > 1.001) origem.y = preso(o0.y - (fy * escala) / (escala - 1))

      const s = useProject.getState()
      if (focoX !== fx0 || focoY !== fy0) {
        mexeuNoFoco = true
        s.setImageFocus(image.id, focoX, focoY)
      }
      const agora = s.plan?.scenes[index]?.escalaOrigem ?? { x: 0.5, y: 0.5 }
      if (origem.x !== agora.x || origem.y !== agora.y) s.updateScene(index, { escalaOrigem: origem })
    }
    const soltar = (): void => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      setArrastando(false)
      // O recorte de verdade (o do main) so quando ele solta, como no painel.
      if (mexeuNoFoco) void useProject.getState().commitImageFocus(image.id)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }

  const anda = sobraX > 0.001 || sobraY > 0.001 || escala > 1.001
  const dica = anda
    ? `Arraste: enquadrar · Roda: zoom ${Math.round(escala * 100)}% · Shift: anda reto`
    : `Roda do mouse: zoom do bloco (${Math.round(escala * 100)}%)`

  return (
    <div
      ref={ancora}
      data-bloco-no-preview
      title={dica}
      onPointerDown={anda ? pegar : undefined}
      className="group/bloco absolute inset-0 z-10"
      style={{ cursor: anda ? (arrastando ? 'grabbing' : 'grab') : undefined }}
    >
      <div
        className={[
          'pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm bg-black/70 px-2 py-0.5 text-[10px] text-white/90 transition-opacity',
          arrastando ? 'opacity-100' : 'opacity-0 group-hover/bloco:opacity-100',
        ].join(' ')}
      >
        Bloco {index + 1} · {dica}
      </div>
    </div>
  )
}

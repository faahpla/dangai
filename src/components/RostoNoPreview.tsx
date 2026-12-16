import { useEffect, useRef, useState } from 'react'
import { medidasDo } from '@shared/contract'
import { caixaDoRosto, ehDividido, imagemNaCaixa, type RostoDoProjeto } from '@shared/rosto'
import { useProject } from '@/store/project'
import { travaDeEixo } from './eixo'
import { useLugarDoBloco } from './RostoEdit'

/**
 * ENQUADRAR O ROSTO COM A MAO NA PREVIA (15/12). Na tela dividida ha duas
 * imagens, e cada uma se enquadra onde esta: arrastar em cima dele anda ele,
 * arrastar em cima do anime anda o anime (BlocoNoPreview, por baixo deste).
 * A roda do mouse aproxima. Vale para todos os blocos com o mesmo jeito, como
 * no painel.
 */
export function RostoNoPreview({ quadroRef }: { quadroRef: React.RefObject<HTMLDivElement | null> }) {
  const temClipe = useProject((s) => s.clipeSelecionado !== null)
  const index = useProject((s) => s.selectedScene)
  const ativo = useProject((s) => {
    const c = s.selectedScene !== null ? s.plan?.scenes[s.selectedScene] : undefined
    return c !== undefined && s.playhead >= c.start - 1e-3 && s.playhead < c.end
  })
  const rosto = useProject((s) => s.rosto)
  const formato = useProject((s) => s.formato)
  const lugar = useLugarDoBloco(index)
  const ancora = useRef<HTMLDivElement | null>(null)
  const [arrastando, setArrastando] = useState(false)

  const valido = !temClipe && ativo && rosto !== null && lugar !== null && lugar !== 'nenhum'
  const modo: keyof RostoDoProjeto['enquadramento'] = lugar === 'janela' ? 'janela' : lugar !== null && ehDividido(lugar) ? 'dividido' : 'cheio'

  const gravar = (m: Partial<RostoDoProjeto['enquadramento']['cheio']>): void => {
    const r = useProject.getState().rosto
    if (r) useProject.getState().mudarRosto({ enquadramento: { ...r.enquadramento, [modo]: { ...r.enquadramento[modo], ...m } } })
  }
  const gravarAgora = useRef(gravar)
  gravarAgora.current = gravar

  useEffect(() => {
    const el = ancora.current
    if (!el || !valido) return
    const roda = (e: WheelEvent): void => {
      if (e.ctrlKey) return
      const zoom = useProject.getState().rosto?.enquadramento[modo].zoom ?? 1
      e.preventDefault()
      const novo = Math.min(4, Math.max(1, zoom * Math.exp(-e.deltaY * 0.0012)))
      gravarAgora.current({ zoom: novo < 1.01 ? 1 : Math.round(novo * 100) / 100 })
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [valido, modo])

  if (!valido || !rosto || lugar === null) return null

  const { width, height } = medidasDo(formato)
  const caixa = caixaDoRosto(lugar, lugar, rosto, width / height)
  const w = caixa.w * width
  const h = caixa.h * height
  const e = rosto.enquadramento[modo]

  const pegar = (ev: React.PointerEvent): void => {
    if (ev.button !== 0) return
    ev.preventDefault()
    ev.stopPropagation()
    const quadro = quadroRef.current?.getBoundingClientRect()
    if (!quadro) return
    const img = imagemNaCaixa(w, h, rosto.largura, rosto.altura, e)
    const sobraX = img.width - w
    const sobraY = img.height - h
    const x0 = ev.clientX
    const y0 = ev.clientY
    const trava = travaDeEixo()
    const preso = (v: number): number => Math.round(Math.min(Math.max(v, 0), 1) * 1000) / 1000
    setArrastando(true)
    const mover = (m: PointerEvent): void => {
      const d = trava(m.clientX - x0, m.clientY - y0, m.shiftKey)
      // Da tela para o video; a imagem anda COM a mao (espelhada tambem: o espelho desfaz os dois sinais).
      const dx = (d.dx / quadro.width) * width
      const dy = (d.dy / quadro.height) * height
      gravarAgora.current({
        ...(sobraX > 1 ? { x: preso(e.x - dx / sobraX) } : {}),
        ...(sobraY > 1 ? { y: preso(e.y - dy / sobraY) } : {}),
      })
    }
    const soltar = (): void => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      setArrastando(false)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }

  const dica = `Você · Arraste: enquadrar · Roda: zoom ${Math.round(e.zoom * 100)}%`
  return (
    <div
      ref={ancora}
      data-rosto-no-preview
      title={dica}
      onPointerDown={pegar}
      className="group/rosto absolute z-[11]"
      style={{
        left: `${caixa.x * 100}%`,
        top: `${caixa.y * 100}%`,
        width: `${caixa.w * 100}%`,
        height: `${caixa.h * 100}%`,
        cursor: arrastando ? 'grabbing' : 'grab',
      }}
    >
      {lugar !== 'janela' && (
        <div
          className={[
            'pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm bg-black/70 px-2 py-0.5 text-[10px] text-white/90 transition-opacity',
            arrastando ? 'opacity-100' : 'opacity-0 group-hover/rosto:opacity-100',
          ].join(' ')}
        >
          {dica}
        </div>
      )}
    </div>
  )
}

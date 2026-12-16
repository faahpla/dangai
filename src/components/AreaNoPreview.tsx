import { useEffect } from 'react'
import { medidasDo, tocaDaSobreposicao } from '@shared/contract'
import { poseDoCartao, transformDaPose } from '@shared/cartao'
import { areaNoQuadro, type AreaDoEfeito, type EfeitoDoClipe } from '@shared/efeitos'
import { useAreaAberta } from '@/store/motion'
import { useProject } from '@/store/project'
import { transformNaAgulha } from '@/store/transform-do-clipe'

/**
 * (2.24) A AREA DE UM EFEITO EM CIMA DO VIDEO: acertar um marca-texto na linha
 * certa do print pelo quadrinho do painel era no chute -- ele nao mostra o
 * print. Com "Ajustar no video", o retangulo aparece no preview: arrastar move,
 * os cantos mudam o tamanho.
 *
 * O retangulo mora dentro de caixas com o MESMO transform do clipe (posicao,
 * giro, escala e a perspectiva do cartao), no tamanho real do video: o que ele
 * ve cercado e exatamente o que o efeito pega.
 */
export function AreaNoPreview({ quadroRef }: { quadroRef: React.RefObject<HTMLDivElement | null> }) {
  const aberto = useAreaAberta((s) => s.efeito)
  const formato = useProject((s) => s.formato)
  const playhead = useProject((s) => (aberto ? s.playhead : 0))
  const clipe = useProject((s) =>
    s.clipeSelecionado?.tipo === 'video' ? s.sobreposicoes.find((x) => x.id === s.clipeSelecionado?.id) : undefined,
  )
  const bloco = useProject((s) => (s.clipeSelecionado === null && s.selectedScene !== null ? s.plan?.scenes[s.selectedScene] : undefined))
  const efeito = (clipe ?? bloco)?.efeitos?.find((e) => e.id === aberto)
  const some = aberto !== null && !efeito?.area
  // Trocou de clipe, apagou o efeito ou passou para a tela toda: nada para ajustar.
  useEffect(() => {
    if (some) useAreaAberta.setState({ efeito: null })
  }, [some])
  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      useAreaAberta.setState({ efeito: null })
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [aberto])

  const quadro = quadroRef.current
  if (!efeito?.area || !quadro) return null

  const { width: W, height: H } = medidasDo(formato)
  const zoom = quadro.clientWidth / W
  const area = areaNoQuadro(efeito.area)

  const gravar = (a: AreaDoEfeito): void => {
    const s = useProject.getState()
    const trocar = (l: readonly EfeitoDoClipe[] | undefined): EfeitoDoClipe[] =>
      (l ?? []).map((e) => (e.id === efeito.id ? { ...e, area: areaNoQuadro(a) } : e))
    if (clipe) {
      const x = s.sobreposicoes.find((y) => y.id === clipe.id)
      if (x) s.ajustarSobreposicao(x.id, { efeitos: trocar(x.efeitos) })
    } else if (s.selectedScene !== null) {
      s.updateScene(s.selectedScene, { efeitos: trocar(s.plan?.scenes[s.selectedScene]?.efeitos) })
    }
  }

  // A camada de ajuste e o bloco tem a area parada no quadro.
  const solto = clipe && clipe.tipo !== 'ajuste' ? clipe : null
  const v = solto ? transformNaAgulha(solto, playhead) : null
  const t = solto ? Math.min(Math.max(0, playhead - solto.at), tocaDaSobreposicao(solto)) : 0
  const pose = solto?.cartao ? poseDoCartao(solto.cartao, t, tocaDaSobreposicao(solto)) : null

  /*
   * Do arraste na tela para o quadro do efeito: desfaz o zoom do preview, o
   * giro, a escala e o espelho. A perspectiva do cartao fica de fora -- a poucos
   * graus a diferenca some, e o retangulo mostra o resultado na hora.
   */
  const arrastar = (ev: React.PointerEvent, pega: 'mover' | [-1 | 1, -1 | 1]): void => {
    if (ev.button !== 0) return
    ev.preventDefault()
    ev.stopPropagation()
    const x0 = ev.clientX
    const y0 = ev.clientY
    const ang = (-(v?.rotacao ?? 0) * Math.PI) / 180
    const escala = zoom * (v?.escala ?? 1)
    const espelho = solto?.espelhar ? -1 : 1
    const mexer = (m: PointerEvent): void => {
      const px = m.clientX - x0
      const py = m.clientY - y0
      const dx = ((px * Math.cos(ang) - py * Math.sin(ang)) * espelho) / escala / W
      const dy = (px * Math.sin(ang) + py * Math.cos(ang)) / escala / H
      if (pega === 'mover') {
        gravar({ ...area, x: area.x + dx, y: area.y + dy })
        return
      }
      const [sx, sy] = pega
      const MENOR = 0.015
      // O canto oposto fica parado.
      const esq = sx < 0 ? Math.min(Math.max(0, area.x + dx), area.x + area.w - MENOR) : area.x
      const dir = sx > 0 ? Math.max(Math.min(1, area.x + area.w + dx), area.x + MENOR) : area.x + area.w
      const cima = sy < 0 ? Math.min(Math.max(0, area.y + dy), area.y + area.h - MENOR) : area.y
      const baixo = sy > 0 ? Math.max(Math.min(1, area.y + area.h + dy), area.y + MENOR) : area.y + area.h
      gravar({ x: esq, y: cima, w: dir - esq, h: baixo - cima })
    }
    const soltar = (): void => {
      window.removeEventListener('pointermove', mexer)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
    }
    window.addEventListener('pointermove', mexer)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }

  // As alcas ficam do mesmo tamanho na tela, seja qual for o zoom e a escala.
  const alca = 11 / Math.max(zoom * (v?.escala ?? 1), 0.01)
  return (
    <div className="absolute inset-0 z-20 overflow-hidden" data-area-no-preview>
      <div
        className="pointer-events-none absolute"
        style={{ left: quadro.offsetLeft, top: quadro.offsetTop, width: W, height: H, transform: `scale(${zoom})`, transformOrigin: '0 0' }}
      >
        <div
          className="absolute inset-0"
          style={
            v
              ? {
                  transform: `translate(${v.x}%, ${v.y}%) rotate(${v.rotacao}deg) scale(${v.escala})${solto?.espelhar ? ' scaleX(-1)' : ''}`,
                  transformOrigin: solto?.pivo ? `${solto.pivo.x * 100}% ${solto.pivo.y * 100}%` : 'center',
                }
              : undefined
          }
        >
          <div className="absolute inset-0" style={pose ? { transform: transformDaPose(pose, Math.min(W, H) / 1080) } : undefined}>
            <div
              onPointerDown={(e) => arrastar(e, 'mover')}
              title="Arraste para mover; os cantos mudam o tamanho"
              className="pointer-events-auto absolute cursor-move border-accent bg-accent/15"
              style={{
                left: area.x * W,
                top: area.y * H,
                width: area.w * W,
                height: area.h * H,
                borderWidth: alca / 7,
                borderStyle: 'solid',
                boxShadow: `0 0 0 ${alca / 10}px rgba(0,0,0,0.6)`,
              }}
            >
              {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sy]) => (
                <span
                  key={`${sx}${sy}`}
                  onPointerDown={(e) => arrastar(e, [sx, sy])}
                  className={['absolute border-solid border-accent bg-white', sx === sy ? 'cursor-nwse-resize' : 'cursor-nesw-resize'].join(' ')}
                  style={{
                    width: alca,
                    height: alca,
                    borderRadius: alca / 5,
                    borderWidth: alca / 6,
                    boxShadow: `0 0 0 ${alca / 12}px rgba(0,0,0,0.6)`,
                    left: sx < 0 ? -alca / 2 : undefined,
                    right: sx > 0 ? -alca / 2 : undefined,
                    top: sy < 0 ? -alca / 2 : undefined,
                    bottom: sy > 0 ? -alca / 2 : undefined,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => useAreaAberta.setState({ efeito: null })}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-sm bg-accent px-3 py-1.5 text-[12px] font-medium text-white shadow-lg"
      >
        Pronto
      </button>
    </div>
  )
}

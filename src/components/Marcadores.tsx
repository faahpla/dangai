import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Trash2, X } from 'lucide-react'
import { CORES_DO_MARCADOR, type CorDoMarcador, type Marcador } from '@shared/project-file'
import { formatTimecode, useProject } from '@/store/project'

/**
 * (2.21) OS MARCADORES na linha do tempo -- o "M" do DaVinci e do CapCut.
 *
 * Um lembrete num instante: "trocar esta cena", "o meme entra aqui". Nao vai
 * para o video. Na regua:
 *   - clicar leva a agulha ate ele (o bloco e o clipe escolhidos ficam);
 *   - arrastar muda o lugar dele;
 *   - dois cliques abrem a nota e a cor.
 * Pelas faixas, uma linha fininha da cor dele mostra o que cai ali.
 */

export const COR_DO_MARCADOR: Record<CorDoMarcador, string> = {
  rosa: '#ff3e80',
  amarelo: '#ffc400',
  verde: '#3ddc84',
  azul: '#3aa0ff',
  roxo: '#a970ff',
}

const NOME_DA_COR: Record<CorDoMarcador, string> = {
  rosa: 'Rosa',
  amarelo: 'Amarelo',
  verde: 'Verde',
  azul: 'Azul',
  roxo: 'Roxo',
}

/** As bandeirinhas, na linha da regua. */
export function MarcadoresNaRegua({ duration, largura }: { duration: number; largura: number }) {
  const marcadores = useProject((s) => s.marcadores)
  const [editando, setEditando] = useState<{ id: string; x: number; y: number } | null>(null)
  if (duration <= 0) return null
  const porSegundo = largura / duration

  const pegar = (m: Marcador, e: React.PointerEvent): void => {
    if (e.button !== 0) return
    // A regua por baixo nao recebe: senao ela levaria a agulha para o ponto do clique.
    e.stopPropagation()
    e.preventDefault()
    const x0 = e.clientX
    const at0 = m.at
    let arrastou = false
    const mover = (ev: PointerEvent): void => {
      const dx = ev.clientX - x0
      if (!arrastou && Math.abs(dx) < 4) return
      arrastou = true
      const at = Math.min(Math.max(at0 + dx / porSegundo, 0), duration)
      useProject.getState().ajustarMarcador(m.id, { at })
    }
    const soltar = (): void => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      if (!arrastou) useProject.getState().setPlayhead(m.at)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
  }

  return (
    <>
      {marcadores.map((m) => {
        const cor = COR_DO_MARCADOR[m.cor] ?? COR_DO_MARCADOR.rosa
        return (
          <div
            key={m.id}
            data-marcador={m.id}
            role="button"
            aria-label={m.nota ? `Marcador: ${m.nota}` : 'Marcador'}
            title={`${m.nota || 'Marcador'} · ${formatTimecode(m.at)}\nClique: leva a agulha · Arraste: muda o lugar · Dois cliques: nota e cor · M na agulha: tira`}
            onPointerDown={(e) => pegar(m, e)}
            onDoubleClick={(e) => {
              e.stopPropagation()
              setEditando({ id: m.id, x: e.clientX, y: e.clientY })
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setEditando({ id: m.id, x: e.clientX, y: e.clientY })
            }}
            className="absolute inset-y-0 z-[5] w-[11px] -translate-x-1/2 cursor-pointer"
            style={{ left: m.at * porSegundo }}
          >
            {/* A bandeirinha: um pentagono que aponta para baixo, no instante exato. */}
            <span
              className="absolute left-0 top-0 h-[11px] w-[11px]"
              style={{ background: cor, clipPath: 'polygon(0 0, 100% 0, 100% 60%, 50% 100%, 0 60%)' }}
            />
            <span className="absolute bottom-0 left-1/2 top-[10px] w-px -translate-x-1/2" style={{ background: cor }} />
            {m.nota && (
              <span
                className="pointer-events-none absolute left-[12px] top-[1px] max-w-[140px] truncate whitespace-nowrap text-[9px] font-medium leading-none"
                style={{ color: cor }}
              >
                {m.nota}
              </span>
            )}
          </div>
        )
      })}
      {editando && (
        <EditorDoMarcador id={editando.id} x={editando.x} y={editando.y} onFechar={() => setEditando(null)} />
      )}
    </>
  )
}

/** A linha fininha de cada marcador, de cima a baixo pelas faixas. */
export function LinhasDosMarcadores({ duration, largura }: { duration: number; largura: number }) {
  const marcadores = useProject((s) => s.marcadores)
  if (duration <= 0 || marcadores.length === 0) return null
  return (
    <>
      {marcadores.map((m) => (
        <div
          key={m.id}
          className="pointer-events-none absolute inset-y-0 z-[24] w-px"
          style={{
            left: (m.at / duration) * largura,
            // Tracejada: a agulha e a linha cheia, e as duas nao se confundem.
            backgroundImage: `linear-gradient(to bottom, ${COR_DO_MARCADOR[m.cor] ?? COR_DO_MARCADOR.azul} 50%, transparent 50%)`,
            backgroundSize: '1px 6px',
            opacity: 0.6,
          }}
        />
      ))}
    </>
  )
}

/** O balao do marcador: a nota, a cor e o remover. */
function EditorDoMarcador({ id, x, y, onFechar }: { id: string; x: number; y: number; onFechar: () => void }) {
  const m = useProject((s) => s.marcadores.find((x) => x.id === id))
  const ajustar = useProject((s) => s.ajustarMarcador)
  const remover = useProject((s) => s.removerMarcador)
  const painel = useRef<HTMLDivElement | null>(null)
  const [pos, setPos] = useState({ left: x, top: y })

  // Cabe na janela: abre para cima/esquerda quando o clique foi perto da borda.
  useLayoutEffect(() => {
    const el = painel.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const left = Math.max(8, Math.min(x - r.width / 2, window.innerWidth - r.width - 8))
    const top = y + r.height + 12 > window.innerHeight ? Math.max(8, y - r.height - 12) : y + 12
    setPos({ left, top })
  }, [x, y])

  useEffect(() => {
    const fora = (e: PointerEvent): void => {
      if (painel.current && !painel.current.contains(e.target as Node)) onFechar()
    }
    window.addEventListener('pointerdown', fora, true)
    return () => window.removeEventListener('pointerdown', fora, true)
  }, [onFechar])

  // O marcador sumiu (Ctrl+Z, M na agulha): o balao fecha junto.
  useEffect(() => {
    if (!m) onFechar()
  }, [m, onFechar])
  if (!m) return null

  return createPortal(
    <div
      ref={painel}
      role="dialog"
      aria-label="Marcador"
      onContextMenu={(e) => e.preventDefault()}
      className="glass enter fixed z-[70] flex w-[260px] flex-col gap-2.5 rounded-md p-3"
      style={{ left: pos.left, top: pos.top }}
    >
      <div className="flex items-center gap-2">
        <span className="size-2.5 rounded-full" style={{ background: COR_DO_MARCADOR[m.cor] }} />
        <span className="flex-1 text-[11px] font-medium text-ink">
          Marcador <span className="tnum text-ink-3">· {formatTimecode(m.at)}</span>
        </span>
        <button type="button" onClick={onFechar} aria-label="Fechar" className="text-ink-3 hover:text-ink">
          <X size={13} strokeWidth={1.75} />
        </button>
      </div>
      <input
        autoFocus
        value={m.nota}
        onChange={(e) => ajustar(m.id, { nota: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            onFechar()
          }
        }}
        placeholder="Nota (ex.: trocar esta cena)"
        aria-label="Nota do marcador"
        spellCheck={false}
        className="w-full rounded-sm border border-line bg-elevated px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
      />
      <div className="flex items-center gap-1.5">
        {CORES_DO_MARCADOR.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => ajustar(m.id, { cor: c })}
            title={NOME_DA_COR[c]}
            aria-label={`Cor ${NOME_DA_COR[c]}`}
            aria-pressed={m.cor === c}
            className={[
              'size-5 rounded-full border-2 transition-transform hover:scale-110',
              m.cor === c ? 'border-white' : 'border-transparent',
            ].join(' ')}
            style={{ background: COR_DO_MARCADOR[c] }}
          />
        ))}
        <button
          type="button"
          onClick={() => {
            remover(m.id)
            onFechar()
          }}
          className="ml-auto flex items-center gap-1 rounded-sm px-1.5 py-1 text-[11px] text-ink-3 hover:bg-white/5 hover:text-ink"
        >
          <Trash2 size={12} strokeWidth={1.75} />
          Tirar
        </button>
      </div>
    </div>,
    document.body,
  )
}

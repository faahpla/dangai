import { AlertTriangle, RefreshCw, X } from 'lucide-react'
import { cancelarGravacao, regravar, useDesenhoEm, useDesenhos, type LugarDoDesenho } from '@/store/desenhos'
import { useProject } from '@/store/project'
import { Botaozinho } from './painel'

/** O erro vai para o aviso de sempre; cancelar nao e erro. */
export function regravarComAviso(quais: Parameters<typeof regravar>[0]): void {
  regravar(quais).catch((e: unknown) => {
    const m = e instanceof Error ? e.message : String(e)
    if (!/cancelada/.test(m)) useProject.setState({ error: m })
  })
}

/**
 * (2.33) O REGRAVAR de um clipe que e desenho gravado pelo Dangai (o resto nao mostra
 * nada). A fala mudou e o desenho ficou para tras: diz quanto, e refaz com um clique.
 */
export function Regravar({ lugar }: { lugar: LugarDoDesenho }) {
  const uso = useDesenhoEm(lugar)
  const gravando = useDesenhos((d) => d.gravando)
  if (!uso) return null
  if (gravando) {
    const p = gravando.total > 0 ? Math.round((gravando.feitos / gravando.total) * 100) : 0
    return (
      <div className="flex items-center gap-2 rounded-sm border border-line bg-elevated px-2 py-1 text-[11px] text-ink-2">
        <span className="relative h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
          <span className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width]" style={{ width: `${p}%` }} />
        </span>
        <span className="tnum shrink-0">Gravando {p}%</span>
        <button type="button" onClick={cancelarGravacao} aria-label="Cancelar a gravação" title="Cancelar a gravação" className="grid size-5 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink">
          <X size={11} strokeWidth={1.75} />
        </button>
      </div>
    )
  }
  return (
    <div className={['flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-sm border px-2 py-1 text-[11px] leading-snug', uso.motivo ? 'border-accent/50 bg-accent-dim text-ink' : 'border-line text-ink-3'].join(' ')}>
      {/* Na coluna estreita do bloco o botao desce; no painel largo fica ao lado. */}
      <span className={['min-w-0 grow', uso.motivo ? 'basis-[190px]' : 'basis-[100px]'].join(' ')}>
        {uso.motivo && <AlertTriangle size={11} strokeWidth={1.75} className="mr-1 inline align-[-1px] text-accent" />}
        {uso.motivo ?? 'Desenho animado, em dia com a fala.'}
      </span>
      <Botaozinho onClick={() => regravarComAviso(lugar)} title="Grava o desenho de novo com os tempos de agora. O clipe antigo fica na pasta, e Ctrl+Z volta.">
        <RefreshCw size={11} strokeWidth={1.5} />
        Regravar
      </Botaozinho>
    </div>
  )
}

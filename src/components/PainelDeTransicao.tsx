import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useProject } from '@/store/project'
import { ajustarEmenda, aplicarNaEmenda, lerEmenda } from '@/store/transicoes'
import { AjusteDaTransicaoCampos, PaletaDeTransicoes, PresetsDeTransicao, tituloDaEmenda } from './EditorDeTransicao'
import { Grupo, Segmentos } from './painel'

const SEM_CENAS: never[] = []

/**
 * (2.30) A TRANSICAO no painel do editor: a mesma do botao direito nos cortes, com
 * as miniaturas grandes. Era uma janelinha que descia da barra por cima dos
 * paineis; aqui ela fica aberta enquanto ele anda de corte em corte (as setas, um
 * bloco clicado, ou a agulha), e arrastar uma ate a linha do tempo continua valendo.
 */
export function PainelDeTransicao() {
  const scenes = useProject((s) => s.plan)?.scenes ?? SEM_CENAS
  const images = useProject((s) => s.images)
  const bloco = useProject((s) => s.selectedScene)
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  const setPlayhead = useProject((s) => s.setPlayhead)
  const [lado, setLado] = useState<'entrada' | 'saida'>('entrada')
  // So o numero do corte: com a agulha inteira aqui, o painel se refaria a cada quadro do video.
  const pertoDaAgulha = useProject((s) => {
    const c = s.plan?.scenes ?? SEM_CENAS
    let melhor = 0
    for (let e = 1; e <= c.length; e++) {
      const em = (k: number): number => (k === 0 ? 0 : k === c.length ? (s.audio?.durationSec ?? 0) : c[k]!.start)
      if (Math.abs(em(e) - s.playhead) < Math.abs(em(melhor) - s.playhead)) melhor = e
    }
    return melhor
  })
  if (scenes.length === 0) return null

  const comBloco = bloco !== null && scenes[bloco] !== undefined
  const emenda = !comBloco ? pertoDaAgulha : lado === 'entrada' ? bloco : bloco + 1
  const atual = lerEmenda(scenes, emenda, duracao)
  if (!atual) return null
  const miniatura = (i: number): string | null => (scenes[i] ? images[scenes[i].imageIndex]?.thumbnail || null : null)

  /** Anda para o corte vizinho: a agulha vai junto, e o preview mostra o corte. */
  const ir = (e: number): void => {
    if (e < 0 || e > scenes.length) return
    const s = useProject.getState()
    if (comBloco) {
      // Com um bloco escolhido, a escolha anda junto; no fim do video resta a saida do ultimo.
      s.selectScene(Math.min(e, scenes.length - 1))
      setLado(e === scenes.length ? 'saida' : 'entrada')
    }
    setPlayhead(e === 0 ? 0 : e === scenes.length ? duracao : scenes[e]!.start)
  }
  const seta = 'grid size-7 shrink-0 place-items-center rounded-sm text-ink-2 hover:bg-white/[0.05] hover:text-ink disabled:opacity-30'

  return (
    <div className="enter @container flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-2">
        <div className="flex items-center rounded-sm bg-surface">
          <button type="button" onClick={() => ir(emenda - 1)} disabled={emenda === 0} aria-label="Corte anterior" title="Corte anterior" className={seta}>
            <ChevronLeft size={15} strokeWidth={1.75} />
          </button>
          <span className="tnum min-w-[190px] text-center text-[12px] font-medium text-ink">{tituloDaEmenda(emenda, scenes.length)}</span>
          <button type="button" onClick={() => ir(emenda + 1)} disabled={emenda === scenes.length} aria-label="Próximo corte" title="Próximo corte" className={seta}>
            <ChevronRight size={15} strokeWidth={1.75} />
          </button>
        </div>
        {comBloco && (
          <div className="flex w-[180px]">
            <Segmentos
              opcoes={[
                { valor: 'entrada' as const, rotulo: 'Entrada', title: `Como o bloco ${bloco + 1} aparece` },
                { valor: 'saida' as const, rotulo: 'Saída', title: `Como o bloco ${bloco + 1} some` },
              ]}
              ativo={(l) => lado === l}
              onChange={setLado}
            />
          </div>
        )}
        <span className="text-[11px] text-ink-3">Clique para aplicar, ou arraste até um corte da linha do tempo.</span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 content-start items-start gap-3 overflow-y-auto @min-[760px]:grid-cols-[minmax(0,1fr)_300px]">
        <PaletaDeTransicoes
          grande
          atual={atual.tipo}
          ajuste={atual.ajuste}
          onEscolher={(t) => aplicarNaEmenda(emenda, t)}
          de={miniatura(emenda - 1) ?? miniatura(emenda)}
          para={miniatura(emenda) ?? miniatura(emenda - 1)}
        />
        {/* Estreito (video deitado): os dois ficam embaixo, lado a lado. */}
        <div className="grid grid-cols-2 items-start gap-3 @min-[760px]:grid-cols-1">
          <Grupo titulo="Ajuste">
            {atual.tipo === 'cut' ? (
              <p className="text-[11px] leading-snug text-ink-3">Corte seco: não há o que ajustar.</p>
            ) : (
              <AjusteDaTransicaoCampos tipo={atual.tipo} ajuste={atual.ajuste} onChange={(parcial) => ajustarEmenda(emenda, parcial)} />
            )}
            {atual.tipo !== 'cut' && (emenda === 0 || emenda === scenes.length) && (
              <p className="text-[10px] leading-snug text-ink-3">
                {emenda === 0 ? 'Na entrada do vídeo a imagem chega do preto (ou da luz).' : 'Na saída do vídeo a imagem vai para o preto (ou para a luz).'}
              </p>
            )}
          </Grupo>
          <section className="rounded-lg bg-surface p-3">
            <PresetsDeTransicao atual={atual} onAplicar={(p) => aplicarNaEmenda(emenda, p.tipo, p.ajuste)} />
          </section>
        </div>
      </div>
    </div>
  )
}

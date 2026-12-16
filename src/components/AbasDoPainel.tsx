import { Captions, Clapperboard, FolderOpen, MousePointer2 } from 'lucide-react'
import { useProject } from '@/store/project'
import { usePainel, verSelecao, verVideo } from '@/store/painel'

/**
 * (2.22) AS ABAS DO PAINEL, como no inspetor do DaVinci: o que o meio do
 * editor mostra fica escrito e a um clique.
 *
 *   Vídeo     -- o video inteiro (grao, marcadores, resumo, atalhos)
 *   Bloco 5   -- o bloco ou o clipe escolhido (some sem selecao)
 *   Legendas  -- o texto das legendas (era o "Editar" da barra de cima)
 *   Bins      -- os SFX, musicas e .mov (era o "Bins" da barra de cima)
 *
 * A barra de cima ficou com o que muda o video inteiro de uma vez (legenda
 * ligada, estilo, transicao, do meu jeito, grao, marca) e com o render.
 */
export type AbaDoPainel = 'video' | 'selecao' | 'legendas' | 'bins'

export function AbasDoPainel({ ativa }: { ativa: AbaDoPainel }) {
  const bloco = useProject((s) => (s.selectedScene !== null && s.plan !== null ? s.selectedScene : null))
  const selecionados = useProject((s) => s.selecionados.length)
  // Um texto, nao um objeto: o zustand compara com ===, e um objeto novo a cada
  // leitura faria o React redesenhar sem fim (a tela ficava preta).
  const clipe = useProject((s) => {
    const c = s.clipeSelecionado
    if (c?.tipo !== 'video') return null
    const o = s.sobreposicoes.find((x) => x.id === c.id)
    if (!o) return null
    const nome = o.tipo === 'texto' ? 'Texto' : o.tipo === 'motion' ? 'Motion' : o.tipo === 'ajuste' ? 'Ajuste' : 'Clipe'
    return `${nome} · V${o.faixa + 1}`
  })
  const temLegendas = useProject((s) => s.captions.length > 0)
  const openCaptions = useProject((s) => s.openCaptions)
  const openBins = useProject((s) => s.openBins)
  const doVideo = usePainel((s) => s.doVideo)

  const rotuloDaSelecao = clipe
    ? clipe
    : bloco !== null
      ? selecionados > 1
        ? `${selecionados} blocos`
        : `Bloco ${bloco + 1}`
      : null

  return (
    <div role="tablist" aria-label="Painel" className="flex h-8 shrink-0 items-end gap-0.5 border-b border-line">
      <Aba ativa={ativa === 'video'} onClick={verVideo} icone={<Clapperboard size={13} strokeWidth={1.5} />}>
        Vídeo
      </Aba>
      {rotuloDaSelecao && (
        <Aba
          ativa={ativa === 'selecao'}
          onClick={() => {
            if (doVideo || ativa !== 'selecao') verSelecao()
          }}
          icone={<MousePointer2 size={13} strokeWidth={1.5} />}
        >
          {rotuloDaSelecao}
        </Aba>
      )}
      {temLegendas && (
        <Aba ativa={ativa === 'legendas'} onClick={() => openCaptions(true)} icone={<Captions size={13} strokeWidth={1.5} />} title="Mesclar, dividir e corrigir o texto das legendas">
          Legendas
        </Aba>
      )}
      <Aba ativa={ativa === 'bins'} onClick={() => openBins(true)} icone={<FolderOpen size={13} strokeWidth={1.5} />} title="Power Bins: seus SFX, músicas e .mov, para arrastar na linha do tempo">
        Bins
      </Aba>
    </div>
  )
}

function Aba({
  ativa,
  onClick,
  icone,
  title,
  children,
}: {
  ativa: boolean
  onClick: () => void
  icone: React.ReactNode
  title?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativa}
      onClick={onClick}
      title={title}
      className={[
        '-mb-px flex h-8 max-w-[200px] items-center gap-1.5 border-b-2 px-3 text-[12px] transition-colors',
        ativa ? 'border-accent text-ink [&_svg]:text-accent' : 'border-transparent text-ink-3 hover:text-ink-2',
      ].join(' ')}
    >
      {icone}
      <span className="truncate">{children}</span>
    </button>
  )
}

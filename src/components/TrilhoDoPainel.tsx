import { ArrowLeftRight, AudioLines, Captions, Clapperboard, GalleryHorizontalEnd, Film, Lightbulb, Palette, SlidersHorizontal, Sparkles, SquarePen, Type, WandSparkles, type LucideIcon } from 'lucide-react'
import { useProject } from '@/store/project'
import { SECOES, tipoDaSelecao, usePainel, verAba, verSecao, verSelecao, type TipoDaSelecao } from '@/store/painel'

/**
 * (2.30) O TRILHO DO EDITOR: os assuntos em pe, na beira do painel, cada um a um
 * clique e sempre no mesmo lugar.
 *
 *   Bloco (ou Clipe, Texto, Motion, Ajuste) -- o que esta escolhido
 *   Legendas  -- o texto
 *   Estilo    -- a cara da legenda
 *   Transicao -- o corte entre os blocos
 *   Sons      -- os SFX, musicas e .mov (as Bins)
 *   Video     -- o que vale para o video inteiro
 *
 * Eram duas filas: as abas do painel e, na barra de cima, botoes que abriam
 * janelinhas por cima da linha do tempo (Estilo, Transicao, Grao, Marca). Agora
 * tudo abre no mesmo espaco -- o que ficava vazio -- e nada cobre o que ele esta
 * editando.
 */
export type AssuntoDoPainel = 'selecao' | 'legendas' | 'estilo' | 'transicao' | 'sons' | 'video'

const DA_SELECAO: Readonly<Record<TipoDaSelecao, { nome: string; icone: LucideIcon }>> = {
  bloco: { nome: 'Bloco', icone: SquarePen },
  clipe: { nome: 'Clipe', icone: Film },
  texto: { nome: 'Texto', icone: Type },
  motion: { nome: 'Motion', icone: WandSparkles },
  clean: { nome: 'Motion', icone: WandSparkles },
  quadro: { nome: 'Lista', icone: GalleryHorizontalEnd },
  pagina: { nome: 'Página', icone: Lightbulb },
  ajuste: { nome: 'Ajuste', icone: SlidersHorizontal },
}

export function TrilhoDoPainel({ ativo }: { ativo: AssuntoDoPainel }) {
  const tipo = useProject(tipoDaSelecao)
  const temLegendas = useProject((s) => s.captions.length > 0)
  const openCaptions = useProject((s) => s.openCaptions)
  const openBins = useProject((s) => s.openBins)
  const selecao = DA_SELECAO[tipo ?? 'bloco']

  return (
    <nav role="tablist" aria-label="Painel" className="flex min-h-0 shrink-0 flex-col gap-1 overflow-y-auto rounded-lg bg-surface p-1.5 [scrollbar-width:none]">
      <Item ativo={ativo === 'selecao'} onClick={verSelecao} icone={selecao.icone} dica="O que está escolhido: enquadramento, movimento, velocidade e efeitos">
        {selecao.nome}
      </Item>
      {temLegendas && (
        <Item ativo={ativo === 'legendas'} onClick={() => openCaptions(true)} icone={Captions} dica="O texto das legendas: mesclar, dividir, corrigir e sincronizar">
          Legendas
        </Item>
      )}
      {temLegendas && (
        <Item ativo={ativo === 'estilo'} onClick={() => verAba('estilo')} icone={Palette} dica="A cara da legenda: letra, cor, sombra, posição e a entrada">
          Estilo
        </Item>
      )}
      <Item ativo={ativo === 'transicao'} onClick={() => verAba('transicao')} icone={ArrowLeftRight} dica="A passagem entre um bloco e outro: zoom, glitch, papel rasgado...">
        Transição
      </Item>
      <Item ativo={ativo === 'sons'} onClick={() => openBins(true)} icone={AudioLines} dica="Seus sons, músicas e .mov, para arrastar na linha do tempo">
        Sons
      </Item>
      <Item ativo={ativo === 'video'} onClick={() => verAba('video')} icone={Clapperboard} dica="O vídeo inteiro: grão, marca d'água, marcadores e resumo">
        Vídeo
      </Item>
    </nav>
  )
}

function Item({ ativo, onClick, icone: Icone, dica, children }: { ativo: boolean; onClick: () => void; icone: LucideIcon; dica: string; children: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativo}
      aria-label={children}
      title={`${children}: ${dica}`}
      onClick={onClick}
      className={[
        'flex min-h-[38px] w-[62px] max-h-[50px] flex-1 flex-col items-center justify-center gap-1 rounded-sm text-[10.5px] leading-none transition-colors in-data-[botoes=icone]:w-10 in-data-[botoes=icone]:max-h-10',
        ativo ? 'bg-white/[0.08] font-medium text-ink [&_svg]:text-accent' : 'text-ink-3 hover:bg-white/[0.04] hover:text-ink-2',
      ].join(' ')}
    >
      <Icone size={17} strokeWidth={1.6} />
      <span className="nome-do-botao">{children}</span>
    </button>
  )
}

/**
 * As partes do que esta escolhido, no alto do painel: Quadro | Movimento |
 * Efeitos. So aparece quando elas nao cabem todas lado a lado (ver SceneEdit).
 */
export function PartesDaSelecao({ rotulo, quadroAVista = false }: { rotulo?: string; /** O Quadro ja aparece ao lado: sobram as abas do resto. */ quadroAVista?: boolean }) {
  const tipo = useProject(tipoDaSelecao)
  const secoes = usePainel((s) => s.secoes)
  const quantosEfeitos = useProject((s) =>
    s.clipeSelecionado?.tipo === 'video'
      ? (s.sobreposicoes.find((x) => x.id === s.clipeSelecionado?.id)?.efeitos?.length ?? 0)
      : s.selectedScene !== null
        ? (s.plan?.scenes[s.selectedScene]?.efeitos?.length ?? 0)
        : 0,
  )
  if (!tipo || (SECOES[tipo].length === 1 && !rotulo)) return null
  const partes = quadroAVista ? SECOES[tipo].filter((x) => x.id !== 'quadro') : SECOES[tipo]
  const aqui = partes.some((x) => x.id === secoes[tipo]) ? secoes[tipo] : partes[0]!.id
  return (
    <div className="flex h-8 shrink-0 items-center gap-3">
      {rotulo && <span className="max-w-[260px] truncate text-[13px] font-semibold text-ink">{rotulo}</span>}
      {SECOES[tipo].length > 1 && (
        <div role="tablist" aria-label="Partes" className="flex items-center gap-0.5 rounded-sm bg-surface p-0.5">
          {partes.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={aqui === x.id}
              title={x.dica}
              onClick={() => verSecao(x.id)}
              className={[
                'flex h-7 items-center gap-1 rounded-[8px] px-3 text-[12px] transition-colors',
                aqui === x.id ? 'bg-white/[0.09] font-medium text-ink' : 'text-ink-3 hover:text-ink-2',
              ].join(' ')}
            >
              {x.id === 'efeitos' && <Sparkles size={12} strokeWidth={1.75} />}
              {x.nome}
              {x.id === 'efeitos' && quantosEfeitos > 0 && <span className="tnum text-accent">{quantosEfeitos}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

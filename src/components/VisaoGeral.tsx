import { Bookmark, ChevronDown, LayoutGrid } from 'lucide-react'
import { medidasDo } from '@shared/contract'
import { formatTimecode, useProject } from '@/store/project'
import { dicaDoAtalho, useAtalhos, type Acao } from '@/store/atalhos'
import { usePainel } from '@/store/painel'
import { ImageStrip } from './ImageStrip'
import { EscolherNaBiblioteca } from './EscolherNaBiblioteca'
import { ControlesDoGrao } from './Grao'
import { COR_DO_MARCADOR } from './Marcadores'
import { Coluna, Colunas, Grupo } from './painel'
import { RostoNoVideoTodo } from './RostoEdit'

/**
 * (2.22) A ABA "VIDEO": o que vale para o video inteiro.
 *
 * Antes, sem nada escolhido, o meio do editor era quase todo um vazio com
 * "Clique num bloco para editar" -- metade da tela parada. Agora e o painel do
 * video: o grao, os marcadores (clicar leva a agulha), o resumo do projeto e os
 * atalhos. A fila de cenas (arrastar para reordenar) continua aqui, escondida
 * ate ele abrir: ela repetia a faixa Cenas da linha do tempo.
 */
export function VisaoGeral() {
  const quantas = useProject((s) => s.images.length)
  const fila = usePainel((s) => s.fila)
  const alternarFila = usePainel((s) => s.alternarFila)
  // Os atalhos sao dele (Configuracoes): as dicas mostram as teclas de agora.
  useAtalhos((s) => s.mapa)

  if (quantas === 0) return <EscolherNaBiblioteca />

  return (
    <div className="enter flex min-h-0 flex-1 flex-col gap-3">
      <button
        type="button"
        onClick={alternarFila}
        aria-expanded={fila}
        title="As cenas em fila, na ordem do vídeo: arraste uma para mudar de lugar"
        className="flex w-fit items-center gap-1.5 rounded-sm px-1 py-0.5 text-[11px] text-ink-3 hover:text-ink-2"
      >
        <LayoutGrid size={12} strokeWidth={1.5} />
        {fila ? 'Esconder a fila de cenas' : `Mostrar a fila de cenas (${quantas})`}
        <ChevronDown size={12} strokeWidth={1.75} className={fila ? 'rotate-180' : ''} />
      </button>
      {fila && <ImageStrip />}

      <Colunas>
        <Coluna>
          <Grupo titulo="Grão de filme" dica="Textura de cinema por cima do vídeo inteiro (por baixo da legenda e da marca)">
            <ControlesDoGrao />
          </Grupo>
        </Coluna>
        <Coluna>
          <RostoNoVideoTodo />
          <ListaDeMarcadores />
        </Coluna>
        <Coluna>
          <ResumoDoVideo />
          <Grupo titulo="Atalhos">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
              <Dica acao="tocar" texto="tocar" />
              <Dica acao="cortar" texto="cortar na agulha" />
              <Dica acao="excluir" texto="apagar" />
              <Dica acao="texto" texto="texto novo" />
              <Dica acao="marcador" texto="marcador" />
              <Dica acao="caberTudo" texto="caber tudo" />
              <Dica acao="visorCheio" texto="tela cheia" />
              <Dica tecla="Esc" texto="soltar a seleção" />
            </div>
          </Grupo>
        </Coluna>
      </Colunas>
    </div>
  )
}

/** Os marcadores do video, em ordem: clicar leva a agulha (o resto continua como esta). */
function ListaDeMarcadores() {
  const marcadores = useProject((s) => s.marcadores)
  const setPlayhead = useProject((s) => s.setPlayhead)
  const dica = dicaDoAtalho('marcador')
  return (
    <Grupo titulo={`Marcadores${marcadores.length > 0 ? ` · ${marcadores.length}` : ''}`}>
      {marcadores.length === 0 ? (
        <p className="flex items-center gap-1.5 text-[11px] leading-snug text-ink-3">
          <Bookmark size={12} strokeWidth={1.5} className="shrink-0" />
          {dica ? `Aperte ${dica} para marcar onde a agulha está (um lembrete, não vai para o vídeo).` : 'Nenhum marcador.'}
        </p>
      ) : (
        <ul className="-mx-1 flex max-h-[240px] flex-col overflow-y-auto">
          {marcadores.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setPlayhead(m.at)}
                title="Levar a agulha até aqui"
                className="flex w-full items-center gap-2 rounded-sm px-1 py-1 text-left hover:bg-white/[0.04]"
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: COR_DO_MARCADOR[m.cor] }} />
                <span className="tnum w-14 shrink-0 text-[11px] text-ink-3">{formatTimecode(m.at)}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-ink-2">{m.nota || 'Sem nota'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Grupo>
  )
}

/** O video em numeros: tempo, blocos, formato, legendas e clipes por cima. */
function ResumoDoVideo() {
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  const blocos = useProject((s) => s.plan?.scenes.length ?? 0)
  const formato = useProject((s) => s.formato)
  const legendas = useProject((s) => (s.captionsEnabled ? s.captions.length : 0))
  const clipes = useProject((s) => s.sobreposicoes.length)
  const sons = useProject((s) => s.trilhas.length + s.sfxManual.length)
  const q = medidasDo(formato)
  const linhas: [string, string][] = [
    ['Duração', formatTimecode(duracao)],
    ['Formato', `${q.height > q.width ? 'Vertical' : 'Horizontal'} · ${q.width}x${q.height}`],
    ['Blocos', `${blocos}`],
    ['Legendas', legendas > 0 ? `${legendas}` : 'desligadas'],
    ['Clipes por cima', `${clipes}`],
    ['Sons e músicas', `${sons}`],
  ]
  return (
    <Grupo titulo="Este vídeo">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
        {linhas.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="tnum text-right text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
    </Grupo>
  )
}

function Dica({ acao, tecla, texto }: { acao?: Acao; tecla?: string; texto: string }) {
  const combo = tecla ?? (acao ? dicaDoAtalho(acao) : undefined)
  if (!combo) return null
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-ink-3">
      <kbd className="rounded-[5px] border border-line-strong bg-elevated px-1.5 py-px font-sans text-[10px] text-ink-2">
        {combo}
      </kbd>
      {texto}
    </span>
  )
}

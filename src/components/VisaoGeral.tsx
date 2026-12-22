import { Bookmark, ChevronDown } from 'lucide-react'
import { useMemo, useState } from 'react'
import { medidasDo } from '@shared/contract'
import { capitulosDo, relogio, textoDosCapitulos, type Capitulo } from '@shared/quadro'
import { formatTimecode, useProject } from '@/store/project'
import { dicaDoAtalho, useAtalhos, type Acao } from '@/store/atalhos'
import { usePainel } from '@/store/painel'
import { useLargura } from '@/hooks/useLargura'
import { ImageStrip } from './ImageStrip'
import { EscolherNaBiblioteca } from './EscolherNaBiblioteca'
import { ControlesDoGrao } from './Grao'
import { COR_DO_MARCADOR } from './Marcadores'
import { MarcaDoVideo } from './MarcaDoVideo'
import { MedidorDoVideo } from './MedidorDoVideo'
import { Botaozinho, Coluna, Colunas, Grupo } from './painel'
import { RostoNoVideoTodo } from './RostoEdit'

/**
 * (2.22) A ABA "VIDEO": o que vale para o video inteiro.
 *
 * Antes, sem nada escolhido, o meio do editor era quase todo um vazio com
 * "Clique num bloco para editar" -- metade da tela parada. Agora e o painel do
 * video: o grao, os marcadores (clicar leva a agulha), o resumo do projeto e os
 * atalhos. A fila de cenas (arrastar para reordenar) fica no pe, quando
 * sobra altura.
 */
export function VisaoGeral() {
  const quantas = useProject((s) => s.images.length)
  const fila = usePainel((s) => s.fila)
  const mostrarFila = usePainel((s) => s.mostrarFila)
  // Os atalhos sao dele (Configuracoes): as dicas mostram as teclas de agora.
  useAtalhos((s) => s.mapa)

  const [ref, largura, altura] = useLargura()
  const cabe = altura >= 480 && largura >= 1000
  // Painel estreito (video deitado): cabem duas colunas, e a terceira caia toda embaixo da primeira.
  const emDuas = largura > 0 && largura < 990
  // Num Long Form (centenas de cenas) a fila nao diz nada e custa caro: so abre se ele pedir.
  const aberta = fila ?? (cabe && quantas <= 150)

  const capitulos = useCapitulos()
  const longo = useProject((s) => s.formato === 'long')

  if (quantas === 0) return <EscolherNaBiblioteca />

  const atalhos = (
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
  )

  return (
    <div ref={ref} className="enter flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <Colunas>
        <Coluna>
          <MedidorDoVideo />
          <Grupo titulo="Grão de filme" dica="Textura de cinema por cima do vídeo inteiro (por baixo da legenda e da marca)">
            <ControlesDoGrao />
          </Grupo>
          {/* No video deitado o lugar e do equilibrio: a coluna cabe sem rolar. */}
          {emDuas && !longo && <ResumoDoVideo />}
        </Coluna>
        <Coluna>
          <RostoNoVideoTodo />
          <MarcaDoVideo />
          <ListaDeMarcadores />
          {emDuas && (capitulos ? <Capitulos {...capitulos} /> : atalhos)}
        </Coluna>
        <Coluna>
          {!emDuas && <ResumoDoVideo />}
          {!emDuas && capitulos && <Capitulos {...capitulos} />}
          {!emDuas && atalhos}
        </Coluna>
      </Colunas>

      {/* No pe, e so quando sobra altura: em cima, ela empurrava os grupos para fora da tela. */}
      {(cabe || fila === true) && (
        <section className="flex shrink-0 flex-col gap-2 rounded-lg bg-surface p-3">
          <button
            type="button"
            onClick={() => mostrarFila(!aberta)}
            aria-expanded={aberta}
            title="As cenas em fila, na ordem do vídeo: arraste uma para mudar de lugar"
            className="flex w-fit items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3 hover:text-ink-2"
          >
            Fila de cenas · {quantas}
            <ChevronDown size={12} strokeWidth={1.75} className={aberta ? '' : '-rotate-90'} />
          </button>
          {aberta && <ImageStrip />}
        </section>
      )}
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

/** (2.31) Os capitulos do video longo: os itens do quadro da lista, ou os marcadores com nome. */
function useCapitulos(): { linhas: readonly Capitulo[]; falta: string | null } | null {
  const quadro = useProject((s) => s.quadro)
  const clipes = useProject((s) => s.sobreposicoes)
  const marcadores = useProject((s) => s.marcadores)
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  const longo = useProject((s) => s.formato === 'long')
  return useMemo(() => {
    if (!longo) return null
    const { capitulos, falta } = capitulosDo(quadro, clipes, marcadores, duracao)
    return capitulos.length > 0 ? { linhas: capitulos, falta } : null
  }, [quadro, clipes, marcadores, duracao, longo])
}

function Capitulos({ linhas, falta }: { linhas: readonly Capitulo[]; falta: string | null }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <Grupo
      titulo={`Capítulos do YouTube · ${linhas.length}`}
      dica="Saem do quadro da lista (ou dos marcadores com nome). Cole na descrição do vídeo."
      acao={
        <Botaozinho
          onClick={() => {
            void window.dangai.copyText(textoDosCapitulos(linhas))
            setCopiado(true)
            window.setTimeout(() => setCopiado(false), 1400)
          }}
          title="Copiar para colar na descrição"
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </Botaozinho>
      }
    >
      <ol className="flex max-h-[112px] flex-col gap-0.5 overflow-y-auto" data-capitulos>
        {linhas.map((c) => (
          <li key={`${c.at}-${c.nome}`}>
            <button type="button" onClick={() => useProject.getState().setPlayhead(c.at)} title="Levar a agulha até lá" className="flex w-full items-baseline gap-2 rounded-sm px-1 text-left text-[12px] leading-snug text-ink-2 hover:text-ink">
              <span className="tnum w-9 shrink-0 text-right text-ink-3">{relogio(c.at)}</span>
              <span className="truncate">{c.nome}</span>
            </button>
          </li>
        ))}
      </ol>
      {falta && <p className="text-[11px] leading-snug text-ink-3">{falta}</p>}
    </Grupo>
  )
}

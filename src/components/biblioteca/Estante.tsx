import { useMemo } from 'react'
import { BookOpen, Clapperboard, FolderOpen, History, Tv, type LucideIcon } from 'lucide-react'
import { seriesDaBusca, type ItemDaEstante, type TipoDaEstante } from '@shared/estante'
import { useVisitas } from '@/store/visitas'

const TIPOS: readonly { id: TipoDaEstante; nome: string; icone: LucideIcon }[] = [
  { id: 'anime', nome: 'Animes', icone: Tv },
  { id: 'filme', nome: 'Filmes', icone: Clapperboard },
  { id: 'manga', nome: 'Mangás', icone: BookOpen },
  { id: 'outros', nome: 'Baixados', icone: FolderOpen },
]

const partes = (tipo: TipoDaEstante, n: number): string =>
  tipo === 'anime' ? `${n} ${n === 1 ? 'episódio' : 'episódios'}` : tipo === 'manga' ? `${n} ${n === 1 ? 'capítulo' : 'capítulos'}` : tipo === 'filme' ? 'filme' : `${n} ${n === 1 ? 'pasta' : 'pastas'}`

/**
 * A PRIMEIRA TELA DA BIBLIOTECA (2.30): capas, como numa plataforma de streaming.
 *
 * Era um aviso ("escolha na coluna ao lado") ao lado de uma lista de texto com
 * todos os animes, os episodios e os personagens um embaixo do outro -- "uma lista
 * insana, nao e intuitivo para encontrar o que eu quero". Aqui: o que ele abriu por
 * ultimo no alto, e o resto por capa, separado em animes, filmes, mangas e baixados.
 */
export function Estante({
  itens,
  tipo: escolhido,
  onTipo,
  onAbrir,
}: {
  itens: readonly ItemDaEstante[]
  tipo: TipoDaEstante
  onTipo: (t: TipoDaEstante) => void
  onAbrir: (anime: string, episodio: string | null) => void
}) {
  const visitas = useVisitas((s) => s.lista)
  const porNome = useMemo(() => new Map(itens.map((i) => [i.nome, i])), [itens])
  const recentes = visitas.filter((v) => porNome.has(v.anime)).slice(0, 6)
  const tipos = TIPOS.map((t) => ({ ...t, itens: itens.filter((i) => i.tipos[t.id]) })).filter((t) => t.itens.length > 0)
  const tipo = tipos.find((t) => t.id === escolhido) ?? tipos[0]

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5" data-biblioteca="estante">
      {recentes.length > 0 && (
        <section className="mb-7">
          <h3 className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-ink">
            <History size={14} strokeWidth={1.75} className="text-ink-3" />
            Continuar
          </h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2.5">
            {recentes.map((v) => {
              const item = porNome.get(v.anime)!
              return (
                <button
                  key={v.anime}
                  type="button"
                  onClick={() => {
                    onTipo('anime')
                    onAbrir(v.anime, v.episodio)
                  }}
                  title={v.episodio ? `${v.anime}, ${v.episodio}` : v.anime}
                  className="flex items-center gap-3 rounded-md bg-surface p-1.5 text-left transition-colors hover:bg-elevated"
                >
                  <Capa url={item.capa} className="h-[52px] w-[92px] shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-medium text-ink">{v.anime}</span>
                    <span className="block truncate text-[11px] text-ink-3">{v.episodio ?? 'A série inteira'}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <div role="tablist" aria-label="O que mostrar" className="mb-3 flex items-center gap-1">
        {tipos.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tipo?.id === t.id}
            onClick={() => onTipo(t.id)}
            className={[
              'flex h-8 items-center gap-1.5 rounded-sm px-3 text-[12.5px] transition-colors',
              tipo?.id === t.id ? 'bg-white/[0.1] font-medium text-ink' : 'text-ink-3 hover:bg-white/[0.05] hover:text-ink-2',
            ].join(' ')}
          >
            <t.icone size={14} strokeWidth={1.6} />
            {t.nome}
            <span className="tnum text-[11px] text-ink-3">{t.itens.length}</span>
          </button>
        ))}
      </div>

      {tipo && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(196px,1fr))] gap-x-4 gap-y-5">
          {tipo.itens.map((i) => (
            <button key={i.nome} type="button" onClick={() => {
                onTipo(tipo.id)
                onAbrir(i.nome, null)
              }} title={i.nome} className="group/capa min-w-0 text-left">
              <Capa url={i.capa} className="aspect-video w-full ring-1 ring-inset ring-white/[0.06] transition-transform duration-200 group-hover/capa:scale-[1.02]" />
              <span className="mt-2 block truncate text-[13px] font-medium text-ink-2 group-hover/capa:text-ink">{i.nome}</span>
              <span className="tnum block truncate text-[11px] text-ink-3">
                {partes(tipo.id, i.tipos[tipo.id]!.partes)} · {i.tipos[tipo.id]!.cenas.toLocaleString('pt-BR')} {tipo.id === 'manga' ? 'quadrinhos' : 'cenas'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Digitou o nome de um anime: a serie aparece antes das cenas, a um clique. */
export function SeriesDaBusca({ itens, texto, onAbrir }: { itens: readonly ItemDaEstante[]; texto: string; onAbrir: (anime: string) => void }) {
  const achadas = useMemo(() => seriesDaBusca(itens, texto).slice(0, 6), [itens, texto])
  if (achadas.length === 0) return null
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 pt-3" data-biblioteca="series-da-busca">
      {achadas.map((i) => (
        <button key={i.nome} type="button" onClick={() => onAbrir(i.nome)} title={`Abrir ${i.nome}`} className="flex items-center gap-2.5 rounded-md bg-surface p-1 pr-3 text-left hover:bg-elevated">
          <Capa url={i.capa} className="h-9 w-16 shrink-0" />
          <span className="text-[12.5px] font-medium text-ink">{i.nome}</span>
        </button>
      ))}
    </div>
  )
}

export function Capa({ url, className }: { url: string; className: string }) {
  return (
    <span className={`block overflow-hidden rounded-md bg-elevated ${className}`}>
      {url && <img src={url} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />}
    </span>
  )
}

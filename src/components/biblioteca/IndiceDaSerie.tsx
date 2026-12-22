import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, Sparkles } from 'lucide-react'
import type { LibraryClip } from '@shared/channels'
import { faixasDe, indiceDaSerie, type ParteDaSerie, type TipoDaEstante } from '@shared/estante'

/**
 * O INDICE DE UMA SERIE (2.30), no lugar da lista de texto: a temporada em cima e
 * os episodios numa grade de numeros. Achar o S04E12 de um anime de 170 episodios
 * era rolar 170 linhas; agora sao dois cliques, e tudo cabe na tela.
 */
export function IndiceDaSerie({
  clips,
  serie,
  capa,
  episodio,
  tipo,
  onTipo,
  onEpisodio,
  onVoltar,
  onOrganizar,
}: {
  clips: readonly LibraryClip[]
  serie: string
  capa: string
  /** Chave "S17E42", ou null para a serie inteira. */
  episodio: string | null
  /** A aba: a mesma da estante de onde ele veio (quem clicou num manga quer os capitulos). */
  tipo: TipoDaEstante
  onTipo: (t: TipoDaEstante) => void
  onEpisodio: (chave: string | null) => void
  onVoltar: () => void
  /** O botao direito na serie ou num episodio (OrganizarAnime). */
  onOrganizar: (e: React.MouseEvent, chave?: string) => void
}) {
  const indice = useMemo(() => indiceDaSerie(clips, serie), [clips, serie])
  const { temporadas, capitulos, outros, maisNovo } = indice
  const temFilme = clips.some((c) => c.anime === serie && c.filme)
  const abas: { id: TipoDaEstante; nome: string }[] = [
    ...(temporadas.length > 0 ? [{ id: 'anime' as const, nome: 'Episódios' }] : []),
    ...(capitulos.length > 0 ? [{ id: 'manga' as const, nome: 'Mangá' }] : []),
    ...(outros.length > 0 ? [{ id: temFilme ? ('filme' as const) : ('outros' as const), nome: temFilme ? 'Filme' : 'Outros' }] : []),
  ]

  /** A temporada segue o episodio aberto, tambem quando ele muda por fora (o "ver na biblioteca", o roteiro). */
  const doEpisodio = temporadas.find((x) => x.episodios.some((e) => e.chave === episodio))?.numero ?? null
  const [temporada, setTemporada] = useState<number | null>(doEpisodio)
  useEffect(() => {
    if (doEpisodio !== null) setTemporada(doEpisodio)
  }, [doEpisodio, episodio])

  // O episodio aberto manda na aba; sem ele, a que ele escolheu; e a primeira se a serie nao tem aquela.
  const doAberto: TipoDaEstante | null = doEpisodio !== null ? 'anime' : episodio && capitulos.some((c) => c.chave === episodio) ? 'manga' : null
  const [espiando, setEspiando] = useState<TipoDaEstante | null>(null)
  useEffect(() => setEspiando(null), [serie, episodio])
  const abaAtual = (abas.find((x) => x.id === (espiando ?? doAberto ?? tipo)) ?? abas[0])?.id
  const irParaAba = (id: TipoDaEstante): void => {
    setEspiando(id)
    onTipo(id)
  }
  // Sem escolha, a temporada mais nova: e a do episodio recem-cortado.
  const t = temporadas.find((x) => x.numero === temporada) ?? temporadas.at(-1)
  const clicar = (chave: string): void => onEpisodio(episodio === chave ? null : chave)

  return (
    <nav className="flex w-[238px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-line p-3" data-biblioteca="indice">
      <button type="button" onClick={onVoltar} className="-ml-1 flex h-7 w-fit items-center gap-1 rounded-sm pr-2 pl-1 text-[12px] text-ink-3 hover:bg-white/[0.05] hover:text-ink">
        <ChevronLeft size={14} strokeWidth={1.75} />
        Todas as séries
      </button>

      <button
        type="button"
        onClick={() => onEpisodio(null)}
        onContextMenu={(e) => onOrganizar(e)}
        title="A série inteira. Botão direito: juntar, temporada, personagens…"
        aria-pressed={episodio === null}
        className="relative h-[92px] shrink-0 overflow-hidden rounded-md bg-elevated text-left"
      >
        {capa && <img src={capa} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover opacity-70" />}
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <span className="absolute inset-x-2.5 bottom-2">
          <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-white">{serie}</span>
        </span>
        {episodio === null && <span className="absolute inset-0 rounded-md ring-2 ring-inset ring-accent" />}
      </button>

      {abas.length > 1 && (
        <div role="tablist" className="flex gap-0.5 rounded-sm bg-surface p-0.5">
          {abas.map((a) => (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={abaAtual === a.id}
              onClick={() => irParaAba(a.id)}
              className={['h-7 flex-1 rounded-[6px] text-[11.5px]', abaAtual === a.id ? 'bg-white/[0.12] font-medium text-ink' : 'text-ink-3 hover:text-ink-2'].join(' ')}
            >
              {a.nome}
            </button>
          ))}
        </div>
      )}

      {abaAtual === 'anime' && t && (
        <>
          {maisNovo && temporadas.reduce((n, x) => n + x.episodios.length, 0) > 12 && (
            <button
              type="button"
              onClick={() => onEpisodio(maisNovo.chave)}
              aria-pressed={episodio === maisNovo.chave}
              title="O episódio de número mais alto: em geral, o último que você cortou"
              className={['flex h-8 shrink-0 items-center gap-2 rounded-sm px-2.5 text-[12px]', episodio === maisNovo.chave ? 'bg-accent-dim text-ink' : 'bg-surface text-ink-2 hover:bg-elevated hover:text-ink'].join(' ')}
            >
              <Sparkles size={13} strokeWidth={1.6} className="text-accent" />
              Mais novo
              <span className="tnum ml-auto text-[11px] text-ink-3">{maisNovo.chave}</span>
            </button>
          )}
          {temporadas.length > 1 && (
            <div className="flex flex-wrap gap-1" aria-label="Temporadas">
              {temporadas.map((x) => (
                <button
                  key={x.numero}
                  type="button"
                  onClick={() => setTemporada(x.numero)}
                  aria-pressed={x === t}
                  title={`${x.numero === 0 ? 'Especiais' : `Temporada ${x.numero}`}: ${x.episodios.length} episódios`}
                  className={['tnum h-7 rounded-sm px-2.5 text-[11.5px]', x === t ? 'bg-white/[0.14] font-medium text-ink' : 'bg-surface text-ink-3 hover:text-ink'].join(' ')}
                >
                  {x.numero === 0 ? 'Especiais' : `T${x.numero}`}
                </button>
              ))}
            </div>
          )}
          <Numeros key={`${serie}-${t.numero}`} partes={t.episodios} atual={episodio} onClicar={clicar} onMenu={onOrganizar} />
        </>
      )}
      {abaAtual === 'manga' && <Numeros key={`${serie}-manga`} partes={capitulos} atual={episodio} onClicar={clicar} />}
      {(abaAtual === 'outros' || abaAtual === 'filme') && outros.map((p) => <LinhaDaParte key={p.chave} parte={p} ativa={episodio === p.chave} onClick={() => clicar(p.chave)} onMenu={(e) => onOrganizar(e, p.chave)} />)}
    </nav>
  )
}

/** Os numeros em quadradinhos, em faixas de 50 quando sao muitos; o que nao tem numero vira linha. */
function Numeros({ partes, atual, onClicar, onMenu }: { partes: readonly ParteDaSerie[]; atual: string | null; onClicar: (chave: string) => void; onMenu?: (e: React.MouseEvent, chave: string) => void }) {
  const comNumero = useMemo(() => partes.filter((p) => p.numero !== null), [partes])
  const semNumero = partes.filter((p) => p.numero === null)
  const faixas = useMemo(() => faixasDe(comNumero), [comNumero])
  const doAtual = faixas.findIndex((f) => f.partes.some((p) => p.chave === atual))
  const [faixa, setFaixa] = useState(doAtual >= 0 ? doAtual : faixas.length - 1)
  useEffect(() => {
    if (doAtual >= 0) setFaixa(doAtual)
  }, [doAtual])
  const aberta = faixas[Math.min(faixa, faixas.length - 1)]

  return (
    <>
      {faixas.length > 1 && (
        <div className="grid grid-cols-3 gap-1" aria-label="Faixas de episódios">
          {faixas.map((f, i) => (
            <button
              key={f.nome}
              type="button"
              onClick={() => setFaixa(i)}
              aria-pressed={f === aberta}
              className={['tnum h-6 rounded-sm text-[11px]', f === aberta ? 'bg-white/[0.14] text-ink' : 'text-ink-3 hover:bg-white/[0.05] hover:text-ink'].join(' ')}
            >
              {f.nome}
            </button>
          ))}
        </div>
      )}
      {comNumero.length > 0 && (
        <div className="grid grid-cols-5 gap-1">
          {aberta?.partes.map((p) => (
            <button
              key={p.chave}
              type="button"
              onClick={() => onClicar(p.chave)}
              onContextMenu={onMenu ? (e) => onMenu(e, p.chave) : undefined}
              aria-pressed={atual === p.chave}
              title={`${p.nome} · ${p.cenas.toLocaleString('pt-BR')} cenas${onMenu ? '. Botão direito: juntar, temporada, personagens…' : ''}`}
              className={['tnum h-8 rounded-sm text-[12px] transition-colors', atual === p.chave ? 'bg-accent font-semibold text-white' : 'bg-surface text-ink-2 hover:bg-elevated hover:text-ink'].join(' ')}
            >
              {p.numero}
            </button>
          ))}
        </div>
      )}
      {semNumero.map((p) => (
        <LinhaDaParte key={p.chave} parte={p} ativa={atual === p.chave} onClick={() => onClicar(p.chave)} />
      ))}
    </>
  )
}

function LinhaDaParte({ parte, ativa, onClick, onMenu }: { parte: ParteDaSerie; ativa: boolean; onClick: () => void; onMenu?: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onMenu}
      aria-pressed={ativa}
      title={parte.nome}
      className={['-mt-2 flex min-h-8 items-center gap-2 rounded-sm px-2.5 text-left text-[12px]', ativa ? 'bg-accent font-medium text-white' : 'bg-surface text-ink-2 hover:bg-elevated hover:text-ink'].join(' ')}
    >
      <span className="min-w-0 flex-1 truncate">{parte.nome}</span>
      <span className={['tnum shrink-0 text-[10px]', ativa ? 'text-white/70' : 'text-ink-3'].join(' ')}>{parte.cenas.toLocaleString('pt-BR')}</span>
    </button>
  )
}

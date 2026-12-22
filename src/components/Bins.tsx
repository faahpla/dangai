import { useEffect, useMemo, useRef, useState } from 'react'
import {
  FileAudio,
  FileImage,
  FileVideo,
  Folder,
  FolderOpen,
  ChevronRight,
  LayoutList,
  FolderX,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { classifyFile, type ArquivoDaBin } from '@shared/channels'
import { useProject } from '@/store/project'
import {
  adicionarArquivos,
  apagarBin,
  criarBin,
  desligarPasta,
  ligarPasta,
  renomearBin,
  tirarArquivo,
} from '@/store/bins'
import { caminhosDoArraste, iniciarArraste } from './arrastar'

/**
 * As POWER BINS: o acervo dele, a um arraste da linha do tempo.
 *
 * "Uma funcao tipo as Power Bins do DaVinci, nessas bins eu colocaria todos os
 * meus SFX, e seria mais facil de fazer o drag and drop onde eu quero." Cada
 * bin junta arquivos soltos e, se quiser, uma pasta inteira -- que e relida
 * sozinha. O que esta aqui se arrasta para a faixa de SFX, para as faixas de
 * audio e para a faixa de video, do mesmo jeito que se arrasta do Explorer.
 *
 * Moram nas configuracoes: valem para todo projeto, e nada aqui suja o video.
 */

type Filtro = 'tudo' | 'audio' | 'video' | 'image'

const ICONE = { audio: FileAudio, video: FileVideo, image: FileImage } as const

export function Bins() {
  const bins = useProject((s) => s.bins)
  const [ativa, setAtiva] = useState<string | null>(null)
  const [daPasta, setDaPasta] = useState<Record<string, ArquivoDaBin[]>>({})
  const [lendo, setLendo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('tudo')
  const [busca, setBusca] = useState('')
  const [nomeando, setNomeando] = useState<'nova' | 'renomear' | null>(null)
  const [nome, setNome] = useState('')
  const [sobre, setSobre] = useState(false)
  const [tocando, setTocando] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  /*
   * POR SUBPASTAS (27/11): "quero organizar por humor/triste/feliz e nao
   * consigo porque fica tudo junto". A bin ligada a uma pasta mostra as
   * subpastas dela para entrar, como no Explorer; `sub` e onde ele esta
   * ('' = a pasta da bin). "Tudo junto" volta a lista corrida de antes.
   */
  const [sub, setSub] = useState('')
  const [tudoJunto, setTudoJunto] = useState(false)

  const bin = bins.find((b) => b.id === ativa) ?? bins[0] ?? null
  useEffect(() => setSub(''), [bin?.id, bin?.pasta])

  // A pasta da bin e relida ao abrir a bin: largar um som la ja o traz.
  const lerPasta = async (pasta: string): Promise<void> => {
    setLendo(true)
    setErro(null)
    const r = await window.dangai.listarPasta(pasta)
    setLendo(false)
    if (r.ok) setDaPasta((atual) => ({ ...atual, [pasta]: r.value }))
    else setErro(r.error)
  }
  useEffect(() => {
    if (bin?.pasta && !daPasta[bin.pasta]) void lerPasta(bin.pasta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bin?.pasta])

  const porPastas = Boolean(bin?.pasta) && !tudoJunto
  const { itens, subpastas } = useMemo((): { itens: ArquivoDaBin[]; subpastas: { nome: string; quantos: number }[] } => {
    if (!bin) return { itens: [], subpastas: [] }
    const soltos: ArquivoDaBin[] = bin.arquivos.flatMap((path) => {
      const tipo = classifyFile(path)
      return tipo === 'audio' || tipo === 'video' || tipo === 'image'
        ? [{ path, nome: path.split(/[\\/]/).pop() ?? path, tipo }]
        : []
    })
    const vistos = new Set(soltos.map((a) => a.path))
    const daPastaDela = (bin.pasta ? (daPasta[bin.pasta] ?? []) : []).filter((a) => !vistos.has(a.path))
    const termo = busca.trim().toLowerCase()
    const passa = (a: ArquivoDaBin): boolean =>
      (filtro === 'tudo' || a.tipo === filtro) && (!termo || a.nome.toLowerCase().includes(termo))
    if (!porPastas || !bin.pasta) return { itens: [...soltos, ...daPastaDela].filter(passa), subpastas: [] }

    // Onde cada arquivo mora, relativo a pasta da bin ("Humor/Triste").
    const dentro = daPastaDela.map((a) => ({ a, dir: subpastaDe(bin.pasta!, a.path) }))
    const prefixo = sub ? `${sub}/` : ''
    const abaixo = dentro.filter(({ dir }) => dir === sub || dir.startsWith(prefixo))
    // Buscando, procura em tudo o que esta abaixo de onde ele esta.
    if (termo) return { itens: [...(sub ? [] : soltos), ...abaixo.map(({ a }) => a)].filter(passa), subpastas: [] }
    const contagem = new Map<string, number>()
    for (const { a, dir } of abaixo) {
      if (dir === sub || !passa(a)) continue
      const proxima = dir.slice(prefixo.length).split('/')[0]!
      contagem.set(proxima, (contagem.get(proxima) ?? 0) + 1)
    }
    return {
      // Os soltos (adicionados a mao) ficam na raiz da bin.
      itens: [...(sub ? [] : soltos), ...abaixo.filter(({ dir }) => dir === sub).map(({ a }) => a)].filter(passa),
      subpastas: [...contagem.entries()]
        .sort((x, y) => x[0].localeCompare(y[0], 'pt-BR', { numeric: true }))
        .map(([nome, quantos]) => ({ nome, quantos })),
    }
  }, [bin, daPasta, filtro, busca, porPastas, sub])

  const ouvir = async (path: string): Promise<void> => {
    const el = audio.current
    if (!el) return
    if (tocando === path) {
      el.pause()
      setTocando(null)
      return
    }
    const r = await window.dangai.libraryClipUrl(path)
    if (!r.ok) return
    el.src = r.value
    el.currentTime = 0
    void el.play().catch(() => undefined)
    setTocando(path)
  }

  const confirmarNome = (): void => {
    if (nomeando === 'nova') {
      const id = criarBin(nome)
      if (id) setAtiva(id)
    } else if (nomeando === 'renomear' && bin) {
      renomearBin(bin.id, nome)
    }
    setNomeando(null)
    setNome('')
  }

  return (
    <div className="enter flex min-h-0 flex-1 gap-3">
      <audio ref={audio} onEnded={() => setTocando(null)} className="hidden" />

      {/* As bins. */}
      <div className="flex w-[200px] shrink-0 flex-col gap-0.5 overflow-y-auto rounded-lg bg-surface p-2.5">
        <span className="mb-1.5 px-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-3">Bins</span>
        {bins.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setAtiva(b.id)}
            className={[
              'flex h-8 shrink-0 items-center justify-between gap-2 rounded-sm px-2.5 text-left text-[12.5px] transition-colors',
              bin?.id === b.id ? 'bg-white/[0.1] font-medium text-ink' : 'text-ink-2 hover:bg-white/[0.05] hover:text-ink',
            ].join(' ')}
          >
            <span className="min-w-0 truncate">{b.nome}</span>
            {b.pasta && <FolderOpen size={11} strokeWidth={1.5} className="shrink-0 text-ink-3" />}
          </button>
        ))}
        {nomeando === 'nova' ? (
          <input
            autoFocus
            value={nome}
            maxLength={40}
            placeholder="Nome da bin"
            onChange={(e) => setNome(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Enter') confirmarNome()
              if (e.key === 'Escape') setNomeando(null)
            }}
            onBlur={confirmarNome}
            className="rounded-sm border border-accent bg-elevated px-2 py-1 text-[12px] text-ink focus:outline-none"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setNome('')
              setNomeando('nova')
            }}
            className="mt-1 flex h-8 shrink-0 items-center gap-1.5 rounded-sm px-2.5 text-[12px] text-ink-3 hover:bg-white/[0.05] hover:text-ink"
          >
            <Plus size={13} strokeWidth={1.6} />
            Nova bin
          </button>
        )}
      </div>

      {/* O conteudo da bin escolhida. Soltar arquivos aqui os poe nela. */}
      <div
        onDragOver={(e) => {
          if (!bin) return
          e.preventDefault()
          setSobre(true)
        }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => {
          setSobre(false)
          if (!bin) return
          const caminhos = caminhosDoArraste(e).filter((p) => {
            const t = classifyFile(p)
            return t === 'audio' || t === 'video' || t === 'image'
          })
          if (caminhos.length === 0) return
          e.preventDefault()
          e.stopPropagation()
          adicionarArquivos(bin.id, caminhos)
        }}
        className={[
          'flex min-w-0 flex-1 flex-col gap-2.5 rounded-lg p-3',
          sobre ? 'bg-accent-dim ring-1 ring-inset ring-accent' : 'bg-surface',
        ].join(' ')}
      >
        {!bin ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="max-w-[420px] text-[12.5px] leading-relaxed text-ink-3">
              Guarde aqui os seus sons, músicas e vídeos: uma bin pode ter arquivos soltos ou ser uma pasta inteira do PC. Depois é só arrastar para a linha do tempo.
            </p>
            <button
              type="button"
              onClick={() => {
                setNome('')
                setNomeando('nova')
              }}
              className="flex h-9 items-center gap-1.5 rounded-sm bg-white/[0.1] px-4 text-[13px] font-medium text-ink hover:bg-white/[0.16]"
            >
              <Plus size={14} strokeWidth={1.75} />
              Criar a primeira bin
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              {nomeando === 'renomear' ? (
                <input
                  autoFocus
                  value={nome}
                  maxLength={40}
                  onChange={(e) => setNome(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') confirmarNome()
                    if (e.key === 'Escape') setNomeando(null)
                  }}
                  onBlur={confirmarNome}
                  className="w-40 rounded-sm border border-accent bg-elevated px-2 py-1 text-[12px] text-ink focus:outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNome(bin.nome)
                    setNomeando('renomear')
                  }}
                  title="Clique para renomear"
                  className="text-[13px] font-medium text-ink hover:text-accent"
                >
                  {bin.nome}
                </button>
              )}
              <div className="flex-1" />
              <Botao
                onClick={async () => {
                  const r = await window.dangai.pickFiles()
                  if (r.ok && r.value.length > 0) adicionarArquivos(bin.id, r.value)
                }}
              >
                <Plus size={11} strokeWidth={1.5} /> Arquivos
              </Botao>
              {bin.pasta ? (
                <>
                  <Botao onClick={() => void lerPasta(bin.pasta!)} titulo={`Reler ${bin.pasta}`}>
                    <RefreshCw size={11} strokeWidth={1.5} className={lendo ? 'animate-spin' : ''} /> Reler pasta
                  </Botao>
                  <Botao onClick={() => desligarPasta(bin.id)} titulo="Os arquivos soltos ficam">
                    <FolderX size={11} strokeWidth={1.5} /> Desligar pasta
                  </Botao>
                </>
              ) : (
                <Botao onClick={() => void ligarPasta(bin.id)} titulo="A bin passa a mostrar tudo que estiver na pasta">
                  <FolderOpen size={11} strokeWidth={1.5} /> Ligar a uma pasta
                </Botao>
              )}
              <Botao
                onClick={() => {
                  apagarBin(bin.id)
                  setAtiva(null)
                }}
                titulo="Apaga a bin, não os arquivos"
              >
                <Trash2 size={11} strokeWidth={1.5} />
              </Botao>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="flex gap-0.5 rounded-sm bg-elevated p-0.5">
                {(['tudo', 'audio', 'video', 'image'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFiltro(f)}
                    aria-pressed={filtro === f}
                    className={['h-7 rounded-[6px] px-3 text-[12px]', filtro === f ? 'bg-white/[0.14] font-medium text-ink' : 'text-ink-3 hover:text-ink-2'].join(' ')}
                  >
                    {{ tudo: 'Tudo', audio: 'Áudio', video: 'Vídeo', image: 'Imagem' }[f]}
                  </button>
                ))}
              </div>
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder="Buscar"
                className="ml-auto h-8 w-56 rounded-sm bg-elevated px-2.5 text-[12px] text-ink placeholder:text-ink-3 focus:outline-none focus:ring-1 focus:ring-inset focus:ring-line-strong"
              />
            </div>

            {bin.pasta && (
              <div className="flex min-w-0 items-center gap-1 text-[12px]" data-bin="caminho">
                {porPastas ? (
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
                    {['', ...sub.split('/').filter(Boolean).map((_, i, l) => l.slice(0, i + 1).join('/'))].map((alvo, i, l) => (
                      <span key={alvo || '.'} className="flex items-center gap-0.5">
                        {i > 0 && <ChevronRight size={11} strokeWidth={1.5} className="text-ink-3" />}
                        <button
                          type="button"
                          onClick={() => setSub(alvo)}
                          disabled={i === l.length - 1}
                          className={[
                            'rounded-sm px-1 py-0.5',
                            i === l.length - 1 ? 'font-medium text-ink' : 'text-ink-3 hover:bg-elevated hover:text-ink',
                          ].join(' ')}
                        >
                          {alvo ? alvo.split('/').pop() : nomeDaPasta(bin.pasta!)}
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="flex-1 text-ink-3">Tudo junto, de todas as subpastas</span>
                )}
                <button
                  type="button"
                  onClick={() => setTudoJunto((v) => !v)}
                  title={porPastas ? 'Mostrar os arquivos de todas as subpastas numa lista só' : 'Navegar pelas subpastas'}
                  className="flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2 text-[11.5px] text-ink-3 hover:bg-white/[0.05] hover:text-ink"
                >
                  {porPastas ? <LayoutList size={11} strokeWidth={1.5} /> : <Folder size={11} strokeWidth={1.5} />}
                  {porPastas ? 'Tudo junto' : 'Por pastas'}
                </button>
              </div>
            )}

            {erro && <p className="text-[11px] text-danger">{erro}</p>}

            <div className="min-h-0 flex-1 overflow-y-auto">
              {subpastas.length > 0 && (
                <div className="mb-1 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-1.5" data-bin="subpastas">
                  {subpastas.map((p) => (
                    <button
                      key={p.nome}
                      type="button"
                      onClick={() => setSub(sub ? `${sub}/${p.nome}` : p.nome)}
                      title={`Abrir ${p.nome}`}
                      className="flex h-9 items-center gap-2 rounded-sm bg-elevated px-2.5 text-left hover:bg-white/[0.1]"
                    >
                      <Folder size={14} strokeWidth={1.5} className="shrink-0 text-ink-3" />
                      <span className="min-w-0 flex-1 truncate text-[12px] text-ink">{p.nome}</span>
                      <span className="tnum shrink-0 text-[10px] text-ink-3">{p.quantos}</span>
                    </button>
                  ))}
                </div>
              )}
              {itens.length === 0 && subpastas.length > 0 ? null : itens.length === 0 ? (
                <p className="px-1 py-6 text-center text-[11px] text-ink-3">
                  {lendo ? 'Lendo a pasta...' : 'Vazia. Solte arquivos aqui, ou ligue a bin a uma pasta.'}
                </p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-1.5">
                  {itens.map((a) => {
                    const Icone = ICONE[a.tipo]
                    const solto = bin.arquivos.includes(a.path)
                    return (
                      <div
                        key={a.path}
                        draggable
                        onDragStart={(e) => iniciarArraste(e, [a.path])}
                        title={`${a.path}\nArraste para a linha do tempo`}
                        className={['group/item flex h-9 cursor-grab items-center gap-2 rounded-sm px-1.5', tocando === a.path ? 'bg-accent-dim' : 'bg-elevated hover:bg-white/[0.1]'].join(' ')}
                      >
                        {a.tipo === 'audio' ? (
                          <button
                            type="button"
                            onClick={() => void ouvir(a.path)}
                            aria-label={tocando === a.path ? `Parar ${a.nome}` : `Ouvir ${a.nome}`}
                            className="grid size-7 shrink-0 place-items-center rounded-full bg-white/[0.06] text-ink-2 hover:bg-white/[0.16] hover:text-ink"
                          >
                            {tocando === a.path ? <Pause size={12} strokeWidth={1.75} className="text-accent" /> : <Play size={12} strokeWidth={1.75} />}
                          </button>
                        ) : (
                          <Icone size={15} strokeWidth={1.5} className="mx-1.5 shrink-0 text-ink-3" />
                        )}
                        <span className="min-w-0 flex-1 truncate text-[12px] text-ink-2">{a.nome}</span>
                        {solto && (
                          <button
                            type="button"
                            onClick={() => tirarArquivo(bin.id, a.path)}
                            aria-label={`Tirar ${a.nome} da bin`}
                            className="grid size-6 shrink-0 place-items-center text-ink-3 opacity-0 hover:text-danger focus-visible:opacity-100 group-hover/item:opacity-100"
                          >
                            <X size={12} strokeWidth={1.75} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <p className="text-[11px] text-ink-3">
              Arraste para a faixa de SFX, para uma faixa de áudio ou para a faixa de vídeo.
              {bin.pasta ? ` Pasta: ${bin.pasta}` : ''}
            </p>
          </>
        )}
      </div>
    </div>
  )
}

/** A subpasta de um arquivo, relativa a pasta da bin, com "/" ('' = na propria pasta). */
export function subpastaDe(pasta: string, arquivo: string): string {
  const base = pasta.split(/[\\/]/).filter(Boolean)
  const partes = arquivo.split(/[\\/]/).filter(Boolean).slice(0, -1)
  const mesma = base.every((p, i) => (partes[i] ?? '').toLowerCase() === p.toLowerCase())
  return mesma ? partes.slice(base.length).join('/') : ''
}

function nomeDaPasta(pasta: string): string {
  return pasta.split(/[\\/]/).filter(Boolean).pop() ?? 'Pasta'
}

function Botao({
  onClick,
  titulo,
  children,
}: {
  onClick: () => void
  titulo?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={titulo}
      className="flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-[12px] text-ink-2 hover:bg-white/[0.06] hover:text-ink"
    >
      {children}
    </button>
  )
}

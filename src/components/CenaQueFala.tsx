import { useEffect, useMemo, useRef, useState } from 'react'
import { MessageSquareQuote, Pause, Play } from 'lucide-react'
import { ancorasDa, falasNoTrecho, MENOR_FALA_SEC, pedacosDe, totalDas, trechoSugerido, type ContinuacaoDaCena, type FalaDaCena } from '@shared/cena-fala'
import { useProject } from '@/store/project'
import { Interruptor, Segmentos } from './painel'
import { Janela } from './RevisarCena'

/**
 * (2.31) DEIXAR A CENA FALAR: a cena do bloco e as seguintes do episodio, numa
 * fita. Ele escolhe de onde ate onde (gruda nas trocas de cena e nas pontas das
 * falas), ve e ouve antes, e decide se a fala vira texto e o que a musica faz.
 */

const seg = (x: number): string => `${x.toFixed(1).replace('.', ',')} s`

export function CenaQueFala({ indice, path, inicioDoClipe, aoFechar }: { indice: number; path: string; inicioDoClipe: number; aoFechar: () => void }) {
  const deixar = useProject((s) => s.deixarACenaFalar)
  const temMusica = useProject((s) => s.trilhas.length > 0)
  const [lista, setLista] = useState<ContinuacaoDaCena | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [de, setDe] = useState(0)
  const [ate, setAte] = useState(0)
  const [escrever, setEscrever] = useState(false)
  const [musica, setMusica] = useState<'para' | 'baixa'>('para')
  const [corrigido, setCorrigido] = useState<Record<string, string>>({})

  useEffect(() => {
    let vale = true
    void window.dangai.continuacaoDaCena(path).then((r) => {
      if (!vale) return
      if (!r.ok) {
        setErro(r.error)
        return
      }
      const c = r.value
      const sugere = trechoSugerido(c, inicioDoClipe)
      setLista(c)
      setDe(sugere.de)
      setAte(sugere.ate)
      setEscrever(c.idioma === 'pt')
    })
    return () => {
      vale = false
    }
  }, [path, inicioDoClipe])

  const falas = useMemo(() => (lista ? falasNoTrecho(lista.falas, de, ate) : []), [lista, de, ate])
  const chave = (f: FalaDaCena): string => f.texto
  const dura = ate - de

  return (
    <Janela titulo="Deixar a cena falar" aoFechar={aoFechar} largura={760}>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 py-4" data-cena-fala>
        {erro && <p className="py-8 text-center text-[12px] text-ink-2">{erro}</p>}
        {!erro && !lista && <p className="py-8 text-center text-[12px] text-ink-3">Abrindo a cena e as seguintes...</p>}
        {lista && (
          <>
            <Tocador lista={lista} de={de} ate={ate} setDe={setDe} setAte={setAte} />
            <div className="grid grid-cols-2 gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <Interruptor ligado={escrever && falas.length > 0} onChange={setEscrever} title="A fala do anime vira um texto embaixo da cena, que dá para mudar depois">
                  Escrever a fala na tela
                </Interruptor>
                {falas.length === 0 ? (
                  <p className="text-[11px] leading-snug text-ink-3">{lista.falas.length > 0 ? 'Ninguém fala neste pedaço.' : 'Não achei a legenda deste episódio. A cena entra só com o som.'}</p>
                ) : (
                  <div className="flex max-h-[112px] flex-col gap-1 overflow-y-auto">
                    {falas.slice(0, 8).map((f) => (
                      <input
                        key={`${f.inicio}-${chave(f)}`}
                        value={corrigido[chave(f)] ?? f.texto}
                        onChange={(e) => setCorrigido((c) => ({ ...c, [chave(f)]: e.target.value }))}
                        disabled={!escrever}
                        aria-label={f.quem ? `Fala de ${f.quem}` : 'Fala'}
                        title={f.quem ? `${f.quem} (dá para corrigir aqui)` : 'Dá para corrigir aqui'}
                        className="h-7 shrink-0 rounded-sm border border-line bg-elevated px-2 text-[12px] text-ink outline-none focus:border-accent disabled:opacity-45"
                      />
                    ))}
                  </div>
                )}
                {lista.idioma === 'outra' && falas.length > 0 && <p className="text-[11px] leading-snug text-ink-3">Este episódio não tem legenda em português. Ligue e escreva a tradução.</p>}
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-[12px] text-ink-2">A sua música, enquanto isso</span>
                <div className={temMusica ? 'flex' : 'pointer-events-none flex opacity-40'}>
                  <Segmentos<'para' | 'baixa'>
                    opcoes={[
                      { valor: 'para', rotulo: 'Para', title: 'A música some e volta junto com a narração' },
                      { valor: 'baixa', rotulo: 'Fica baixinha', title: 'A música continua por baixo da cena, bem mais baixa' },
                    ]}
                    ativo={(v) => v === musica}
                    onChange={setMusica}
                  />
                </div>
                <p className="text-[11px] leading-snug text-ink-3">{temMusica ? 'A narração, as cenas e as legendas de depois andam junto.' : 'Este projeto ainda não tem música.'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-line pt-3">
              <span className="flex-1 text-[12px] text-ink-2">
                A narração espera <b className="tnum text-ink">{seg(dura)}</b> no fim deste bloco.
              </span>
              <button type="button" onClick={aoFechar} className="lift rounded-sm border border-line bg-elevated px-3 py-1.5 text-[12px] text-ink-2 hover:text-ink">
                Cancelar
              </button>
              <button
                type="button"
                data-confirmar
                disabled={dura < MENOR_FALA_SEC - 0.01}
                onClick={() => {
                  aoFechar()
                  void deixar({
                    indice,
                    pedacos: pedacosDe(lista.cenas, de, ate),
                    falas: escrever ? falas.map((f) => ({ ...f, texto: (corrigido[chave(f)] ?? f.texto).trim() })).filter((f) => f.texto !== '') : [],
                    musica,
                  })
                }}
                className="lift inline-flex items-center gap-1.5 rounded-sm border border-accent bg-accent-dim px-3 py-1.5 text-[12px] font-medium text-ink disabled:opacity-40"
              >
                <MessageSquareQuote size={13} strokeWidth={1.75} />
                Deixar falar
              </button>
            </div>
          </>
        )}
      </div>
    </Janela>
  )
}

/** A imagem com som, a fita das cenas e as duas alcas. */
function Tocador({ lista, de, ate, setDe, setAte }: { lista: ContinuacaoDaCena; de: number; ate: number; setDe: (t: number) => void; setAte: (t: number) => void }) {
  const { cenas, falas } = lista
  const total = totalDas(cenas)
  const comecos = useMemo(() => cenas.map((_, i) => totalDas(cenas.slice(0, i))), [cenas])
  const ancoras = useMemo(() => ancorasDa(cenas, falas), [cenas, falas])
  const videos = useRef<(HTMLVideoElement | null)[]>([])
  const fita = useRef<HTMLDivElement | null>(null)
  const [agora, setAgora] = useState(de)
  const [tocando, setTocando] = useState(false)
  const qual = (t: number): number => Math.max(0, comecos.findLastIndex((c) => t >= c - 1e-3))
  const atual = qual(Math.min(agora, total - 0.02))

  const ir = (t: number): void => {
    const alvo = Math.max(0, Math.min(total - 0.02, t))
    videos.current.forEach((v) => v?.pause())
    setTocando(false)
    setAgora(alvo)
    const i = qual(alvo)
    const v = videos.current[i]
    if (v) v.currentTime = alvo - comecos[i]!
  }

  // Tocando: quem manda e o video da vez; no fim dele entra o seguinte, que ja esta carregado.
  useEffect(() => {
    if (!tocando) return
    let quadro = 0
    let i = qual(agora)
    const passo = (): void => {
      const v = videos.current[i]
      if (v) {
        const t = comecos[i]! + v.currentTime
        if (t >= ate - 0.02) {
          v.pause()
          setAgora(ate)
          setTocando(false)
          return
        }
        if ((v.ended || v.currentTime >= cenas[i]!.durationSec - 0.03) && i + 1 < cenas.length) {
          v.pause()
          i++
          const n = videos.current[i]
          if (n) {
            n.currentTime = 0
            void n.play().catch(() => setTocando(false))
          }
          setAgora(comecos[i]!)
        } else setAgora(t)
      }
      quadro = requestAnimationFrame(passo)
    }
    quadro = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(quadro)
    // `agora` de fora de proposito: so interessa onde estava ao apertar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tocando, ate, cenas, comecos])

  const tocar = (): void => {
    if (tocando) {
      videos.current.forEach((v) => v?.pause())
      setTocando(false)
      return
    }
    const t = agora < de - 0.01 || agora >= ate - 0.05 ? de : agora
    ir(t)
    const v = videos.current[qual(t)]
    if (v) void v.play().then(() => setTocando(true)).catch(() => setTocando(false))
  }

  const mexer = (lado: 'de' | 'ate', bruto: number, livre: boolean): void => {
    const perto = livre ? undefined : ancoras.find((a) => Math.abs(a - bruto) < (total / 700) * 7)
    const t = perto ?? bruto
    if (lado === 'de') {
      const v = Math.max(0, Math.min(t, ate - MENOR_FALA_SEC))
      setDe(v)
      ir(v)
    } else {
      const v = Math.min(total, Math.max(t, de + MENOR_FALA_SEC))
      setAte(v)
      ir(v - 0.04)
    }
  }

  const arrastar = (lado: 'de' | 'ate') => (e: React.PointerEvent<HTMLButtonElement>): void => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.focus()
    const alca = e.currentTarget
    alca.setPointerCapture(e.pointerId)
    const caixa = fita.current!.getBoundingClientRect()
    const mover = (m: PointerEvent): void => mexer(lado, ((m.clientX - caixa.left) / caixa.width) * total, m.altKey)
    const soltar = (): void => {
      alca.removeEventListener('pointermove', mover)
      alca.removeEventListener('pointerup', soltar)
      alca.removeEventListener('pointercancel', soltar)
    }
    alca.addEventListener('pointermove', mover)
    alca.addEventListener('pointerup', soltar)
    alca.addEventListener('pointercancel', soltar)
  }

  const pct = (t: number): string => `${(t / total) * 100}%`
  const falando = falas.find((f) => agora >= f.inicio && agora < f.fim)

  const alca = (lado: 'de' | 'ate') => (
    <button
      type="button"
      role="slider"
      data-alca-fala={lado}
      aria-label={lado === 'de' ? 'Onde a cena começa' : 'Onde a cena acaba'}
      aria-valuemin={0}
      aria-valuemax={Number(total.toFixed(2))}
      aria-valuenow={Number((lado === 'de' ? de : ate).toFixed(2))}
      title={`${lado === 'de' ? 'Começo' : 'Fim'}: arraste (gruda nas trocas de cena e nas falas; com Alt, livre). Setas: um quadro.`}
      onPointerDown={arrastar(lado)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        e.stopPropagation()
        mexer(lado, (lado === 'de' ? de : ate) + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.5 : 1001 / 24000), true)
      }}
      className="absolute -inset-y-1 z-10 w-2.5 cursor-ew-resize rounded-[3px] bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
      style={{ left: `calc(${pct(lado === 'de' ? de : ate)} - ${lado === 'de' ? 0 : 10}px)` }}
    />
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto aspect-video h-[300px] max-w-full overflow-hidden rounded-md bg-black" onClick={tocar}>
        {cenas.map((c, i) => (
          <video
            key={c.path}
            ref={(v) => {
              videos.current[i] = v
            }}
            // So a da vez e a seguinte carregam inteiras.
            src={i === atual || i === atual + 1 ? c.url : undefined}
            preload="auto"
            className="absolute inset-0 size-full object-contain"
            style={{ opacity: i === atual ? 1 : 0 }}
            onLoadedMetadata={(e) => {
              if (i === atual && !tocando) e.currentTarget.currentTime = Math.max(0, agora - comecos[i]!)
            }}
          />
        ))}
        {falando && (
          <p className="pointer-events-none absolute inset-x-6 bottom-3 text-center text-[14px] font-semibold leading-tight text-white" style={{ textShadow: '0 0 4px #000, 0 1px 3px #000' }}>
            {falando.texto}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2.5">
        <button type="button" onClick={tocar} aria-label={tocando ? 'Pausar' : 'Ver e ouvir o pedaço'} title={tocando ? 'Pausar' : 'Ver e ouvir o pedaço'} className="lift grid size-8 shrink-0 place-items-center rounded-full border border-line bg-elevated text-ink">
          {tocando ? <Pause size={13} strokeWidth={1.75} /> : <Play size={13} strokeWidth={1.75} />}
        </button>
        <div className="min-w-0 flex-1 px-1">
          <div
            ref={fita}
            className="relative h-12 select-none"
            onPointerDown={(e) => {
              const c = e.currentTarget.getBoundingClientRect()
              ir(((e.clientX - c.left) / c.width) * total)
            }}
          >
            <div className="absolute inset-0 flex overflow-hidden rounded-[4px]">
              {cenas.map((c, i) => (
                <span key={c.path} className={`h-full shrink-0 bg-elevated bg-cover bg-center ${i > 0 ? 'border-l border-black' : ''}`} style={{ width: pct(c.durationSec), backgroundImage: c.thumb ? `url("${c.thumb}")` : undefined }} />
              ))}
            </div>
            {/* O que fica de fora, apagado. */}
            <span className="absolute inset-y-0 left-0 rounded-l-[4px] bg-black/70" style={{ width: pct(de) }} />
            <span className="absolute inset-y-0 right-0 rounded-r-[4px] bg-black/70" style={{ width: pct(total - ate) }} />
            <span className="pointer-events-none absolute -inset-y-1 border-y-2 border-accent" style={{ left: pct(de), width: pct(dura(de, ate)) }} />
            <span className="pointer-events-none absolute -inset-y-1.5 z-20 w-0.5 bg-white" style={{ left: pct(agora) }} />
            {alca('de')}
            {alca('ate')}
          </div>
          {/* Onde alguem fala. */}
          <div className="relative mt-2 h-1.5" aria-hidden>
            {falas.map((f) => (
              <span key={`${f.inicio}-${f.texto}`} title={f.quem ? `${f.quem}: ${f.texto}` : f.texto} className="absolute inset-y-0 rounded-full bg-white/35" style={{ left: pct(Math.max(0, f.inicio)), width: `calc(${pct(Math.min(total, f.fim) - Math.max(0, f.inicio))} - 2px)` }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

const dura = (de: number, ate: number): number => Math.max(0, ate - de)

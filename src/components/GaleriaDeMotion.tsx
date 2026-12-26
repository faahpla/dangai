import { useEffect, useMemo, useState } from 'react'
import { Player, Thumbnail } from '@remotion/player'
import { Shapes } from 'lucide-react'
import { AbsoluteFill, Img } from 'remotion'
import { medidasDo, tocaDaSobreposicao, VIDEO_FPS } from '@shared/contract'
import { ehClean, lugarDoClean, MODELOS_CLEAN, USO_DO_CLEAN } from '@shared/clean'
import { cabeMomento, type Equilibrio } from '@shared/equilibrio'
import { sugestoesDoRoteiro, type Sugestao } from '@shared/onde-cabe'
import { INFO_DO_MODELO, novoMotion, type ModeloDeMotion, type MotionDoClipe } from '@shared/motion'
import { CLIMAS } from '@shared/acabamento'
import { alertaEmSegundos } from '@shared/spoiler'
import { AtrasDoClean } from '@/remotion/Clean'
import { FundoDoMotion, MotionNoVideo } from '@/remotion/Motion'
import { dicaDoAtalho } from '@/store/atalhos'
import { ehDeAnime, MOMENTOS, type ImagemDoAnime } from '@shared/anime'
import { cenasDe, coresDaCena, lerRecorte, motionComUrls, letraDoAnime, pedirLetraJaponesa, useRecorte, useUrlsDoAnime } from '@/store/anime'
import { RecorteDoPersonagem } from './AnimeEdit'
import { abrirGaleria, adicionarAnime, adicionarClean, adicionarClima, corDaCenaEm, deixarClean, equilibrioDe, jeitoDoClean, lembrarClean, useGaleria, videoDe } from '@/store/motion'
import { resolverFonte } from '@/store/projeto/estilo'
import { fonteDaLegenda, temNegritoDeVerdade } from '@shared/contract'
import { useProject } from '@/store/project'
import { ehSpoiler, porSpoiler } from '@/store/spoiler'
import { botaoDaBarra } from './barra'
import { Botaozinho, Segmentos } from './painel'
import { Janela } from './RevisarCena'

/**
 * A GALERIA (2.26), simples de proposito: seis pecas em que a cena se mexe e
 * abre espaco para o texto, quatro momentos especiais, as sugestoes que saem do
 * que ele fala, e os climas. Em cima, o medidor do video inteiro.
 *
 * As amostras sao o mesmo codigo que vai para o MP4.
 */

export function BotaoDeMotion() {
  const pode = useProject((s) => s.audio !== null && s.render === null)
  const aberta = useGaleria((s) => s.aberta)
  const dica = dicaDoAtalho('motion')
  return (
    <button
      type="button"
      disabled={!pode}
      onClick={abrirGaleria}
      title={`Motion: nome, número, detalhe... e os climas de cinema${dica ? ` (${dica})` : ''}`}
      className={botaoDaBarra(aberta ? 'aberto' : 'normal')}
    >
      <Shapes size={14} strokeWidth={1.5} />
      <span className="nome-do-botao">Motion</span>
    </button>
  )
}

/** Fica montada na janela toda: o atalho abre de qualquer lugar do editor. */
export function GaleriaDeMotion() {
  const aberta = useGaleria((s) => s.aberta)
  const temProjeto = useProject((s) => s.audio !== null)
  if (!aberta || !temProjeto) return null
  return <Galeria />
}

const fechar = (): void => useGaleria.setState({ aberta: false })

type Aba = 'motion' | 'sugestoes' | 'climas'

function Galeria() {
  const formato = useProject((s) => s.formato)
  const [aba, setAba] = useState<Aba>('motion')
  const equilibrio = useEquilibrio()
  const sugestoes = useSugestoes()
  return (
    <Janela titulo="Motion" aoFechar={fechar} largura={formato === 'long' ? 1000 : 860}>
      <div className="flex min-h-0 flex-1 flex-col" data-galeria-de-motion>
        <Medidor e={equilibrio} />
        <div className="flex items-center gap-1 border-b border-line px-4 py-2" role="tablist">
          {(
            [
              ['motion', 'Motion', 'A cena se mexe e abre espaço para o texto'],
              ['sugestoes', `Sugestões${sugestoes.length > 0 ? ` (${sugestoes.length})` : ''}`, 'Onde o seu roteiro pede alguma coisa na tela'],
              ['climas', 'Climas', 'Luz, cor e câmera'],
            ] as const
          ).map(([id, nome, dica]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={aba === id}
              data-aba={id}
              title={dica}
              onClick={() => setAba(id)}
              className={['rounded-sm px-3 py-1.5 text-[13px] transition-colors', aba === id ? 'bg-accent-dim font-medium text-ink' : 'text-ink-2 hover:bg-white/[0.05] hover:text-ink'].join(' ')}
            >
              {nome}
            </button>
          ))}
        </div>
        {/* Altura fixa: trocar de aba nao faz a janela pular de tamanho. */}
        <div className="h-[560px] min-h-0 overflow-y-auto px-4 py-4">
          {aba === 'motion' && (
            <div className="flex flex-col gap-6">
              <AbaClean />
              <Momentos e={equilibrio} />
            </div>
          )}
          {aba === 'sugestoes' && <AbaSugestoes lista={sugestoes} />}
          {aba === 'climas' && <AbaClimas />}
        </div>
      </div>
    </Janela>
  )
}

const relogio = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`

function useEquilibrio(): Equilibrio {
  const sobreposicoes = useProject((s) => s.sobreposicoes)
  const faixasMudas = useProject((s) => s.faixasMudas)
  const audio = useProject((s) => s.audio)
  const formato = useProject((s) => s.formato)
  const rosto = useProject((s) => s.rosto)
  return useMemo(() => equilibrioDe({ sobreposicoes, faixasMudas, audio, formato, rosto }), [sobreposicoes, faixasMudas, audio, formato, rosto])
}

/** O que o roteiro pede e ainda nao esta na tela. */
function useSugestoes(): Sugestao[] {
  const palavras = useProject((s) => s.transcript?.words)
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  // O nome do anime (a pasta dele) nao e nome de personagem.
  const anime = useProject((s) => {
    for (const i of s.images) {
      const pasta = /[\\/](?:animes|mang[aá]s|corte de filmes)[\\/]([^\\/]+)/i.exec(i.path)?.[1]
      if (pasta) return pasta
    }
    return ''
  })
  const sobreposicoes = useProject((s) => s.sobreposicoes)
  const todas = useMemo(() => sugestoesDoRoteiro(palavras ?? [], duracao, [anime]), [palavras, duracao, anime])
  return useMemo(
    () =>
      todas.filter(
        (s) => !sobreposicoes.some((o) => (o.tipo === 'motion' || o.tipo === 'texto') && s.at < o.at + (ehSpoiler(o) ? alertaEmSegundos(tocaDaSobreposicao(o)) : tocaDaSobreposicao(o)) + 0.5 && s.at + s.dur + 0.5 > o.at),
      ),
    [todas, sobreposicoes],
  )
}

/**
 * O MEDIDOR: o video inteiro numa linha, com os momentos fortes em cheio e o
 * clean em risquinhos. Ve-se na hora onde amontoou e onde ha respiro.
 */
function Medidor({ e }: { e: Equilibrio }) {
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  const agulha = useProject((s) => s.playhead)
  const [aberto, setAberto] = useState(false)
  const p = (t: number): string => `${Math.min(100, Math.max(0, (t / Math.max(duracao, 0.1)) * 100))}%`
  const ruins = new Set(e.avisos.map((a) => a.id))
  const n = e.fortes.length
  const recado =
    e.avisos.length > 0
      ? `Carregado em ${e.avisos.length === 1 ? 'um ponto' : `${e.avisos.length} pontos`}`
      : n === 0
        ? `Limpo. ${e.cabem === 1 ? 'Cabe um momento forte' : `Cabem até ${e.cabem} momentos fortes`} neste vídeo`
        : n < e.cabem
          ? `Equilibrado. ${e.cabem - n === 1 ? 'Cabe mais um momento forte' : `Cabem mais ${e.cabem - n} momentos fortes`}`
          : 'Equilibrado. Daqui para a frente, só os leves'
  return (
    <div className="flex flex-col gap-2 border-b border-line px-4 py-3" data-medidor={e.nivel}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-ink">{recado}</p>
        {e.avisos.length > 0 && (
          <Botaozinho active={aberto} onClick={() => setAberto((v) => !v)}>
            {aberto ? 'Fechar' : 'Ver e resolver'}
          </Botaozinho>
        )}
      </div>
      <div className="relative h-3 rounded-[3px] bg-elevated" title="O vídeo inteiro: em cheio os momentos fortes, mais claro os textos grandes, os riscos são os leves">
        {[...e.leves, ...e.medios, ...e.fortes].map((c) => {
          const peso = e.fortes.includes(c) ? 'forte' : e.medios.includes(c) ? 'medio' : 'leve'
          return (
            <span
              key={c.id}
              title={`${relogio(c.at)} ${c.motion?.titulo ?? 'Texto'}`}
              className={[
                'absolute rounded-[2px]',
                peso === 'leve' ? 'inset-y-[4px]' : 'inset-y-0',
                ruins.has(c.id) ? 'bg-danger' : peso === 'forte' ? 'bg-accent' : peso === 'medio' ? 'bg-accent/50' : 'bg-ink-3',
              ].join(' ')}
              style={{ left: p(c.at), width: `max(3px, ${(c.dur / Math.max(duracao, 0.1)) * 100}%)` }}
            />
          )
        })}
        <span className="absolute -inset-y-1 w-px bg-ink" style={{ left: p(agulha) }} title="A agulha" />
      </div>
      {aberto && e.avisos.length > 0 && (
        <ul className="flex max-h-[180px] flex-col gap-1 overflow-y-auto">
          {e.avisos.map((a) => {
            const c = [...e.fortes, ...e.medios, ...e.leves].find((x) => x.id === a.id)
            return (
              <li key={a.id} className="flex items-center gap-2 rounded-sm bg-elevated px-2 py-1.5" data-aviso>
                <span className="tnum w-9 shrink-0 text-[11px] text-ink-3">{relogio(a.at)}</span>
                <span className="min-w-0 flex-1 text-[12px] leading-snug text-ink-2">
                  <span className="font-medium text-ink">{c?.motion?.titulo ?? 'Texto'}</span>. {a.texto}
                </span>
                <Botaozinho
                  onClick={() => {
                    const s = useProject.getState()
                    s.setPlayhead(a.at + 0.01)
                    s.selecionarClipe({ tipo: 'video', id: a.id })
                    fechar()
                  }}
                  title="Leva a agulha até ele e abre o painel dele"
                >
                  Ir até ele
                </Botaozinho>
                {e.leves.every((x) => x.id !== a.id) && (
                  <Botaozinho onClick={() => void deixarClean(a.id)} title="O mesmo texto, na versão leve. Ctrl+Z volta.">
                    Deixar leve
                  </Botaozinho>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** A cena da agulha, para as amostras mostrarem o video dele. */
function useFundoDaAgulha(): string | null {
  return useProject((s) => {
    const cena = s.plan?.scenes.find((c) => s.playhead >= c.start && s.playhead < c.end)
    return (cena && s.images[cena.imageIndex]?.thumbnail) || null
  })
}

function AbaClean() {
  const formato = useProject((s) => s.formato)
  const fundo = useFundoDaAgulha()
  const agulha = useProject((s) => s.playhead)
  const [pagina, setPagina] = useState<'clara' | 'escura'>(() => jeitoDoClean().pagina ?? 'clara')
  const [viva, setViva] = useState<string | null>(null)
  useEffect(() => {
    void corDaCenaEm(agulha).then(setViva)
  }, [agulha])
  const jeito = useMemo(() => ({ ...jeitoDoClean(), pagina, semente: 7, ...(viva ? { corDeDestaque: viva } : {}) }), [pagina, viva])
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-[12px] leading-relaxed text-ink-3">
          A cena abre espaço para o texto e o vídeo não para. A cor sai da própria cena. Passe o mouse para ver cada um se mexendo.
        </p>
        <Segmentos
          opcoes={[{ valor: 'clara' as const, rotulo: 'Página clara' }, { valor: 'escura' as const, rotulo: 'Escura' }]}
          ativo={(v) => pagina === v}
          onChange={(v) => {
            setPagina(v)
            lembrarClean({ pagina: v })
          }}
        />
      </div>
      <div className={`grid gap-x-3 gap-y-4 ${formato === 'long' ? 'grid-cols-3' : 'grid-cols-6'}`}>
        {MODELOS_CLEAN.map((m) => (
          <Modelo
            key={m}
            modelo={m}
            motion={{ ...novoMotion(m, jeito), composicao: 'esquerda' }}
            formato={formato}
            fundo={fundo}
            onEscolher={() => {
              void adicionarClean(m)
              fechar()
            }}
          />
        ))}
      </div>
    </section>
  )
}

function Momentos({ e }: { e: Equilibrio }) {
  const formato = useProject((s) => s.formato)
  const agulha = useProject((s) => s.playhead)
  const [acaso] = useState(Math.random)
  // (2.25) As amostras usam a cena dele: e a que vai entrar.
  const recortePronto = useRecorte((s) => s.pronto)
  const urls = useUrlsDoAnime((s) => s.urls)
  const [cena, setCena] = useState<ImagemDoAnime | null>(null)
  const [cores, setCores] = useState<Partial<MotionDoClipe>>({})
  useEffect(() => {
    let vivo = true
    void pedirLetraJaponesa()
    void coresDaCena(agulha, acaso).then((c) => vivo && setCores(c))
    void (async () => {
      const inteiras = await cenasDe(agulha, false)
      if (vivo) setCena(inteiras.a)
      if (!(await lerRecorte())) return
      const recortadas = await cenasDe(agulha, true)
      if (vivo) setCena(recortadas.a)
    })()
    return () => {
      vivo = false
    }
    // Baixou o modelo com a galeria aberta: as amostras se refazem recortadas.
  }, [agulha, acaso, recortePronto])
  const prontos = useMemo(
    () => MOMENTOS.map((m) => ({ m, motion: motionComUrls({ ...novoMotion(m, cores), semente: 7, imagemA: cena, imagemB: null }) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- motionComUrls le `urls`.
    [cores, cena, urls],
  )
  const cabe = cabeMomento(e, agulha, 2.6, useVideo())
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-4">
      <div className="flex flex-col gap-1">
        <h3 className="text-[13px] font-medium text-ink">Só num momento especial</h3>
        <p className="text-[12px] leading-relaxed text-ink-3" data-cabe={cabe.motivo}>
          A cena congela e vira desenho. {cabe.motivo === 'ok' && `Cabe um aqui (${relogio(agulha)}).`}
          {cabe.motivo === 'perto' && (cabe.aPartirDe !== null ? `Já há um perto daqui: o próximo respira melhor a partir de ${relogio(cabe.aPartirDe)}.` : 'Já há um perto daqui.')}
          {cabe.motivo === 'cheio' && 'Este vídeo já tem os dele: mais um tira a força dos outros.'}
        </p>
      </div>
      <RecorteDoPersonagem />
      <div className={`grid gap-x-3 gap-y-4 ${formato === 'long' ? 'grid-cols-4' : 'grid-cols-6'}`}>
        {prontos.map(({ m, motion }) => (
          <Modelo
            key={m}
            modelo={m}
            motion={motion}
            formato={formato}
            onEscolher={() => {
              void adicionarAnime(m, acaso)
              fechar()
            }}
          />
        ))}
      </div>
    </section>
  )
}

function useVideo(): ReturnType<typeof videoDe> {
  const audio = useProject((s) => s.audio)
  const formato = useProject((s) => s.formato)
  const rosto = useProject((s) => s.rosto)
  return useMemo(() => videoDe({ audio, formato, rosto }), [audio, formato, rosto])
}

/** ONDE O ROTEIRO PEDE. So sugere: cada uma entra com um clique. */
function AbaSugestoes({ lista }: { lista: readonly Sugestao[] }) {
  if (lista.length === 0)
    return <p className="py-10 text-center text-[13px] text-ink-3">Nada por aqui. O que o roteiro pedia já está na tela, ou ele não tem nomes nem números.</p>
  return (
    <section className="flex flex-col gap-3">
      <p className="text-[12px] leading-relaxed text-ink-3">O que a sua fala pede na tela: nomes na primeira vez, números e de onde saiu a informação. Nada entra sozinho.</p>
      <ul className="flex flex-col gap-1">
        {lista.map((s) => (
            <li key={`${s.at}-${s.modelo}`} className="flex items-center gap-3 rounded-sm bg-elevated px-3 py-2" data-sugestao={s.modelo}>
              <span className="tnum w-9 shrink-0 text-[12px] text-ink-3">{relogio(s.at)}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[13px] text-ink">
                  <span className="font-medium">{INFO_DO_MODELO[s.modelo].nome}</span>
                  <span className="text-ink-2">: {[s.titulo, s.apoio].filter(Boolean).join(' ')}{s.extra ? ` (${s.extra})` : ''}</span>
                </span>
                <span className="truncate text-[12px] text-ink-3">“{s.fala}”</span>
              </span>
              <Botaozinho
                onClick={() => {
                  useProject.getState().setPlayhead(s.at)
                  fechar()
                }}
                title="Leva a agulha até esta fala"
              >
                Ver no vídeo
              </Botaozinho>
                <Botaozinho onClick={() => s.modelo === 'spoiler' ? void porSpoiler({ em: s.at }) : ehClean(s.modelo) && void adicionarClean(s.modelo, { titulo: s.titulo, apoio: s.apoio, extra: s.extra }, { at: s.at, dur: s.dur })} title="Entra nesta fala, num lugar livre. Dá para mudar depois.">
                  Pôr na tela
                </Botaozinho>
            </li>
        ))}
      </ul>
    </section>
  )
}

function AbaClimas() {
  const [onde, setOnde] = useState<'video' | 'cena'>('video')
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[12px] leading-relaxed text-ink-3">Vinheta, brilho, câmera na mão e cor, numa camada de ajuste. Um por vídeo, ou só na cena que pede.</p>
        <div className="w-[230px] shrink-0">
          <Segmentos
            opcoes={[
              { valor: 'video' as const, rotulo: 'Vídeo todo' },
              { valor: 'cena' as const, rotulo: 'Só a cena da agulha' },
            ]}
            ativo={(v) => v === onde}
            onChange={setOnde}
          />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {CLIMAS.map((c) => (
          <button
            key={c.nome}
            type="button"
            data-clima={c.nome}
            onClick={() => {
              adicionarClima(c, onde)
              fechar()
            }}
            className="flex flex-col gap-1 rounded-md border border-line bg-elevated p-2.5 text-left transition-colors hover:border-accent"
          >
            <span className="text-[12px] font-medium text-ink">{c.nome}</span>
            <span className="text-[11px] leading-snug text-ink-3">{c.dica}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

function Modelo({
  modelo,
  motion,
  formato,
  fundo = null,
  onEscolher,
}: {
  modelo: ModeloDeMotion
  motion: MotionDoClipe
  formato: 'short' | 'long'
  /** A cena dele atras do clean, que nao traz fundo nenhum. */
  fundo?: string | null
  onEscolher: () => void
}) {
  const [sobre, setSobre] = useState(false)
  const info = INFO_DO_MODELO[modelo]
  const { width, height } = medidasDo(formato)
  const quadros = Math.round(info.dur * VIDEO_FPS)
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  // A mesma conta do video (store/textos.ts): a amostra sai com a letra que vai entrar.
  const urlsDoAnime = useUrlsDoAnime((s) => s.urls)
  const letra = useMemo(() => {
    if (ehDeAnime(modelo)) return { fonte: letraDoAnime(motion), negritoSintetico: false, italicoSintetico: false }
    const f = motion.fonte ? resolverFonte(motion.fonte, fontes, fontesDoPc) : null
    const r = fonteDaLegenda(f, { negrito: motion.negrito, italico: motion.italico, forcarNegrito: false })
    return { fonte: r.font, negritoSintetico: motion.negrito && !temNegritoDeVerdade(f), italicoSintetico: r.sintese.italico }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- letraDoAnime le `urlsDoAnime`.
  }, [modelo, motion, fontes, fontesDoPc, urlsDoAnime])
  const comuns = {
    component: Amostra,
    inputProps: { motion, quadros, fundo, ...letra, y: ehClean(modelo) ? lugarDoClean(modelo) : formato === 'long' ? info.y.horizontal : info.y.vertical },
    durationInFrames: quadros,
    fps: VIDEO_FPS,
    compositionWidth: width,
    compositionHeight: height,
    style: { width: '100%', height: '100%' },
  }
  return (
    <button
      type="button"
      data-modelo={modelo}
      onClick={onEscolher}
      onPointerEnter={() => setSobre(true)}
      onPointerLeave={() => setSobre(false)}
      onFocus={() => setSobre(true)}
      onBlur={() => setSobre(false)}
      title={info.dica}
      className="group flex min-w-0 flex-col gap-1.5 text-left"
    >
      <span
        className="pointer-events-none block w-full overflow-hidden rounded-md border border-line transition-colors group-hover:border-accent"
        // A cena de anime usa o quadro todo. Das outras, no em pe, so o miolo: e onde o motion vive, e os climas cabem sem rolar.
        style={{ aspectRatio: formato === 'long' ? '16 / 9' : ehDeAnime(modelo) || ehClean(modelo) ? '9 / 16' : '1 / 1.28' }}
      >
        <span
          className="relative top-1/2 block w-full -translate-y-1/2"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          {sobre ? (
            <Player {...comuns} autoPlay loop controls={false} acknowledgeRemotionLicense />
          ) : (
            <Thumbnail {...comuns} frameToDisplay={Math.round(quadros * 0.62)} />
          )}
        </span>
      </span>
      <span className="truncate text-[12px] font-medium text-ink-2 group-hover:text-ink">{info.nome}</span>
      {ehClean(modelo) && <span className="-mt-1.5 truncate text-[11px] text-ink-3">{USO_DO_CLEAN[modelo]}</span>}
    </button>
  )
}

/** O motion sobre um fundo neutro que lembra uma cena, so para a galeria. */
function Amostra({
  motion,
  quadros,
  y,
  fundo,
  ...letra
}: {
  fundo: string | null
  motion: MotionDoClipe
  quadros: number
  y: number
  fonte: { family: string; url: string } | null
  negritoSintetico: boolean
  italicoSintetico: boolean
}) {
  const cena = (
    <AbsoluteFill style={{ background: 'linear-gradient(160deg, #4a5563, #2a303a 55%, #1a1d23)' }}>
      {fundo && <Img src={fundo} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
    </AbsoluteFill>
  )
  return (
    <AbsoluteFill>
      {ehClean(motion.modelo) ? (
        // No clean quem se mexe e a cena: a amostra mexe tambem.
        <AtrasDoClean motion={{ ...motion, modelo: motion.modelo }} from={0} duracao={quadros} x={0} y={y}>
          {cena}
        </AtrasDoClean>
      ) : (
        cena
      )}
      <FundoDoMotion motion={motion} duracao={quadros} y={y} />
      <AbsoluteFill style={{ transform: `translateY(${y}%)` }}>
        <MotionNoVideo motion={motion} duracao={quadros} {...letra} />
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

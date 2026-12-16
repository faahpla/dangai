import { useEffect, useMemo, useState } from 'react'
import { Player, Thumbnail } from '@remotion/player'
import { Shapes, Shuffle } from 'lucide-react'
import { AbsoluteFill } from 'remotion'
import { medidasDo, VIDEO_FPS } from '@shared/contract'
import { INFO_DO_MODELO, MODELOS_DE_MOTION, novoMotion, type ModeloDeMotion, type MotionDoClipe } from '@shared/motion'
import { CLIMAS } from '@shared/acabamento'
import { ESTILOS } from '@shared/estilo-do-motion'
import { FundoDoMotion, MotionNoVideo } from '@/remotion/Motion'
import { dicaDoAtalho } from '@/store/atalhos'
import { abrirGaleria, adicionarClima, adicionarMotion, corDaCenaEm, escolhaDaGaleria, jeitoEscolhido, lembrarGaleria, rostoEm, useGaleria } from '@/store/motion'
import { resolverFonte } from '@/store/projeto/estilo'
import { fonteDaLegenda, temNegritoDeVerdade } from '@shared/contract'
import { useProject } from '@/store/project'
import { botaoDaBarra } from './barra'
import { Botaozinho, Segmentos } from './painel'
import { Janela } from './RevisarCena'

/**
 * (2.24) A GALERIA: as cenas de motion desenhadas de verdade (o mesmo codigo
 * que vai para o MP4), paradas no ponto em que o texto esta inteiro e tocando
 * com o mouse em cima; e, embaixo, os climas para o video todo ou so a cena.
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
      title={`Motion: ficha de personagem, título, número, versus, capítulo... e os climas de cinema${dica ? ` (${dica})` : ''}`}
      className={botaoDaBarra(aberta ? 'aberto' : 'normal')}
    >
      <Shapes size={14} strokeWidth={1.5} />
      Motion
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

function Galeria() {
  const formato = useProject((s) => s.formato)
  const deitado = formato === 'long'
  const [onde, setOnde] = useState<'video' | 'cena'>('video')
  const agulha = useProject((s) => s.playhead)
  const [escolha, setEscolha] = useState(escolhaDaGaleria)
  // O sorteio do "variar" fica parado enquanto a galeria esta aberta: o que ele ve e o que entra.
  const [acaso] = useState(Math.random)
  const [corDaCena, setCorDaCena] = useState<string | null>(null)
  useEffect(() => {
    void corDaCenaEm(agulha).then(setCorDaCena)
  }, [agulha])
  const jeito = useMemo(
    () => ({ ...jeitoEscolhido(escolha, agulha, acaso), semente: 7, ...(escolha.corDaCena && corDaCena ? { corDeDestaque: corDaCena } : {}) }),
    [escolha, agulha, acaso, corDaCena],
  )
  const mudar = (p: Partial<typeof escolha>): void => {
    const nova = { ...escolha, ...p }
    setEscolha(nova)
    lembrarGaleria(nova)
  }
  const comRosto = (rostoEm(agulha) ?? 'nenhum') !== 'nenhum'
  return (
    <Janela titulo="Motion" aoFechar={fechar} largura={deitado ? 1040 : 860}>
      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-4 py-4" data-galeria-de-motion>
        <section className="flex flex-col gap-2">
          <p className="text-[12px] text-ink-3">
            Entra na agulha, por cima do vídeo{comRosto ? ', num lugar que não tampa o seu rosto' : ''}. Passe o mouse para ver a animação.
          </p>
          <div className="flex flex-wrap items-center gap-1.5" data-estilos-do-motion>
            <span className="mr-1 text-[12px] font-medium text-ink">Estilo</span>
            <Botaozinho active={escolha.estilo === 'variar'} onClick={() => mudar({ estilo: 'variar' })} title="Cada motion novo nasce num estilo diferente dos últimos">
              <Shuffle size={11} strokeWidth={1.75} /> Variar
            </Botaozinho>
            {ESTILOS.map((e) => (
              <Botaozinho key={e.id} active={escolha.estilo === e.id} onClick={() => mudar({ estilo: e.id })} title={e.dica}>
                {e.nome}
              </Botaozinho>
            ))}
            <Botaozinho active={escolha.estilo === 'meu'} onClick={() => mudar({ estilo: 'meu' })} title="As escolhas do último motion que você ajustou">
              O meu último
            </Botaozinho>
            <span className="flex-1" />
            <Botaozinho
              active={escolha.corDaCena}
              onClick={() => mudar({ corDaCena: !escolha.corDaCena })}
              title="A cor de destaque sai da cena que está na agulha. Cena sem cor viva: vale a sua."
            >
              {escolha.corDaCena && corDaCena && <span className="size-2.5 rounded-full" style={{ background: corDaCena }} />}
              Cor da cena
            </Botaozinho>
          </div>
          <div className="grid grid-cols-5 gap-3">
            {MODELOS_DE_MOTION.map((m) => (
              <Modelo
                key={m}
                modelo={m}
                motion={novoMotion(m, jeito)}
                formato={formato}
                onEscolher={() => {
                  void adicionarMotion(m, escolha, acaso)
                  fechar()
                }}
              />
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2 border-t border-line pt-4">
          <div className="flex items-center justify-between gap-4">
            <p className="text-[12px] text-ink-3">
              <span className="font-medium text-ink">Climas</span> — vinheta, brilho, câmera na mão e cor, numa camada de ajuste.
            </p>
            <div className="w-[230px]">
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
          <div className="grid grid-cols-5 gap-2">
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
      </div>
    </Janela>
  )
}

function Modelo({
  modelo,
  motion,
  formato,
  onEscolher,
}: {
  modelo: ModeloDeMotion
  motion: MotionDoClipe
  formato: 'short' | 'long'
  onEscolher: () => void
}) {
  const [sobre, setSobre] = useState(false)
  const info = INFO_DO_MODELO[modelo]
  const { width, height } = medidasDo(formato)
  const quadros = Math.round(info.dur * VIDEO_FPS)
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  // A mesma conta do video (store/textos.ts): a amostra sai com a letra que vai entrar.
  const letra = useMemo(() => {
    const f = motion.fonte ? resolverFonte(motion.fonte, fontes, fontesDoPc) : null
    const r = fonteDaLegenda(f, { negrito: motion.negrito, italico: motion.italico, forcarNegrito: false })
    return { fonte: r.font, negritoSintetico: motion.negrito && !temNegritoDeVerdade(f), italicoSintetico: r.sintese.italico }
  }, [motion.fonte, motion.negrito, motion.italico, fontes, fontesDoPc])
  const comuns = {
    component: Amostra,
    inputProps: { motion, quadros, ...letra, y: formato === 'long' ? info.y.horizontal : info.y.vertical },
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
        // No em pe, so o miolo do quadro: e onde o motion vive, e os climas cabem sem rolar.
        style={{ aspectRatio: formato === 'long' ? '16 / 9' : '1 / 1.28' }}
      >
        <span
          className="relative top-1/2 block w-full -translate-y-1/2"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          {sobre ? (
            <Player {...comuns} autoPlay loop controls={false} acknowledgeRemotionLicense />
          ) : (
            <Thumbnail {...comuns} frameToDisplay={Math.round(quadros * 0.68)} />
          )}
        </span>
      </span>
      <span className="truncate text-[12px] font-medium text-ink-2 group-hover:text-ink">{info.nome}</span>
    </button>
  )
}

/** O motion sobre um fundo neutro que lembra uma cena, so para a galeria. */
function Amostra({
  motion,
  quadros,
  y,
  ...letra
}: {
  motion: MotionDoClipe
  quadros: number
  y: number
  fonte: { family: string; url: string } | null
  negritoSintetico: boolean
  italicoSintetico: boolean
}) {
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(160deg, #4a5563, #2a303a 55%, #1a1d23)' }}>
      <FundoDoMotion motion={motion} duracao={quadros} y={y} />
      <AbsoluteFill style={{ transform: `translateY(${y}%)` }}>
        <MotionNoVideo motion={motion} duracao={quadros} {...letra} />
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

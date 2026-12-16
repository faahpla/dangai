import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Clapperboard, Dices, MessageSquareText, Pipette, Scissors } from 'lucide-react'
import { CARTAZES, ehCartaz, ehDeAnime, MODELOS_DE_ANIME, PAGINA_DO_MODELO, type ImagemDoAnime, type ModeloDeAnime } from '@shared/anime'
import { tocaDaSobreposicao, VIDEO_FPS, type SobreposicaoSalva } from '@shared/contract'
import { novaSemente } from '@shared/estilo-do-motion'
import { emKatakana } from '@shared/letra-do-anime'
import { KANJI, kanjiDaFala } from '@shared/letras-do-cartaz'
import { INFO_DO_MODELO, type MotionDoClipe } from '@shared/motion'
import {
  andarNaCena,
  baixarRecorte,
  completarSegunda,
  coresDaCena,
  coresDaPaleta,
  lerRecorte,
  pedirLetraJaponesa,
  PALETAS,
  querDuas,
  recortarNoClipe,
  usarCenaDaAgulha,
  useRecorte,
  useUrlsDoAnime,
} from '@/store/anime'
import { falaEntre, nomeDoMotion } from '@/store/motion'
import { useProject } from '@/store/project'
import { LegendaDoClipe, VerAnimacao } from './MotionEdit'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha } from './painel'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.25) O PAINEL DA CENA DE ANIME: o que esta escrito, a cena congelada e as
 * tintas. A letra e o movimento sao do desenho -- nao ha fonte nem estilo aqui,
 * e e isso que da a cara propria.
 */
const campo =
  'w-full resize-y rounded-sm border border-line bg-elevated px-2 py-1.5 text-[13px] leading-snug text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none'
const bolinha = 'size-6 shrink-0 rounded-full border border-line-strong'

/** O convite para baixar o modelo que tira o personagem do fundo. Some quando ele ja esta no PC. */
export function RecorteDoPersonagem() {
  const r = useRecorte()
  useEffect(() => void lerRecorte(), [])
  if (r.pronto) return null
  return (
    <div className="flex items-center justify-between gap-3 rounded-sm bg-elevated px-2.5 py-2" data-recorte>
      <span className="text-[11px] leading-snug text-ink-2">
        {r.erro ??
          (r.baixando
            ? 'Baixando. Pode continuar editando: as cenas ganham o recorte sozinhas.'
            : 'Para o personagem sair do fundo e passar na frente da letra, o Dangai baixa uma vez um recortador feito para anime.')}
      </span>
      <Botaozinho onClick={() => void baixarRecorte()} title={`${r.mb} MB, uma vez só. Roda no seu PC, sem internet depois.`}>
        {r.baixando ? `${Math.round(r.fracao * 100)}%` : r.erro ? 'Tentar de novo' : `Baixar (${r.mb} MB)`}
      </Botaozinho>
    </div>
  )
}

/** A cena congelada: clicar nela diz onde esta o rosto, que e o que o desenho nunca tampa. */
function Cena({ o, lado, img, rotulo }: { o: SobreposicaoSalva; lado: 'imagemA' | 'imagemB'; img: ImagemDoAnime | null; rotulo: string }) {
  const url = useUrlsDoAnime((s) => (img ? s.urls[img.placa] : undefined))
  const pronto = useRecorte((s) => s.pronto)
  const [aviso, setAviso] = useState<string | null>(null)
  const mudar = (nova: ImagemDoAnime): void => useProject.getState().ajustarSobreposicao(o.id, { motion: { ...o.motion!, [lado]: nova } })
  const trocar = async (): Promise<void> => {
    setAviso((await usarCenaDaAgulha(o.id, lado)) ? null : 'Não há cena de anime na agulha.')
  }
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate text-[11px] text-ink-3">{rotulo}</span>
      {img && url ? (
        <button
          type="button"
          data-cena-congelada={lado}
          className="relative block w-full cursor-crosshair overflow-hidden rounded-sm border border-line hover:border-accent"
          style={{ aspectRatio: `${img.largura} / ${img.altura}` }}
          title="Clique no rosto do personagem: o desenho se ajeita em volta dele"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            mudar({ ...img, rosto: { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } })
          }}
        >
          <img src={url} alt="" draggable={false} className="size-full object-cover" />
          <span
            className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,.6)]"
            style={{ left: `${img.rosto.x * 100}%`, top: `${img.rosto.y * 100}%` }}
          />
        </button>
      ) : (
        <p className="text-[11px] leading-snug text-ink-3">{img ? 'O arquivo desta cena não foi achado.' : 'Sem cena: o desenho sai só com a letra.'}</p>
      )}
      <div className="flex flex-wrap gap-1">
        <Botaozinho onClick={() => void trocar()} title="Congela o quadro que está na agulha agora">
          <Clapperboard size={11} strokeWidth={1.75} /> Usar a cena da agulha
        </Botaozinho>
        {img && (
          <>
            <Botaozinho onClick={() => void andarNaCena(o.id, lado, -3 / VIDEO_FPS)} title="Três quadros antes, no mesmo clipe">
              <ChevronLeft size={12} strokeWidth={1.75} />
            </Botaozinho>
            <Botaozinho onClick={() => void andarNaCena(o.id, lado, 3 / VIDEO_FPS)} title="Três quadros depois, no mesmo clipe">
              <ChevronRight size={12} strokeWidth={1.75} />
            </Botaozinho>
            {(pronto || img.recorte) && (
              <Botaozinho
                active={Boolean(img.recorte)}
                onClick={() => {
                  if (img.recorte) mudar({ ...img, recorte: '', contorno: '' })
                  else void recortarNoClipe(o.id)
                }}
                title="O personagem sai do fundo e passa na frente da letra"
              >
                <Scissors size={11} strokeWidth={1.75} /> Sem o fundo
              </Botaozinho>
            )}
          </>
        )}
      </div>
      {aviso && <p className="text-[11px] leading-snug text-ink-3">{aviso}</p>}
    </div>
  )
}

const COM_JAPONES: ReadonlySet<string> = new Set(['entrada', 'golpe', 'manga', 'impacto', 'episodio', ...CARTAZES])
/** Os que mostram uma foto de perto, e em que da para aproximar. */
const COM_APROXIMAR: ReadonlySet<string> = new Set(['perfil', 'olhar', 'retrato'])

/** O kanji do cartaz: o que combina com a fala vem primeiro, e a lista toda com o que cada um quer dizer. */
function Kanji({ o, m, mudar }: { o: SobreposicaoSalva; m: MotionDoClipe; mudar: (p: Partial<MotionDoClipe>) => void }) {
  const [todos, setTodos] = useState(false)
  useEffect(() => void pedirLetraJaponesa(), [])
  const doTitulo = kanjiDaFala(m.titulo)
  const daFala = kanjiDaFala(falaEntre(o.at, o.at + tocaDaSobreposicao(o)))
  const atual = m.kanji === '-' ? '' : m.kanji || doTitulo
  const sugeridos = KANJI.filter((k) => k.kanji === doTitulo || k.kanji === daFala || k.kanji === atual)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11px] text-ink-3">Em kanji</span>
      <span className="flex items-center gap-1.5">
        <input
          value={m.kanji === '-' ? '' : m.kanji}
          onChange={(e) => mudar({ kanji: e.target.value })}
          placeholder={m.kanji === '-' ? 'Sem kanji' : doTitulo || 'Vazio: só o nome em japonês'}
          maxLength={8}
          spellCheck={false}
          aria-label="Kanji"
          className={campo}
        />
        <Botaozinho active={m.kanji === '-'} onClick={() => mudar({ kanji: m.kanji === '-' ? '' : '-' })} title="Tira o kanji">
          Sem
        </Botaozinho>
      </span>
      <span className={`flex flex-wrap gap-1 ${todos ? 'max-h-[132px] overflow-y-auto' : ''}`}>
        {(todos ? KANJI : sugeridos).map((k) => (
          <Botaozinho key={k.kanji} active={atual === k.kanji} onClick={() => mudar({ kanji: k.kanji })} title={`${k.kanji} = ${k.nome}`}>
            {k.kanji} <span className="text-ink-3">{k.nome}</span>
          </Botaozinho>
        ))}
        <Botaozinho onClick={() => setTodos(!todos)} title="Palavras prontas, com o que cada uma quer dizer">
          {todos ? 'Mostrar menos' : 'Ver todas as palavras'}
        </Botaozinho>
      </span>
    </div>
  )
}

export function AnimeEdit({ o, motion: m }: { o: SobreposicaoSalva; motion: MotionDoClipe }) {
  const ajustar = useProject((s) => s.ajustarSobreposicao)
  const temFala = useProject((s) => (s.transcript?.words.length ?? 0) > 0)
  const titulo = useRef<HTMLTextAreaElement | null>(null)
  const info = INFO_DO_MODELO[m.modelo]
  const toca = tocaDaSobreposicao(o)
  const duas = ehDeAnime(m.modelo) && querDuas(m.modelo)

  // Cena nova ja pede a escrita: o exemplo fica escolhido, e so digitar por cima.
  useEffect(() => {
    const el = titulo.current
    if (!el || m.titulo !== info.exemplo.titulo) return
    el.focus()
    el.select()
    // So ao escolher o clipe: escrever nao pode roubar a selecao do campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const mudar = (patch: Partial<MotionDoClipe>): void => {
    // O de agora, e nao o do desenho da tela: o recorte pode ter chegado no meio.
    const atual = useProject.getState().sobreposicoes.find((x) => x.id === o.id)?.motion ?? m
    const novo = { ...atual, ...patch }
    // O kanji que veio da fala sai quando o titulo tem o dele: "Coragem" e 勇気, e nao o que ele dizia ali.
    if (patch.titulo !== undefined && ehCartaz(novo.modelo) && kanjiDaFala(novo.titulo) && novo.kanji === kanjiDaFala(falaEntre(o.at, o.at + toca))) novo.kanji = ''
    ajustar(o.id, { motion: novo, fileName: nomeDoMotion(novo) })
  }

  const escrever = (chave: 'titulo' | 'apoio' | 'extra', rotulo: string, max: number): React.ReactNode => (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] text-ink-3">{rotulo}</span>
      <textarea
        ref={chave === 'titulo' ? titulo : undefined}
        value={m[chave]}
        onChange={(e) => mudar({ [chave]: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Escape') e.currentTarget.blur()
        }}
        rows={chave === 'titulo' ? 2 : 1}
        maxLength={max}
        spellCheck={false}
        aria-label={rotulo}
        className={campo}
      />
    </label>
  )

  const cor = (chave: 'corDeDestaque' | 'cor2' | 'corDoFundo' | 'cor', nome: string): React.ReactNode => (
    <span className="flex items-center gap-1.5">
      <SeletorDeCor cor={m[chave]} onChange={(v) => mudar({ [chave]: v })} titulo={nome} className={bolinha} style={{ background: m[chave] }} />
      <span className="text-[11px] text-ink-3">{nome}</span>
    </span>
  )

  return (
    <>
      <Coluna>
        <Grupo titulo={info.nome} acao={<VerAnimacao o={o} />}>
          {info.campos.extra && escrever('extra', info.campos.extra, ehCartaz(m.modelo) ? 24 : 3)}
          {escrever('titulo', info.campos.titulo, 90)}
          {info.campos.apoio && escrever('apoio', info.campos.apoio, 90)}
          {m.modelo === 'impacto' && <p className="text-[11px] leading-snug text-ink-3">Ponha *entre asteriscos* a palavra que sai na outra cor.</p>}
          {temFala && (m.modelo === 'impacto' || m.modelo === 'fala' || m.modelo === 'manga') && (
            <div className="flex flex-wrap gap-1.5">
              <Botaozinho
                onClick={() => {
                  const fala = falaEntre(o.at, o.at + toca)
                  if (fala) mudar({ titulo: fala.slice(0, 90), ...(m.modelo === 'impacto' ? { naFala: true } : {}) })
                }}
                title="Escreve aqui o que você fala enquanto esta cena toca"
              >
                <MessageSquareText size={11} strokeWidth={1.75} /> Escrever o que eu falo aqui
              </Botaozinho>
              {m.modelo === 'impacto' && (
                <Botaozinho active={m.naFala} onClick={() => mudar({ naFala: !m.naFala })} title="Cada linha bate na hora em que você a diz">
                  Bater junto com a voz
                </Botaozinho>
              )}
            </div>
          )}
          {COM_JAPONES.has(m.modelo) && (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-ink-3">Em japonês</span>
              <span className="flex items-center gap-1.5">
                <input
                  value={m.jp === '-' ? '' : m.jp}
                  onChange={(e) => mudar({ jp: e.target.value })}
                  placeholder={m.jp === '-' ? 'Sem letreiro' : m.modelo === 'entrada' || ehCartaz(m.modelo) ? emKatakana(m.titulo) : m.modelo === 'episodio' ? 'Vazio: sem letreiro' : 'Vazio: o som da cena'}
                  maxLength={12}
                  spellCheck={false}
                  aria-label="Letreiro em japonês"
                  className={campo}
                />
                <Botaozinho active={m.jp === '-'} onClick={() => mudar({ jp: m.jp === '-' ? '' : '-' })} title="Tira o letreiro japonês">
                  Sem
                </Botaozinho>
              </span>
              {(m.modelo === 'entrada' || ehCartaz(m.modelo)) && (
                <span className="text-[11px] leading-snug text-ink-3">O Dangai escreve o nome pelo som. Se souber o certo, cole aqui em katakana.</span>
              )}
            </label>
          )}
          {ehCartaz(m.modelo) && <Kanji o={o} m={m} mudar={mudar} />}
        </Grupo>
        <Grupo titulo="Trocar o desenho" dica="O que está escrito e a cena continuam.">
          {[CARTAZES, MODELOS_DE_ANIME.filter((x) => !ehCartaz(x))].map((grupo, i) => (
            <div key={i} className="flex flex-wrap gap-1">
              {grupo.map((x) => (
                <Botaozinho
                  key={x}
                  active={m.modelo === x}
                  onClick={() => {
                    mudar({ modelo: x })
                    if (querDuas(x)) void completarSegunda(o.id)
                  }}
                  title={INFO_DO_MODELO[x].dica}
                >
                  {INFO_DO_MODELO[x].nome}
                </Botaozinho>
              ))}
            </div>
          ))}
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="A cena congelada" dica="Clique no rosto do personagem se a letra estiver em cima dele.">
          <RecorteDoPersonagem />
          <div className={duas ? 'grid grid-cols-2 gap-3' : ''}>
            <Cena o={o} lado="imagemA" img={m.imagemA} rotulo={m.modelo === 'duelo' ? m.titulo || 'De cima' : 'Cena'} />
            {duas && <Cena o={o} lado="imagemB" img={m.imagemB} rotulo={m.modelo === 'duelo' ? m.apoio || 'De baixo' : 'Outro quadrinho'} />}
          </div>
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="Tintas" dica="Três tintas chapadas, como impressão.">
          <div className="flex flex-wrap gap-1">
            <Botaozinho onClick={() => void coresDaCena(o.at + 0.01).then(mudar)} title="A cor mais viva da cena que toca atrás">
              <Pipette size={11} strokeWidth={1.75} /> Da cena
            </Botaozinho>
            {PALETAS.map((p) => (
              <Botaozinho key={p.nome} active={m.corDeDestaque === p.cor && m.corDoFundo === p.tinta} onClick={() => mudar(coresDaPaleta(p))} title={`Cores: ${p.nome}`}>
                <span className="size-2.5 rounded-full" style={{ background: p.cor }} /> {p.nome}
              </Botaozinho>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {cor('corDeDestaque', 'Cor')}
            {m.modelo === 'duelo' && cor('cor2', 'Outro lado')}
            {cor('corDoFundo', 'Tinta')}
            {cor('cor', 'Papel')}
          </div>
        </Grupo>
        {(PAGINA_DO_MODELO[m.modelo as ModeloDeAnime] || COM_APROXIMAR.has(m.modelo)) && (
          <Grupo titulo="Página">
            {PAGINA_DO_MODELO[m.modelo as ModeloDeAnime] && (
              <Linha label="Fundo">
                {(['clara', 'escura'] as const).map((x) => (
                  <Botaozinho key={x} active={(m.pagina ?? PAGINA_DO_MODELO[m.modelo as ModeloDeAnime]) === x} onClick={() => mudar({ pagina: x })} title="O papel e a tinta trocam de lugar">
                    {x === 'clara' ? 'Clara' : 'Escura'}
                  </Botaozinho>
                ))}
              </Linha>
            )}
            {COM_APROXIMAR.has(m.modelo) && (
              <Linha label="Aproximar">
                <Deslizante valor={m.aproximar} min={0.5} max={2.5} step={0.05} onChange={(aproximar) => mudar({ aproximar })} texto={`${Math.round(m.aproximar * 100)}%`} padrao={1} dica="O quanto a foto chega perto do rosto" />
              </Linha>
            )}
          </Grupo>
        )}
        <Grupo titulo="Movimento">
          <Linha label="Traço">
            <Botaozinho onClick={() => mudar({ semente: novaSemente() })} title="O mesmo desenho com outros riscos e outra batida das letras">
              <Dices size={11} strokeWidth={1.75} /> Desenhar de novo
            </Botaozinho>
          </Linha>
          <Linha label="Saída">
            <Botaozinho active={m.sair} onClick={() => mudar({ sair: !m.sair })} title={ehCartaz(m.modelo) ? 'A página sobe e o vídeo aparece por trás' : 'A tela é rasgada na diagonal e o vídeo aparece por trás'}>
              {!m.sair ? 'Some no corte' : ehCartaz(m.modelo) ? 'A página sobe' : 'Rasga a tela'}
            </Botaozinho>
          </Linha>
          <Linha label="Legenda">
            <LegendaDoClipe valor={o.semLegenda ?? false} onChange={(semLegenda) => ajustar(o.id, { semLegenda })} />
          </Linha>
        </Grupo>
      </Coluna>
    </>
  )
}

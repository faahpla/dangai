import { BotoesDosModulosNaBarraDeRender } from '@/modulos'
import { arrumar, CONSERTOS, olharAsCenas, useAvisosDoConferir, useConferir } from '@/store/conferir'
import {
  FolderOpen,
  LayoutPanelLeft,
  Music,
  X,
  TriangleAlert,
  ListChecks,
  Loader2,
  ChevronDown,
  Type,
  Hash,
  House,
  Sparkle,
  Wand2,
} from 'lucide-react'
import { aplicarMeuJeito, resumoDoPerfil, useMeuJeito } from '@/store/meu-jeito'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { BarraDeEtapas } from './BarraDeEtapas'
import { botaoDaBarra, Divisoria, iconeDaBarra } from './barra'
import { Segmentos } from './painel'
import { useBotoes, useLayout } from '@/store/layout'
import { useProject } from '@/store/project'
import { medidasDo, MUSIC_GAIN_DB_MAX, MUSIC_GAIN_DB_MIN } from '@shared/contract'
import { agruparAvisos, dedupe, preflight, roteiroNaoBate } from '@shared/preflight'

/**
 * Volta para a tela de soltar arquivos -- o comeco de um video novo.
 *
 * Isso ja existia so no Ctrl+K ("Limpar o projeto"), onde ninguem acha sem
 * procurar. Aqui e o primeiro elemento da barra porque e o unico caminho de
 * VOLTA que o app tem: todo o resto avanca.
 *
 * PERGUNTA ANTES, e nao e modal.
 *
 * A paleta podia limpar de primeira -- quem digita "limpar" ja decidiu. Um
 * botao fixo ao lado do play e outra coisa: um clique errado apagaria 39
 * trechos escolhidos na mao. Entao o botao vira a propria pergunta por alguns
 * segundos, o segundo clique confirma, e a espera se cancela sozinha.
 *
 * A regra de "sem modal" fica de pe, e Ctrl+Z continua trazendo tudo de volta.
 */
function Home() {
  const reset = useProject((s) => s.reset)
  const discardAutosave = useProject((s) => s.discardAutosave)
  const [perguntando, setPerguntando] = useState(false)

  // A pergunta desiste sozinha: um botao que fica vermelho para sempre depois
  // de um clique errado vira armadilha na proxima vez que o olho passar por ali.
  useEffect(() => {
    if (!perguntando) return
    const id = window.setTimeout(() => setPerguntando(false), 4000)
    return () => window.clearTimeout(id)
  }, [perguntando])

  const clicar = (): void => {
    if (!perguntando) {
      setPerguntando(true)
      return
    }
    setPerguntando(false)
    reset()
    // Sem isto o proximo inicio ofereceria recuperar justamente o que ele
    // acabou de mandar limpar.
    void discardAutosave()
  }

  return (
    <button
      type="button"
      onClick={clicar}
      onBlur={() => setPerguntando(false)}
      title={
        perguntando
          ? 'Clique de novo para limpar. Ctrl+Z traz de volta.'
          : 'Comecar outro vídeo (Ctrl+Z traz de volta)'
      }
      className={
        perguntando
          ? 'flex h-8 shrink-0 items-center gap-1.5 rounded-sm bg-danger/10 px-2.5 text-[12px] text-danger'
          : iconeDaBarra()
      }
    >
      <House size={15} strokeWidth={1.5} />
      {perguntando && 'Limpar?'}
    </button>
  )
}

/**
 * A BARRA NAO CABE NA JANELA? Os botoes do meio perdem o nome e ficam so com o
 * icone (o nome continua no title). Numa janela de 1440 px, depois de um render,
 * o "Abrir pasta" empurrava o Renderizar para fora da tela.
 *
 * Volta ao normal quando a barra ganha de novo a largura que tinha quando
 * estourou -- medir com os nomes escondidos diria sempre que cabe, e a barra
 * ficaria piscando entre os dois jeitos.
 */
function useNaoCabe(ref: RefObject<HTMLDivElement | null>): boolean {
  const [naoCabe, setNaoCabe] = useState(false)
  const larguraCheia = useRef(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = (): void => {
      if (el.scrollWidth > el.clientWidth + 1) {
        larguraCheia.current = Math.max(larguraCheia.current, el.scrollWidth)
        setNaoCabe(true)
      } else if (el.clientWidth >= larguraCheia.current) {
        larguraCheia.current = 0
        setNaoCabe(false)
      }
    }
    const tamanho = new ResizeObserver(medir)
    tamanho.observe(el)
    // Botao que aparece ou some (o "Abrir pasta", os dos modulos) muda a conta.
    const filhos = new MutationObserver(() => {
      larguraCheia.current = 0
      setNaoCabe(false)
      requestAnimationFrame(medir)
    })
    filhos.observe(el, { childList: true })
    medir()
    return () => {
      tamanho.disconnect()
      filhos.disconnect()
    }
  }, [ref])
  return naoCabe
}

/**
 * A BARRA DE CIMA DO EDITOR: de onde se vem e para onde se vai.
 *
 * Mora no alto da janela, como no Premiere e no CapCut, e nao mais entre o
 * painel e a linha do tempo: la ela misturava o transporte (play), as etapas,
 * as ferramentas do video e o render numa fila so de botoes iguais -- "muito
 * poluido visualmente". Agora sao grupos, da esquerda para a direita:
 *
 *   casa e etapas | do meu jeito ... conferir, modulos | layout, upscale e o
 *   RENDERIZAR
 *
 * (2.30) A legenda, a transicao, o grao e a marca sairam daqui: abriam janelinhas
 * por cima da linha do tempo, e agora sao assuntos do painel (TrilhoDoPainel).
 * O play desceu para a barra da linha do tempo, junto do tempo que ele anda.
 * Um botao cheio so -- renderizar, que vira cancelar durante o render.
 */
export function RenderBar() {
  const audio = useProject((s) => s.audio)
  const images = useProject((s) => s.images)
  const render = useProject((s) => s.render)
  const lastOutput = useProject((s) => s.lastOutput)
  const upscale = useProject((s) => s.upscale)
  const toggleUpscale = useProject((s) => s.toggleUpscale)
  const startRender = useProject((s) => s.startRender)
  const cancelRender = useProject((s) => s.cancelRender)

  const isRendering = render !== null
  const canRender = Boolean(audio) && images.length > 0
  const busy = useProject((s) => s.busy)
  const barra = useRef<HTMLDivElement>(null)
  const naoCabe = useNaoCabe(barra)

  return (
    <div
      ref={barra}
      data-barra
      data-compacto={naoCabe || undefined}
      className="group/barra flex h-12 min-w-0 shrink-0 items-center gap-0.5 border-b border-line px-4"
    >
      {!isRendering && <Home />}

      {/*
        AS ETAPAS (Audio, Roteiro, Cenas, Edicao): a volta para o audio e para
        a selecao da Biblioteca, no mesmo lugar onde elas aparecem nas outras
        telas -- o alto, a esquerda.
      */}
      <BarraDeEtapas />

      {/* O video inteiro num clique. Legenda, transicao, grao e marca moram no painel (ver TrilhoDoPainel). */}
      {!isRendering && (
        <>
          <Divisoria />
          <BotaoDoMeuJeito desligado={!canRender || busy !== null} />
        </>
      )}

      <div className="min-w-2 flex-1" />

      {!isRendering && <Preflight />}

      {lastOutput && !isRendering && (
        <button
          type="button"
          onClick={() => void window.dangai.revealFile(lastOutput)}
          aria-label="Abrir pasta"
          title="Abrir a pasta do vídeo"
          className={botaoDaBarra()}
        >
          <FolderOpen size={14} strokeWidth={1.5} />
          <span className="nome-do-botao group-data-[compacto]/barra:hidden">Abrir pasta</span>
        </button>
      )}

      {/* Os botoes dos modulos ligados, antes do Renderizar (o index.css os poe no jeito desta barra). */}
      <div data-modulos-na-barra className="flex shrink-0 items-center gap-0.5 empty:hidden">
        <BotoesDosModulosNaBarraDeRender />
      </div>

      {isRendering ? (
        <div className="flex items-center gap-3">
          <span className="tnum text-[12px] text-ink-2">
            {render.message ?? `${Math.round(render.progress * 100)}%`}
          </span>
          <button type="button" onClick={() => void cancelRender()} className={botaoDaBarra()}>
            Cancelar
          </button>
        </div>
      ) : (
        <>
          <Divisoria />
          <BotaoDeLayout />
          {/*
            O upscale fica COLADO no Renderizar, e nao no painel de estilo: e
            uma decisao que se toma no instante de apertar o botao, junto com
            "esse render vai demorar?". Desligado por padrao, como ele pediu.
          */}
          <button
            type="button"
            onClick={toggleUpscale}
            disabled={!canRender}
            aria-pressed={upscale}
            title={
              upscale
                ? 'Melhora a imagem das cenas antes de renderizar. Custa alguns minutos.'
                : 'Renderiza com a qualidade de sempre'
            }
            className={botaoDaBarra(upscale ? 'ligado' : 'normal')}
          >
            <Sparkle size={14} strokeWidth={1.5} />
            <span className="nome-do-botao group-data-[compacto]/barra:hidden">Upscale</span>
          </button>

          <button
            type="button"
            onClick={() => void startRender()}
            disabled={!canRender}
            className="ml-1.5 flex h-8 shrink-0 items-center rounded-sm bg-accent px-4 text-[12px] font-semibold text-white transition-colors duration-150 hover:bg-accent-hover disabled:opacity-40"
          >
            Renderizar
          </button>
        </>
      )}
    </div>
  )
}

/**
 * "DO MEU JEITO": abertura, musica, sons nos cortes e a cor dele, aprendidos
 * dos projetos (shared/meu-jeito.ts), num clique. O title diz o que ele
 * aprendeu; rodar de novo troca so o que o botao mesmo pos.
 */
function BotaoDoMeuJeito({ desligado }: { desligado: boolean }) {
  const perfil = useMeuJeito((s) => s.perfil)
  const carregar = useMeuJeito((s) => s.carregar)
  useEffect(() => void carregar(), [carregar])
  return (
    <button
      type="button"
      onClick={() => void aplicarMeuJeito()}
      disabled={desligado}
      title={resumoDoPerfil(perfil)}
      className={botaoDaBarra()}
    >
      <Wand2 size={14} strokeWidth={1.5} className="text-accent" />
      <span className="nome-do-botao group-data-[compacto]/barra:hidden">Do meu jeito</span>
    </button>
  )
}

/**
 * Titulo, descricao e hashtags para subir o video.
 *
 * O app ja tem o roteiro inteiro, entao isto custa uma chamada e poupa o
 * trabalho manual que hoje acontece depois de cada render. Fica salvo no
 * projeto: reabrir nao gasta outra chamada.
 */
function Publicacao() {
  const metadata = useProject((s) => s.metadata)
  const script = useProject((s) => s.script)
  const transcript = useProject((s) => s.transcript)
  const busy = useProject((s) => s.busy)
  const generate = useProject((s) => s.generateMetadata)
  const [aberto, setAberto] = useState(false)
  const [copiado, setCopiado] = useState<string | null>(null)

  const temTexto = (script?.trim().length ?? 0) >= 40 || (transcript?.text?.trim().length ?? 0) >= 40

  const copiar = (chave: string, texto: string): void => {
    void window.dangai.copyText(texto)
    setCopiado(chave)
    window.setTimeout(() => setCopiado((atual) => (atual === chave ? null : atual)), 1400)
  }

  if (!temTexto) return null

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title="Título, descrição e hashtags a partir do roteiro"
        className={[
          'lift flex items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px]',
          metadata
            ? 'border-accent bg-accent-dim text-ink'
            : aberto
              ? 'border-line-strong bg-elevated text-ink'
              : 'border-line bg-elevated text-ink-3 hover:text-ink-2',
        ].join(' ')}
      >
        <Hash size={12} strokeWidth={1.5} />
        Publicação
      </button>

      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute bottom-[calc(100%+6px)] left-0 z-50 max-h-[360px] w-[420px] overflow-y-auto rounded-md p-3">
            {!metadata ? (
              <div className="flex flex-col items-start gap-2">
                <p className="text-[12px] leading-snug text-ink-3">
                  Escrevo três títulos, a descrição e as hashtags a partir do seu roteiro. Só o
                  texto sai da sua máquina.
                </p>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void generate()}
                  className="lift rounded-sm border border-line bg-elevated px-2.5 py-1.5 text-[12px] text-ink disabled:opacity-40"
                >
                  {busy ? 'Escrevendo...' : 'Escrever'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wide text-ink-3">Títulos</span>
                  {metadata.titles.map((titulo, index) => (
                    <button
                      key={titulo}
                      type="button"
                      onClick={() => copiar(`t${index}`, titulo)}
                      className="flex items-start gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] leading-snug text-ink-2 hover:bg-accent-dim hover:text-ink"
                    >
                      <span className="flex-1">{titulo}</span>
                      <span className="tnum shrink-0 text-[10px] text-ink-3">
                        {copiado === `t${index}` ? 'copiado' : `${titulo.length}`}
                      </span>
                    </button>
                  ))}
                </div>

                <Copiavel
                  rotulo="Descrição"
                  texto={metadata.description}
                  copiado={copiado === 'desc'}
                  onCopiar={() => copiar('desc', metadata.description)}
                />

                <Copiavel
                  rotulo="Hashtags"
                  texto={metadata.hashtags.map((tag) => `#${tag}`).join(' ')}
                  copiado={copiado === 'tags'}
                  onCopiar={() => copiar('tags', metadata.hashtags.map((tag) => `#${tag}`).join(' '))}
                />

                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void generate()}
                  className="self-start text-[11px] text-ink-3 hover:text-accent disabled:opacity-40"
                >
                  {busy ? 'Escrevendo...' : 'Escrever de novo'}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Copiavel({
  rotulo,
  texto,
  copiado,
  onCopiar,
}: {
  rotulo: string
  texto: string
  copiado: boolean
  onCopiar: () => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between">
        <span className="text-[10px] uppercase tracking-wide text-ink-3">{rotulo}</span>
        <span className="text-[10px] text-ink-3">{copiado ? 'copiado' : ''}</span>
      </div>
      <button
        type="button"
        onClick={onCopiar}
        className="rounded-sm px-2 py-1.5 text-left text-[12px] leading-snug text-ink-2 hover:bg-accent-dim hover:text-ink"
      >
        {texto}
      </button>
    </div>
  )
}

/** Uma linha escolhivel dentro do painel de estilo. */
function Opcao({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={[
        'rounded-sm border px-2 py-1 text-left text-[11px]',
        ativo
          ? 'border-accent bg-accent-dim text-ink'
          : 'border-line bg-elevated text-ink-2 hover:text-ink',
      ].join(' ')}
    >
      {children}
    </button>
  )
}

/**
 * Gancho e fechamento: dois campos de texto e o tempo de cada um.
 *
 * Os cards entram POR CIMA da imagem que ja estava ali -- nao esticam o video.
 * A narracao e continua e os blocos ja estao distribuidos sobre ela; abrir
 * espaco no comeco jogaria tudo que vem depois para fora de sincronia.
 */
function CardsControl() {
  const hookText = useProject((s) => s.hookText)
  const hookSec = useProject((s) => s.hookSec)
  const endText = useProject((s) => s.endText)
  const endSec = useProject((s) => s.endSec)
  const setCard = useProject((s) => s.setCard)
  const setPlayhead = useProject((s) => s.setPlayhead)
  const durationSec = useProject((s) => s.audio?.durationSec ?? 0)
  const [aberto, setAberto] = useState(false)

  const ativos = (hookText.trim() ? 1 : 0) + (endText.trim() ? 1 : 0)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title="Texto grande no começo e no fim do vídeo"
        className={[
          'lift flex items-center gap-1.5 rounded-sm border px-2.5 py-1.5 text-[11px]',
          ativos > 0
            ? 'border-accent bg-accent-dim text-ink'
            : aberto
              ? 'border-line-strong bg-elevated text-ink'
              : 'border-line bg-elevated text-ink-3 hover:text-ink-2',
        ].join(' ')}
      >
        <Type size={12} strokeWidth={1.5} />
        Cards
        {ativos > 0 && <span className="tnum">{ativos}</span>}
      </button>

      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute bottom-[calc(100%+6px)] left-0 z-50 w-[340px] rounded-md p-3">
            <CardField
              rotulo="Gancho"
              dica="Aparece no alto, nos primeiros segundos"
              text={hookText}
              seconds={hookSec}
              onText={(text) => setCard('hook', { text })}
              onSeconds={(seconds) => setCard('hook', { seconds })}
              onVer={() => setPlayhead(0)}
            />
            <div className="my-3 h-px bg-line" />
            <CardField
              rotulo="Fechamento"
              dica="Aparece no centro, no fim do vídeo"
              text={endText}
              seconds={endSec}
              onText={(text) => setCard('end', { text })}
              onSeconds={(seconds) => setCard('end', { seconds })}
              onVer={() => setPlayhead(Math.max(durationSec - endSec / 2, 0))}
            />
          </div>
        </>
      )}
    </div>
  )
}

function CardField({
  rotulo,
  dica,
  text,
  seconds,
  onText,
  onSeconds,
  onVer,
}: {
  rotulo: string
  dica: string
  text: string
  seconds: number
  onText: (text: string) => void
  onSeconds: (seconds: number) => void
  onVer: () => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] text-ink-2">{rotulo}</span>
        {text.trim().length > 0 && (
          <button
            type="button"
            onClick={onVer}
            className="text-[10px] text-ink-3 hover:text-accent"
          >
            ver no preview
          </button>
        )}
      </div>

      <input
        value={text}
        spellCheck={false}
        placeholder={dica}
        onChange={(event) => onText(event.target.value)}
        // Sem isso os atalhos globais disparam por baixo enquanto ele digita:
        // um espaco no texto viraria play/pause.
        onKeyDown={(event) => event.stopPropagation()}
        className="w-full select-text rounded-sm border border-line bg-surface px-2 py-1.5 text-[12px] text-ink placeholder:text-ink-3 focus:border-line-strong focus:outline-none"
      />

      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0.5}
          max={8}
          step={0.5}
          value={seconds}
          onChange={(event) => onSeconds(Number(event.target.value))}
          aria-label={`Duração do ${rotulo.toLowerCase()}`}
          className="dangai-range flex-1"
        />
        <span className="tnum w-[34px] shrink-0 text-right text-[11px] text-ink-3">
          {seconds.toFixed(1)}s
        </span>
      </div>
    </div>
  )
}

/**
 * O que o app percebe de errado antes de gastar um minuto renderizando.
 *
 * Nunca bloqueia o render: um bloco de meio segundo pode ser exatamente o que
 * ele quis. So nao pode acontecer de ele descobrir assistindo o MP4 pronto.
 *
 * Some quando nao ha nada a dizer -- um "tudo certo" permanente vira ruido e
 * ensina o olho a ignorar o canto da tela onde os avisos aparecem.
 */
function Preflight() {
  const plan = useProject((s) => s.plan)
  const images = useProject((s) => s.images)
  const captions = useProject((s) => s.captions)
  const captionsEnabled = useProject((s) => s.captionsEnabled)
  const durationSec = useProject((s) => s.audio?.durationSec ?? 0)
  const selectScene = useProject((s) => s.selectScene)
  const notaDoRoteiro = useProject((s) => roteiroNaoBate(s.script, s.transcript, s.scriptNote))
  const formato = useProject((s) => s.formato)
  const [aberto, setAberto] = useState(false)
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set())
  const setPlayhead = useProject((s) => s.setPlayhead)
  // (2.30) O que so os quadros e os sons contam: olhado quando ele abre a lista.
  const doConferir = useAvisosDoConferir()
  const olhando = useConferir((s) => s.olhando)

  const grupos = useMemo(
    () =>
      agruparAvisos(
        dedupe([...preflight({ plan, images, captions, captionsEnabled, durationSec, formato, notaDoRoteiro }), ...doConferir]),
      ),
    [plan, images, captions, captionsEnabled, durationSec, formato, notaDoRoteiro, doConferir],
  )

  if (!plan || plan.scenes.length === 0) return null
  const importantes = grupos.filter((g) => g.importante)
  const total = grupos.reduce((n, g) => n + g.avisos.length, 0)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (!aberto) void olharAsCenas()
          setAberto((v) => !v)
        }}
        title={
          total > 0
            ? `${total} ${total === 1 ? 'coisa' : 'coisas'} para olhar antes de renderizar`
            : 'Olha as cenas e os sons antes de renderizar: close demais, barra preta, personagem cortado, cena repetida, som alto'
        }
        className={botaoDaBarra(aberto ? 'aberto' : 'normal')}
      >
        {/* Ambar: e para olhar, mas nao e erro (o vermelho e do erro). Cinza quando nada estraga o video. */}
        {importantes.length > 0 ? (
          <TriangleAlert size={14} strokeWidth={1.5} className="text-[#e8b65c]" />
        ) : (
          <ListChecks size={14} strokeWidth={1.5} />
        )}
        {/*
          (2.22) O numero e de ASSUNTOS, e nao de avisos soltos: "198 avisos"
          ninguem le. Com algo que estraga o video, ele diz "importante".
        */}
        <span className="nome-do-botao group-data-[compacto]/barra:hidden">
          Conferir
        </span>
        {importantes.length > 0 && (
          <span className="tnum text-[11px] text-[#e8b65c]">{importantes.reduce((n, g) => n + g.avisos.length, 0)}</span>
        )}
      </button>

      {aberto && (
        <>
          {/* Fecha ao clicar fora sem virar modal: nao escurece nem prende o foco. */}
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute top-[calc(100%+6px)] right-0 z-50 flex max-h-[460px] w-[400px] flex-col gap-1 overflow-y-auto rounded-md p-1.5">
            {olhando && (
              <p className="flex items-center gap-2 px-2.5 py-2 text-[12px] text-ink-2">
                <Loader2 size={12} strokeWidth={1.75} className="animate-spin text-accent" />
                Olhando as cenas…
              </p>
            )}
            {!olhando && grupos.length === 0 && (
              <p className="px-2.5 py-2 text-[12px] text-ink-2">Tudo certo: nada para arrumar antes de renderizar.</p>
            )}
            {grupos.map((g) => {
              const expandido = abertos.has(g.tipo) || g.avisos.length === 1
              const alternar = (): void =>
                setAbertos((atual) => {
                  const novo = new Set(atual)
                  if (novo.has(g.tipo)) novo.delete(g.tipo)
                  else novo.add(g.tipo)
                  return novo
                })
              return (
                <div key={g.tipo} className="rounded-sm border border-line/60">
                  <button
                    type="button"
                    onClick={g.avisos.length > 1 ? alternar : undefined}
                    className={[
                      'flex w-full items-center gap-2 px-2.5 py-2 text-left',
                      g.avisos.length > 1 ? 'hover:bg-white/[0.04]' : 'cursor-default',
                    ].join(' ')}
                  >
                    <span className={['size-1.5 shrink-0 rounded-full', g.importante ? 'bg-[#e8b65c]' : 'bg-ink-3'].join(' ')} />
                    <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">{g.titulo}</span>
                    {g.avisos.length > 1 && (
                      <>
                        <span className="tnum shrink-0 rounded-full bg-white/[0.06] px-1.5 text-[10px] text-ink-2">{g.avisos.length}</span>
                        <ChevronDown
                          size={12}
                          strokeWidth={1.75}
                          className={['shrink-0 text-ink-3 transition-transform', expandido ? 'rotate-180' : ''].join(' ')}
                        />
                      </>
                    )}
                  </button>
                  {expandido && (
                    <ul className="border-t border-line/60 p-1">
                      {g.avisos.map((aviso, index) => (
                        <li key={`${aviso.tipo}-${index}`} className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={aviso.scene === undefined}
                            onClick={() => {
                              if (aviso.scene === undefined) return
                              selectScene(aviso.scene)
                              // A agulha vai junto: ele ve a cena do aviso na previa.
                              setPlayhead((plan.scenes[aviso.scene]?.start ?? 0) + 0.05)
                              setAberto(false)
                            }}
                            className={[
                              'w-full rounded-sm px-2 py-1.5 text-left text-[11px] leading-snug text-ink-2',
                              aviso.scene === undefined ? 'cursor-default' : 'hover:bg-accent-dim hover:text-ink',
                            ].join(' ')}
                          >
                            {aviso.texto}
                          </button>
                          {CONSERTOS[aviso.tipo] !== undefined && (
                            <button
                              type="button"
                              onClick={() => arrumar(aviso)}
                              title={CONSERTOS[aviso.tipo]}
                              className="shrink-0 rounded-sm border border-line px-1.5 py-1 text-[11px] text-ink-2 hover:border-accent hover:text-ink"
                            >
                              Arrumar
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Cama de musica: escolher a faixa e regular o quanto ela fica abaixo da voz.
 *
 * O deslizante so aparece depois que ha faixa -- antes disso ele nao controla
 * nada. O numero em dB fica a mostra porque e a unica forma de repetir o mesmo
 * equilibrio no proximo video sem depender do ouvido.
 */
function MusicControl() {
  const music = useProject((s) => s.music)
  const gainDb = useProject((s) => s.musicGainDb)
  const pickMusic = useProject((s) => s.pickMusic)
  const clearMusic = useProject((s) => s.clearMusic)
  const setMusicGain = useProject((s) => s.setMusicGain)

  if (!music) {
    return (
      <button
        type="button"
        onClick={() => void pickMusic()}
        title="Uma faixa por baixo da narração, em volume bem menor"
        className="lift flex items-center gap-1.5 rounded-sm border border-line bg-elevated px-2.5 py-1.5 text-[11px] text-ink-3 hover:text-ink-2"
      >
        <Music size={12} strokeWidth={1.5} />
        Música
      </button>
    )
  }

  return (
    <div className="flex items-center gap-2 rounded-sm border border-accent bg-accent-dim px-2.5 py-1.5">
      <Music size={12} strokeWidth={1.5} className="shrink-0 text-accent" />
      <button
        type="button"
        onClick={() => void pickMusic()}
        title={`${music.fileName} — clique para trocar`}
        className="max-w-[130px] truncate text-[11px] text-ink"
      >
        {music.fileName.replace(/\.[^.]+$/, '')}
      </button>

      <input
        type="range"
        min={MUSIC_GAIN_DB_MIN}
        max={MUSIC_GAIN_DB_MAX}
        step={1}
        value={gainDb}
        onChange={(event) => setMusicGain(Number(event.target.value))}
        aria-label="Volume da música"
        title="Quanto a música fica abaixo da narração"
        className="dangai-range w-[68px]"
      />
      <span className="tnum w-[38px] shrink-0 text-right text-[11px] text-ink-3">{gainDb} dB</span>

      <button
        type="button"
        onClick={clearMusic}
        aria-label="Tirar a música"
        title="Tirar a música"
        className="grid size-4 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink"
      >
        <X size={11} strokeWidth={1.5} />
      </button>
    </div>
  )
}

/**
 * O LAYOUT: onde mora o preview, e voltar tudo ao padrao. As divisorias em si
 * se arrastam direto na tela; aqui fica o que nao e arraste.
 */
function BotaoDeLayout() {
  const previewAoLado = useLayout((s) => s.previewAoLado)
  // No deitado o preview mora sempre ao lado dos paineis (2.21): so a divisoria muda.
  const emPe = useProject((s) => {
    const q = medidasDo(s.formato)
    return q.height > q.width
  })
  const mudar = useLayout((s) => s.mudar)
  const botoes = useBotoes((s) => s.jeito)
  const mudarBotoes = useBotoes((s) => s.mudar)
  const restaurar = useLayout((s) => s.restaurar)
  const [aberto, setAberto] = useState(false)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-label="Layout"
        title="Layout: botões com nome ou só ícone, e onde fica o preview"
        className={iconeDaBarra(aberto ? 'aberto' : 'normal')}
      >
        <LayoutPanelLeft size={15} strokeWidth={1.5} />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute top-[calc(100%+6px)] right-0 z-50 flex w-[290px] flex-col gap-1 rounded-md p-3">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">Botões</span>
            <div className="mb-2 flex">
              <Segmentos
                opcoes={[
                  { valor: 'nome' as const, rotulo: 'Ícone e nome', title: 'Cada botão com o nome do lado' },
                  { valor: 'icone' as const, rotulo: 'Só o ícone', title: 'Mais espaço: o nome aparece com o mouse em cima' },
                ]}
                ativo={(b) => botoes === b}
                onChange={mudarBotoes}
              />
            </div>
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">Preview</span>
            {emPe ? (
              <>
                <Opcao ativo={previewAoLado} onClick={() => mudar({ previewAoLado: true })}>
                  Preview ao lado do bloco
                </Opcao>
                <Opcao ativo={!previewAoLado} onClick={() => mudar({ previewAoLado: false })}>
                  Preview na direita, de cima a baixo
                </Opcao>
              </>
            ) : (
              <p className="px-2 py-1 text-[11px] leading-relaxed text-ink-2">
                No vídeo deitado o preview fica na direita, com todo o espaço que sobrar. Arraste a divisória entre
                os painéis e o preview para mudar o tamanho.
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                restaurar()
                setAberto(false)
              }}
              className="mt-1 rounded-sm px-2 py-1 text-left text-[11px] text-ink-3 hover:text-ink-2"
            >
              Voltar o layout ao padrão
            </button>
            <p className="px-2 text-[10px] leading-relaxed text-ink-3">
              Arraste as divisórias para mudar a altura da linha do tempo e a largura da coluna do bloco.
              Dois cliques numa divisória voltam aquele tamanho ao padrão.
            </p>
          </div>
        </>
      )}
    </div>
  )
}

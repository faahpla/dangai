import { roteiroNaoBate } from '@shared/preflight'
import { ItensDosModulosNaBarraDeStatus } from '@/modulos'
import { useEffect, useState } from 'react'
import {
  Loader2,
  Settings2,
  Sparkles,
  AudioWaveform,
  Rows3,
  FolderTree,
  Pilcrow,
  Download,
  Wand2,
  ShieldAlert,
} from 'lucide-react'
import { useProject } from '@/store/project'
import { copiarRelatorio, useRelatorioCopiado } from '@/store/relatorio'
import { useAviso } from '@/store/aviso'
import { PreparoPorTras } from './PreparoPorTras'
import { RELEASES_URL } from '@shared/channels'
import type { PlanOrigin } from '@shared/contract'

interface StatusBarProps {
  isDragging: boolean
}

/**
 * Barra inferior discreta. Carrega o feedback de progresso, o erro e a origem
 * do plano -- nenhum estado de carregamento fica sem sinal visivel. Erro e
 * texto vermelho discreto, e nada mais.
 *
 * Sem animacao de opacidade aqui: a barra e o unico canal de feedback do app, e
 * ela nao pode ficar invisivel se um frame engasgar.
 */
export function StatusBar({ isDragging }: StatusBarProps) {
  const busy = useProject((s) => s.busy)
  const error = useProject((s) => s.error)
  const audio = useProject((s) => s.audio)
  const lastOutput = useProject((s) => s.lastOutput)
  const planOrigin = useProject((s) => s.planOrigin)
  const aiNote = useProject((s) => s.aiNote)
  const notaDoRoteiro = useProject((s) => roteiroNaoBate(s.script, s.transcript, s.scriptNote))
  const scriptNote = useProject((s) => s.scriptNote)
  const sectionNote = useProject((s) => s.sectionNote)
  const dismissError = useProject((s) => s.dismissError)
  const openSettings = useProject((s) => s.openSettings)
  const openScript = useProject((s) => s.openScript)
  const appVersion = useProject((s) => s.appVersion)
  const videoPronto = useProject((s) => s.videoPronto)
  const videoProntoSaida = useProject((s) => s.videoProntoSaida)
  const cancelarVideoPronto = useProject((s) => s.cancelarVideoPronto)
  const relatorioCopiado = useRelatorioCopiado((s) => s.copiado)
  const aviso = useAviso((s) => s.texto)

  // So o nome do arquivo: o caminho inteiro e ruido, e o botao "Abrir pasta"
  // esta a um clique de distancia.
  const idleMessage = isDragging ? 'Solte para importar' : audio ? null : 'Solte a narração e as prints'

  return (
    <footer className="flex h-7 shrink-0 items-center justify-between gap-4 border-t border-line px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {/* O que os modulos ligados tem a dizer (ex.: uma analise rodando). */}
        <ItensDosModulosNaBarraDeStatus />
        <PreparoPorTras onde="barra" />
        {videoPronto ? (
          /*
            O upscale de video pronto leva MINUTOS -- cada quadro passa pelo
            modelo. Por isso a barra diz quanto falta e tem o Cancelar a mao,
            que mata o processo na hora e apaga o arquivo pela metade.
          */
          <span className="flex min-w-0 items-center gap-2 text-[11px] text-ink-2">
            <Loader2 size={12} strokeWidth={1.5} className="shrink-0 animate-spin text-accent" />
            <span className="truncate">
              Upscale de {videoPronto.nome} · {Math.min(99, Math.floor((videoPronto.feitos / Math.max(videoPronto.total, 1)) * 100))}%
              <span className="tnum text-ink-3"> ({videoPronto.feitos} de {videoPronto.total} quadros)</span>
            </span>
            <button
              type="button"
              onClick={() => void cancelarVideoPronto()}
              className="shrink-0 rounded-sm border border-line bg-elevated px-2 py-0.5 text-[11px] text-ink-2 hover:text-ink"
            >
              Cancelar
            </button>
          </span>
        ) : busy ? (
          <span className="flex items-center gap-2 text-[11px] text-ink-2">
            <Loader2 size={12} strokeWidth={1.5} className="animate-spin text-accent" />
            {busy}
          </span>
        ) : aviso ? (
          <span className="truncate text-[11px] text-ink-2" title={aviso}>
            {aviso}
          </span>
        ) : relatorioCopiado ? (
          <span className="truncate text-[11px] text-ink-2">
            Relatório copiado. Cole no Discord para quem vai ajudar.
          </span>
        ) : error ? (
          /*
            O ERRO com o "Copiar relatorio" do lado: o print mostra o recado, o
            relatorio mostra o que veio antes dele (o caso do meme do ajk).
          */
          <span className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={dismissError}
              className="truncate text-left text-[11px] text-danger"
              title={error}
            >
              {error}
            </button>
            <button
              type="button"
              onClick={() => void copiarRelatorio()}
              title="Copia a versão, o computador e o que o app anotou, para mandar a quem vai ajudar"
              className="shrink-0 rounded-sm border border-line bg-elevated px-2 py-0.5 text-[11px] text-ink-2 hover:text-ink"
            >
              Copiar relatório
            </button>
          </span>
        ) : videoProntoSaida ? (
          <span className="flex min-w-0 items-center gap-2 text-[11px] text-ink-2">
            <span className="truncate">Upscale pronto · {videoProntoSaida.split(/[\\/]/).pop()}</span>
            <button
              type="button"
              onClick={() => void window.dangai.revealFile(videoProntoSaida)}
              className="shrink-0 rounded-sm border border-line bg-elevated px-2 py-0.5 text-[11px] text-ink-2 hover:text-ink"
            >
              Abrir pasta
            </button>
          </span>
        ) : idleMessage ? (
          <span className="truncate text-[11px] text-ink-3">{idleMessage}</span>
        ) : (
          <EstadoDoSalvo ultimoVideo={lastOutput} />
        )}
      </div>

      {/* Antes do aviso do roteiro: quando o usuario soltou pastas e elas nao
          foram respeitadas, e isto que ele precisa ler primeiro. */}
      {!busy && sectionNote && (
        <span
          className="max-w-[340px] shrink-0 truncate text-[11px] text-ink-2"
          title={sectionNote}
        >
          {sectionNote}
        </span>
      )}

      {!busy && scriptNote && (
        <button
          type="button"
          onClick={() => openScript(true)}
          className="max-w-[340px] shrink-0 truncate text-[11px] text-ink-3 hover:text-ink-2"
          title={scriptNote}
        >
          {scriptNote}
        </button>
      )}

      {/*
        (2.22) De onde vieram as cenas so aparece quando NAO e o normal
        (montado pelo roteiro): ai e informacao; no normal era uma linha gasta.
      */}
      {!busy && planOrigin && planOrigin !== 'auto' && (
        <PlanBadge origin={planOrigin} note={aiNote} pelaNarracao={notaDoRoteiro !== null} />
      )}

      <UpdateChip appVersion={appVersion} />

      <button
        type="button"
        onClick={() => openSettings(true)}
        aria-label="Configurações"
        title="Configurações (Ctrl+,)"
        className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 transition-colors duration-150 hover:text-ink"
      >
        <Settings2 size={13} strokeWidth={1.5} />
      </button>
    </footer>
  )
}

/**
 * (2.22) O PROJETO ESTA SALVO? O rodape mostrava so o nome da narracao; agora
 * diz o que importa: "Salvo há 12 s · curto.dangai", "Salvando…", ou que o
 * projeto ainda nao tem arquivo (Ctrl+S). Depois do render, o nome do video.
 */
function EstadoDoSalvo({ ultimoVideo }: { ultimoVideo: string | null }) {
  const sujo = useProject((s) => s.projectDirty)
  const caminho = useProject((s) => s.projectPath)
  const [salvoEm, setSalvoEm] = useState<number>(() => Date.now())
  const [, setTique] = useState(0)

  useEffect(() => {
    if (!sujo) setSalvoEm(Date.now())
  }, [sujo, caminho])
  useEffect(() => {
    const id = window.setInterval(() => setTique((t) => t + 1), 10_000)
    return () => window.clearInterval(id)
  }, [])

  const video = ultimoVideo ? (
    <span className="truncate text-ink-3"> · Renderizado: {nomeDoArquivo(ultimoVideo)}</span>
  ) : null
  if (!caminho) {
    return (
      <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-ink-3" title="O projeto ainda não tem arquivo: Ctrl+S escolhe onde salvar">
        <span className="size-1.5 shrink-0 rounded-full bg-amber-400" />
        <span className="truncate">
          Sem arquivo · Ctrl+S para salvar
          {video}
        </span>
      </span>
    )
  }
  const seg = Math.max(0, Math.round((Date.now() - salvoEm) / 1000))
  const quando = seg < 10 ? 'agora' : seg < 60 ? `há ${seg} s` : seg < 3600 ? `há ${Math.floor(seg / 60)} min` : `há ${Math.floor(seg / 3600)} h`
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-ink-3" title={caminho}>
      <span className={['size-1.5 shrink-0 rounded-full', sujo ? 'bg-amber-400' : 'bg-emerald-400'].join(' ')} />
      <span className="truncate">
        {sujo ? 'Salvando…' : `Salvo ${quando}`}
        <span className="text-ink-3/70"> · {nomeDoArquivo(caminho)}</span>
        {video}
      </span>
    </span>
  )
}

function nomeDoArquivo(caminho: string): string {
  return caminho.split(/[\\/]/).pop() ?? caminho
}

/**
 * Versao instalada e estado da atualizacao, no mesmo lugar.
 *
 * A versao virou BOTAO por um motivo concreto: antes, "tudo em dia" e "o
 * updater esta morto" nao mostravam absolutamente nada, e nao havia como
 * distinguir os dois sem esperar sair uma versao nova e torcer. O Kintay
 * perguntou exatamente isso.
 *
 * O silencio continua sendo o normal -- um "tudo em dia" permanente vira ruido
 * e ensina o olho a ignorar este canto. A diferenca e que agora da para
 * PERGUNTAR, e a resposta aparece por alguns segundos.
 *
 * Baixar segue automatico; reiniciar segue sendo decisao do usuario.
 */
function UpdateChip({ appVersion }: { appVersion: string }) {
  const update = useProject((s) => s.update)
  const rendering = useProject((s) => s.render !== null)
  const [perguntou, setPerguntou] = useState(false)

  // A resposta de uma busca manual some sozinha: ela responde a uma pergunta,
  // nao e um estado permanente do app.
  useEffect(() => {
    if (!perguntou) return
    if (update?.state !== 'atual' && update?.state !== 'erro') return
    const id = window.setTimeout(() => setPerguntou(false), 5000)
    return () => window.clearTimeout(id)
  }, [perguntou, update])

  const perguntar = (): void => {
    setPerguntou(true)
    void window.dangai.checkUpdate()
  }

  /*
   * O Windows barrou o instalador.
   *
   * Vem ANTES de "pronta" porque e o mesmo momento visto de outro angulo: a
   * versao continua baixada e conferida no disco, e insistir no botao de
   * atualizar so repete o bloqueio -- foi o que aconteceu seis vezes seguidas
   * antes de isto existir.
   *
   * O chip vira LINK em vez de botao porque a saida nao esta mais aqui
   * dentro: o pacote em pasta da release nao passa por instalador nenhum, e e
   * a unica forma de atualizar enquanto o app nao for assinado.
   */
  if (update?.state === 'bloqueada') {
    return (
      <a
        href={`${RELEASES_URL}/tag/v${update.version}`}
        target="_blank"
        rel="noreferrer"
        title={[
          `O Windows recusou executar o instalador da ${update.version}.`,
          update.message,
          'A versao ja esta baixada e conferida. O que o sistema barra e o instalador,' +
            ' por ser um executavel novo e sem assinatura -- o app em si ele deixa abrir.',
          'Para atualizar sem instalador:' +
            `\n1. baixe Dangai-${update.version}-win-x64.zip nesta release` +
            '\n2. FECHE o Dangai (o Windows nao substitui arquivo em uso)' +
            '\n3. extraia por cima de %LOCALAPPDATA%\\Programs\\Dangai',
        ].join('\n\n')}
        className="flex shrink-0 items-center gap-1.5 rounded-sm border border-danger px-2 py-0.5 text-[11px] text-danger transition-colors duration-150 hover:bg-danger/10"
      >
        <ShieldAlert size={12} strokeWidth={1.5} />
        Windows barrou a {update.version} — baixar em pasta
      </a>
    )
  }

  if (update?.state === 'pronta') {
    return (
      <button
        type="button"
        disabled={rendering}
        onClick={() => void window.dangai.installUpdate()}
        title={rendering ? 'Termine o render primeiro' : `Instala a ${update.version} e reabre o app`}
        className="flex shrink-0 items-center gap-1.5 rounded-sm border border-accent bg-accent-dim px-2 py-0.5 text-[11px] text-ink disabled:opacity-40"
      >
        <Download size={12} strokeWidth={1.5} className="text-accent" />
        Atualizar para {update.version}
      </button>
    )
  }

  if (update?.state === 'baixando') {
    return (
      <span className="tnum flex shrink-0 items-center gap-1.5 text-[11px] text-ink-3">
        <Download size={12} strokeWidth={1.5} />
        Baixando atualização {Math.round(update.percent * 100)}%
      </span>
    )
  }

  if (update?.state === 'procurando') {
    return (
      <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-3">
        <Loader2 size={12} strokeWidth={1.5} className="animate-spin" />
        Procurando...
      </span>
    )
  }

  const resposta =
    perguntou && update?.state === 'atual'
      ? 'já está na última'
      : perguntou && update?.state === 'erro'
        ? 'não consegui verificar'
        : null

  if (!appVersion) return null

  return (
    <button
      type="button"
      onClick={perguntar}
      title={
        update?.state === 'erro'
          ? update.message
          : 'Versão instalada — clique para procurar atualização'
      }
      className={[
        'tnum flex shrink-0 items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-[11px] transition-colors duration-150',
        resposta === 'não consegui verificar' ? 'text-danger' : 'text-ink-3 hover:text-ink',
      ].join(' ')}
    >
      v{appVersion}
      {resposta && <span className="text-ink-3">· {resposta}</span>}
    </button>
  )
}

/**
 * De onde veio a distribuicao das cenas. O usuario precisa saber se a IA
 * participou ou se o app caiu no determinístico -- sem isso, um plano pior
 * chega sem explicacao.
 */
function PlanBadge({ origin, note, pelaNarracao }: { origin: PlanOrigin; note: string | null; pelaNarracao: boolean }) {
  const config: Record<PlanOrigin, { icon: typeof Sparkles; label: string }> = {
    // Cada bloco dura exatamente a frase que escolheu o clipe dele.
    auto: { icon: Wand2, label: 'Montado pelo roteiro' },
    ai: { icon: Sparkles, label: 'Cenas pela IA' },
    // "partes" e nao "pastas": a parte pode ter vindo de uma pasta solta na
    // janela ou de uma leva marcada na Biblioteca.
    sections: { icon: FolderTree, label: 'Cenas pelas partes' },
    rhythm: { icon: Pilcrow, label: 'Cenas pela pontuacao' },
    silence: { icon: AudioWaveform, label: 'Cenas pelas pausas' },
    equal: { icon: Rows3, label: 'Cenas divididas igualmente' },
  }
  const { icon: Icon, label: rotulo } = config[origin]
  // Montado com um roteiro que NAO casou: foi pela narracao, e nao pelo roteiro.
  const label = origin === 'auto' && pelaNarracao ? 'Montado pela narração' : rotulo

  return (
    <span
      className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-3"
      title={note ?? label}
    >
      <Icon size={12} strokeWidth={1.5} className={origin === 'ai' ? 'text-accent' : undefined} />
      {label}
    </span>
  )
}

import type { AnalysisResult, ImageAsset, ScenePlan, Transcript } from '@shared/contract'
import { CLIP_INTENSITY, CLIP_MOTION_CURVE } from '@shared/contract'
import {
  cutCandidatesFrom,
  paragraphEnds,
  planBySections,
  planWithoutAI,
  sanitize,
  snapToCandidates,
} from '@shared/plan'
import { transcriptFromScript } from '@shared/align'
import { alinharAoAudio } from './alinhador'
import { parseSrt } from './srt'
import { transcribe } from './whisper'
import { detectSilences } from './silence'
import { planWithAI } from './planner'
import { ErroDeIa, iaDisponivel } from './llm'
import { getSettings } from './settings'
import { vocabularioDaBiblioteca } from './vocabulario'

/**
 * A cadeia inteira: transcrever -> planejar -> sanear -> alinhar aos cortes
 * naturais.
 *
 * Cada degrau tem o degrau de baixo. O app nunca trava por causa da IA nem por
 * falta de internet; no pior caso perde a distribuicao inteligente das cenas e
 * entrega divisao igual, que ainda produz video valido.
 *
 *   texto:  .srt do usuario  ->  Whisper local     ->  (nenhum)
 *   plano:  Anthropic        ->  pausas naturais   ->  divisao igual
 */

export interface AnalyzeRequest {
  audioPath: string
  subtitlePath: string | null
  images: readonly ImageAsset[]
  durationSec: number
  /** Roteiro escrito pelo usuario. Vira a fonte do texto das legendas. */
  script: string | null
  /** Transcricao travada: usada no lugar do Whisper. Ver AnalyzeArgs. */
  transcript?: Transcript | null
}

export type AnalyzeProgress = (message: string) => void

export async function analyze(
  request: AnalyzeRequest,
  onProgress: AnalyzeProgress,
  /** Publica o keyframe no servidor local. So serve para ler a biblioteca. */
  publishThumb: (absolutePath: string) => string,
): Promise<AnalysisResult> {
  const resultado = await analisar(request, onProgress, publishThumb)
  return { ...resultado, plan: movimentoDeClipe(resultado.plan, request.images) }
}

/**
 * Clipe tambem nasce com movimento -- so que mais lento e em ritmo constante.
 *
 * Ate aqui o clipe nascia PARADO, com o argumento de que ele ja tem movimento
 * proprio e mover de novo enjoa. Na pratica isso virou trabalho manual: ele
 * montava trinta blocos e ligava o movimento um por um. Palavras dele: "e
 * melhor do que eu ficar colocando um por um".
 *
 * O efeito e o mesmo rodizio do print (ja veio escolhido pelo planejador). O
 * que muda e COMO: curva linear, porque num movimento lento o ease-in-out
 * trava as pontas, e intensidade pela metade, porque o clipe nao tem a folga
 * de escala que o print tem -- ver CLIP_INTENSITY.
 *
 * Fica aqui, numa passada so no fim, e nao dentro de cada planejador: sao cinco
 * origens de plano (partes, IA, pontuacao, pausas, divisao igual) e a regra e a
 * mesma para todas.
 */
function movimentoDeClipe(plan: ScenePlan, images: readonly ImageAsset[]): ScenePlan {
  return {
    ...plan,
    scenes: plan.scenes.map((scene) =>
      images[scene.imageIndex]?.kind === 'video'
        ? { ...scene, curve: CLIP_MOTION_CURVE, intensity: CLIP_INTENSITY }
        : scene,
    ),
  }
}

async function analisar(
  request: AnalyzeRequest,
  onProgress: AnalyzeProgress,
  publishThumb: (absolutePath: string) => string,
): Promise<AnalysisResult> {
  const { audioPath, subtitlePath, images, durationSec, script } = request

  /*
   * A dica do Whisper sai da BIBLIOTECA, e nao dos nomes dos arquivos.
   *
   * Os nomes dos arquivos eram vocabulario ruim -- "print-1.jpg" o
   * buildVocabularyPrompt descarta quase inteiro -- e, pior, eram DIFERENTES da
   * dica que a Biblioteca usava. Duas dicas diferentes para o mesmo audio
   * significavam duas transcricoes diferentes, e por isso abrir a Biblioteca
   * mandava o Whisper rodar tudo de novo.
   *
   * Com a mesma dica dos dois lados, a primeira transcricao serve para as duas
   * telas -- e ainda por cima e a boa, a que conhece os nomes dos personagens.
   */
  /*
   * Transcricao TRAVADA (a voz gerada ja trouxe os tempos): nada de Whisper.
   * Marcada como alinhada, o applyScript abaixo so casa o texto do roteiro
   * sobre estes tempos, sem ouvir o audio.
   */
  const travada = request.transcript && request.transcript.words.length > 0 ? request.transcript : null
  const nomes = travada ? [] : await vocabularioDaBiblioteca(publishThumb)
  const measured = travada
    ? { ...travada, alinhado: true }
    : await getTranscript(
        audioPath,
        subtitlePath,
        nomes.length > 0 ? nomes : images.map((image) => image.fileName),
        onProgress,
      )

  const { transcript, scriptNote } = await applyScript(script, measured, onProgress, audioPath)

  // -------------------------------------------------- degrau 0: partes do roteiro
  //
  // Vem ANTES da IA de proposito. Quando o usuario soltou pastas, ele ja disse
  // qual material pertence a qual parte -- e uma decisao dele, explicita, que
  // nenhum modelo tem porque revisar. A IA continua no caminho de sempre para
  // quem solta arquivo solto.
  const porPartes = planFromSections(images, durationSec, transcript)
  if (porPartes.plan) {
    const snapped = transcript
      ? snapToCandidates(porPartes.plan, transcript.cutCandidates, durationSec, images.length)
      : porPartes.plan
    return {
      plan: snapped,
      origin: 'sections',
      transcript,
      aiNote: null,
      scriptNote,
      sectionNote: porPartes.note,
    }
  }

  // --------------------------------------------- uma imagem so: nada a decidir
  //
  // Com UMA imagem o plano e um so: ela do zero ao fim. Perguntar a IA e so
  // esperar -- no "Legendar video pronto" (o video inteiro e um bloco) o Gemini
  // deu 503, depois 2 minutos sem resposta, e a legenda nao chegava (11/2026).
  if (images.length <= 1) {
    return withoutAI(images.length, durationSec, transcript, null, scriptNote, porPartes.note)
  }

  // --------------------------------------------------------------- degrau 1: IA
  // Qualquer provedor serve (Gemini ou Anthropic): o llm.ts escolhe pela chave.
  if (iaDisponivel() && transcript && transcript.text.length > 0) {
    try {
      onProgress('Distribuindo as cenas...')
      const raw = await planWithAI({
        imageCount: images.length,
        durationSec,
        transcript,
        imageNames: images.map((image) => image.fileName),
      })

      // Mesmo vindo da IA, o plano passa pelo saneamento e pelo snap. As
      // garantias do produto nao dependem de o modelo ter obedecido.
      const clean = sanitize(raw, images.length, durationSec)
      const snapped = snapToCandidates(
        clean,
        transcript.cutCandidates,
        durationSec,
        images.length,
      )

      return {
        plan: snapped,
        origin: 'ai',
        transcript,
        aiNote: null,
        scriptNote,
        sectionNote: porPartes.note,
      }
    } catch (err) {
      // Falha da IA nunca sobe: vira uma nota e o fallback assume.
      const note = err instanceof Error ? err.message : String(err)
      return withoutAI(
        images.length,
        durationSec,
        transcript,
        // A nota do llm.ts ja diz o que fazer (a cota do dia do Gemini, por
        // exemplo, renova a meia-noite); o friendlyAiNote fica para o resto.
        err instanceof ErroDeIa
          ? `${err.nota} Cenas distribuídas pelas pausas da narração.`
          : friendlyAiNote(note),
        scriptNote,
        porPartes.note,
      )
    }
  }

  // ------------------------------------------------- degrau 2 e 3: sem IA
  //
  // Nunca degradar em silencio. Se o usuario configurou a chave e mesmo assim
  // caiu no fallback, ele precisa saber o motivo e o que fazer -- senao fica
  // com um resultado pior sem explicacao nenhuma.
  return withoutAI(
    images.length,
    durationSec,
    transcript,
    whyNoAI(iaDisponivel(), transcript),
    scriptNote,
    porPartes.note,
  )
}

/**
 * Troca o texto medido pelo texto do roteiro, mantendo os tempos.
 *
 * Se o roteiro nao casar com o audio (roteiro de outro episodio, ou colado pela
 * metade), fica com a transcricao original e avisa. Silenciosamente usar um
 * roteiro errado produziria legendas confiantes e completamente fora.
 */
export async function applyScript(
  script: string | null,
  measured: Transcript | null,
  onProgress: AnalyzeProgress,
  /** O audio, para o alinhamento forcado. Sem ele fica o tempo do Whisper. */
  audioPath: string | null,
): Promise<{ transcript: Transcript | null; scriptNote: string | null }> {
  const trimmed = script?.trim()
  if (!trimmed) return { transcript: measured, scriptNote: null }

  if (!measured || measured.words.length === 0) {
    return {
      transcript: measured,
      scriptNote:
        'Roteiro recebido, mas sem tempos para casar. E preciso o Whisper ou um .srt para saber quando cada palavra e dita.',
    }
  }

  onProgress('Casando o roteiro com a narração...')
  const aligned = transcriptFromScript(trimmed, measured)

  if ('falha' in aligned) {
    // Cada caso com o recado dele: o "nao bate" generico escondia o audio que
    // so parou antes da hora (e esse e facil de consertar).
    const scriptNote =
      aligned.falha === 'acaba-antes'
        ? `A narração acaba antes do roteiro: faltam ${aligned.faltam} palavras ("${aligned.trecho}"). Legendas mantidas pela transcrição.`
        : aligned.falha === 'comeca-depois'
          ? `A narração comeca depois do início do roteiro: faltam ${aligned.faltam} palavras no começo ("${aligned.trecho}"). Legendas mantidas pela transcrição.`
          : 'Esse roteiro não bate com essa narração — legendas mantidas pela transcrição. Confira se e o texto deste áudio.'
    return { transcript: measured, scriptNote }
  }

  const pct = Math.round((aligned.anchored / aligned.total) * 100)
  const casado = {
    transcript: aligned.transcript,
    scriptNote: `Legendas do roteiro — ${pct}% das palavras com tempo medido.`,
  }
  if (!audioPath) return casado
  /*
   * Ja alinhada (a Biblioteca reaproveita a transcricao do projeto ao abrir):
   * casar o roteiro com ela devolve os mesmos tempos, e alinhar de novo so
   * custaria segundos de GPU para chegar ao mesmo lugar.
   */
  if (measured.alinhado) {
    return {
      transcript: { ...aligned.transcript, alinhado: true, ...(measured.noSom ? { noSom: true } : {}) },
      scriptNote: 'Legendas do roteiro, sincronizadas palavra a palavra com a narração.',
    }
  }

  /*
   * O CASAMENTO DECIDE O TEXTO, O ALINHAMENTO DECIDE O TEMPO.
   *
   * O Whisper continua aqui para duas coisas que so ele faz: dizer se o
   * roteiro e mesmo deste audio, e servir de reserva. O tempo de cada palavra
   * passa a vir do alinhamento forcado -- ver @shared/alinhar e ./alinhador.
   */
  const refinado = await sincronizar(aligned.transcript, audioPath, onProgress)
  if (refinado.transcript) return { transcript: refinado.transcript, scriptNote: refinado.nota }
  return { transcript: aligned.transcript, scriptNote: `${casado.scriptNote} ${refinado.nota}` }
}

/**
 * Troca os tempos das palavras pelos do alinhamento forcado.
 *
 * Devolve `transcript: null` quando nao deu -- sem internet no primeiro
 * download, ou roteiro que o modelo nao reconhece no audio --, com a nota do
 * porque. Nunca derruba a analise: o tempo do Whisper e pior, mas existe.
 */
export async function sincronizar(
  transcript: Transcript,
  audioPath: string,
  onProgress: AnalyzeProgress,
): Promise<{ transcript: Transcript | null; nota: string }> {
  try {
    const r = await alinharAoAudio(
      audioPath,
      transcript.words.map((w) => w.text),
      onProgress,
    )
    if (!r) return { transcript: null, nota: 'Sincronia fina indisponível para este roteiro.' }
    // O mesmo limite do LegendAI: abaixo disto o texto nao e o que se ouve.
    if (r.score < 0.35) {
      return {
        transcript: null,
        nota: 'A sincronia fina não reconheceu o roteiro no áudio — mantidos os tempos do Whisper.',
      }
    }
    const words = transcript.words.map((w, i) => ({
      ...w,
      start: r.tempos[i]!.start,
      end: Math.max(r.tempos[i]!.end, r.tempos[i]!.start),
    }))
    return {
      transcript: {
        ...transcript,
        words,
        cutCandidates: cutCandidatesFrom(words, transcript.segments),
        alinhado: true,
        noSom: true,
      },
      nota: 'Legendas do roteiro, sincronizadas palavra a palavra com a narração.',
    }
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro)
    return { transcript: null, nota: `Sincronia fina indisponível (${motivo.slice(0, 80)}).` }
  }
}

/**
 * Tenta montar o plano por partes, e explica em portugues quando nao da.
 *
 * A explicacao nao e cortesia: marcar as partes e um pedido explicito do
 * usuario, e ignorar esse pedido em silencio faria o video sair com o material
 * na parte errada sem ninguem perceber. Num video de teoria isso e pior que nao
 * ter imagem -- a imagem passa a contradizer a narracao.
 *
 * A parte pode ter vindo de duas maneiras, e as mensagens daqui nao citam
 * nenhuma das duas: soltando pastas na janela, ou marcando levas na Biblioteca.
 * Falar em "pasta" para quem usou a Biblioteca mandaria arrumar algo que ele
 * nem abriu.
 */
function planFromSections(
  images: readonly ImageAsset[],
  durationSec: number,
  transcript: Transcript | null,
): { plan: ScenePlan | null; note: string | null } {
  const seccionadas = images.filter((image) => image.section !== null)
  if (seccionadas.length === 0) return { plan: null, note: null }

  if (seccionadas.length !== images.length) {
    return {
      plan: null,
      note: 'Ha material com parte e material solto no mesmo projeto. Cenas distribuídas como de costume — deixe tudo em partes para o app respeita-las.',
    }
  }

  // Conta quanto material caiu em cada parte, na ordem em que foram criadas.
  const contagem: number[] = []
  for (const image of seccionadas) {
    const s = image.section!
    contagem[s] = (contagem[s] ?? 0) + 1
  }
  if (contagem.some((c) => c === undefined)) {
    return { plan: null, note: 'Uma das partes ficou sem material. Cenas distribuídas como de costume.' }
  }

  if (!transcript || transcript.words.length < 2) {
    return {
      plan: null,
      note: 'Sem roteiro cronometrado, o app não sabe onde cada parte comeca. Cole o roteiro com uma linha em branco entre as partes.',
    }
  }

  const partesDoRoteiro = paragraphEnds(transcript.words).length + 1
  if (partesDoRoteiro !== contagem.length) {
    return {
      plan: null,
      note: `Seu roteiro tem ${partesDoRoteiro} ${partesDoRoteiro === 1 ? 'parte' : 'partes'} e o material está em ${contagem.length}. Separe as partes do roteiro com uma linha em branco, ou ajuste o material.`,
    }
  }

  const plan = planBySections(contagem, durationSec, transcript.words)
  if (!plan) {
    return {
      plan: null,
      note: 'As partes batem, mas não cabe tanto material no tempo de cada uma. Cenas distribuídas como de costume.',
    }
  }

  return {
    plan,
    note: `${contagem.length} partes, cada uma com o seu material.`,
  }
}

function whyNoAI(hasKey: boolean, transcript: Transcript | null): string | null {
  if (!hasKey) {
    return 'Sem chave da API — cenas distribuídas pelas pausas da narração.'
  }
  if (!transcript || transcript.text.length === 0) {
    return 'Sem transcrição da narração — cenas distribuídas pelas pausas. Solte o .srt junto do áudio, ou conecte a internet uma vez para o Dangai baixar o Whisper.'
  }
  return null
}

function withoutAI(
  imageCount: number,
  durationSec: number,
  transcript: Transcript | null,
  aiNote: string | null,
  scriptNote: string | null,
  /** Por que as pastas nao foram respeitadas, quando havia pastas. */
  sectionNote: string | null = null,
): AnalysisResult {
  const { plan, origin } = planWithoutAI(imageCount, durationSec, transcript)
  const snapped = transcript
    ? snapToCandidates(plan, transcript.cutCandidates, durationSec, imageCount)
    : plan
  return { plan: snapped, origin, transcript, aiNote, scriptNote, sectionNote }
}

/**
 * .srt ganha do Whisper quando existe: os tempos ja foram conferidos pelo
 * usuario e o parse e instantaneo. Sem nenhum dos dois, ainda sobram as pausas.
 */
/**
 * Duracao minima de uma palavra, em segundos. Perto de um frame e meio.
 *
 * O whisper.cpp as vezes devolve token com start igual ao end. Palavra de
 * duracao zero envenena tudo que le tempo dela: a legenda que comeca nela nasce
 * sem duracao, o marcador de karaoke nunca a acende, e o corte por palavra
 * ganha uma fronteira que nao existe.
 */
const MINIMO_POR_PALAVRA = 0.06

/**
 * Da duracao para as palavras que vieram com zero.
 *
 * So estica para a DIREITA, e no maximo ate onde a proxima palavra comeca:
 * assim ninguem e deslocado e nada se sobrepoe. Nao inventa tempo -- apenas
 * usa o silencio que ja estava ali entre uma palavra e a seguinte.
 */
function comDuracaoMinima(transcript: Transcript): Transcript {
  if (transcript.words.length === 0) return transcript

  const words = transcript.words.map((word) => ({ ...word }))
  for (const [i, word] of words.entries()) {
    if (word.end - word.start >= MINIMO_POR_PALAVRA) continue
    const teto = words[i + 1]?.start ?? word.start + MINIMO_POR_PALAVRA
    word.end = Math.max(word.end, Math.min(word.start + MINIMO_POR_PALAVRA, teto))
  }
  return { ...transcript, words }
}

async function getTranscript(
  audioPath: string,
  subtitlePath: string | null,
  imageNames: readonly string[],
  onProgress: AnalyzeProgress,
): Promise<Transcript | null> {
  if (subtitlePath) {
    onProgress('Lendo a legenda...')
    try {
      return comDuracaoMinima(parseSrt(subtitlePath))
    } catch {
      // .srt ilegivel nao interrompe: tenta transcrever.
    }
  }

  try {
    const settings = getSettings()
    const fromWhisper = await transcribe(
      audioPath,
      settings.whisperModel,
      onProgress,
      imageNames,
    )
    if (fromWhisper) return comDuracaoMinima(fromWhisper)
  } catch {
    // Whisper indisponivel ou falhou: sobra a deteccao de pausas.
  }

  onProgress('Procurando as pausas da narração...')
  try {
    const silences = await detectSilences(audioPath)
    if (silences.length === 0) return null
    return {
      source: 'silence',
      words: [],
      segments: [],
      text: '',
      cutCandidates: silences,
    }
  } catch {
    return null
  }
}

/** Traduz a falha tecnica em algo que diga o que fazer. */
function friendlyAiNote(raw: string): string {
  const lower = raw.toLowerCase()
  if (lower.includes('401') || lower.includes('authentication') || lower.includes('api key')) {
    return 'Chave da API recusada — confira em configurações. Cenas distribuídas pelas pausas.'
  }
  if (lower.includes('429') || lower.includes('rate')) {
    return 'Limite da API atingido. Cenas distribuídas pelas pausas da narração.'
  }
  if (lower.includes('fetch') || lower.includes('network') || lower.includes('enotfound')) {
    return 'Sem conexão com a API. Cenas distribuídas pelas pausas da narração.'
  }
  return `A IA não respondeu (${raw.slice(0, 60)}). Cenas distribuídas pelas pausas.`
}

/**
 * So o TEXTO da narracao, sem planejar nada.
 *
 * A montagem automatica precisa saber o que a narracao diz ANTES de existir
 * qualquer imagem -- e dai que ela tira quem esta em cada frase e quanto tempo
 * cada frase dura. O caminho normal nao serve porque ele ja quer as imagens na
 * mao para distribuir.
 *
 * Reusa exatamente a mesma cadeia (legenda -> Whisper -> roteiro por cima),
 * entao o texto da montagem automatica e o mesmo que apareceria na legenda.
 */
export async function transcriptOnly(
  audioPath: string,
  subtitlePath: string | null,
  script: string | null,
  /** Nomes proprios para enviesar o Whisper -- ver buildVocabularyPrompt. */
  vocabulary: readonly string[],
  onProgress: AnalyzeProgress,
): Promise<{ transcript: Transcript | null; scriptNote: string | null }> {
  const measured = await getTranscript(audioPath, subtitlePath, vocabulary, onProgress)
  return applyScript(script, measured, onProgress, audioPath)
}

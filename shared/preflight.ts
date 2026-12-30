import {
  CAPTION_CHARS_PER_LINE,
  FORMATO_PADRAO,
  medidasDo,
  type Formato,
  type CaptionBlock,
  type ImageAsset,
  type ScenePlan,
  type Transcript,
} from './contract'
import { avisoDeVideoCurto } from './duracao-minima'

/**
 * O ROTEIRO QUE NAO BATEU com a narracao: havia roteiro, mas a transcricao
 * que esta valendo nao veio dele (veio do que o Whisper ouviu). As legendas e
 * os cortes seguem o audio, e nao o texto que ele escreveu. Devolve o recado
 * (o da analise, quando ha), ou null quando esta tudo certo.
 */
export function roteiroNaoBate(
  script: string | null,
  transcript: Transcript | null,
  scriptNote: string | null,
): string | null {
  if (!script?.trim() || !transcript || transcript.source === 'script') return null
  return scriptNote ?? 'O roteiro não bate com esta narração.'
}

/**
 * O que o app percebe de errado ANTES de gastar um minuto renderizando.
 *
 * Nada aqui impede o render. Sao observacoes, e a decisao continua sendo do
 * usuario -- um bloco de 0,5s pode ser exatamente o efeito que ele quer. O que
 * nao pode e ele descobrir o problema depois, assistindo o MP4 pronto.
 *
 * Roda no renderer, sobre estado que ja existe. E funcao pura de proposito:
 * da para testar cada regra sem abrir o app.
 */

export type AvisoTipo =
  | 'bloco-curto'
  | 'legenda-comprida'
  | 'imagem-pequena'
  | 'sobra-de-audio'
  | 'legenda-desligada'
  | 'roteiro-nao-bate'
  // (2.30) O Conferir: ver shared/conferir.ts.
  | 'super-close'
  | 'barra-preta'
  | 'personagem-cortado'
  | 'cena-repetida'
  | 'som-alto'
  | 'som-fora-do-corte'
  | 'fora-da-fala'
  // (2.33) Um desenho gravado que ficou para tras da voz: ver shared/desenho.ts.
  | 'desenho-atrasado'
  // (2.33) O short com menos de 61 s: ver shared/duracao-minima.ts.
  | 'video-curto'
  // (2.31) O equilibrio do video inteiro: ver shared/medidor.ts.
  | 'ritmo'

export interface Aviso {
  tipo: AvisoTipo
  /** Frase pronta para a interface, ja explicando a consequencia. */
  texto: string
  /** Bloco a selecionar quando o usuario clica no aviso. */
  scene?: number
  /** (2.30) O som do aviso, para o "Arrumar". */
  som?: string
  /** (2.33) O lugar do desenho, para o "Arrumar". */
  desenho?: { cena: number; metade: 'cima' | 'baixo' } | { clipe: string }
}

/**
 * Abaixo disto o bloco pisca em vez de ser visto.
 *
 * 0,8s sao 19 frames a 23,976 -- e o ponto em que a imagem deixa de registrar
 * como cena e vira um flash entre duas outras.
 */
const BLOCO_CURTO_SEC = 0.8

/**
 * Quanto de ampliacao ainda passa sem borrar.
 *
 * O numero parece alto e nao e. Virar um 16:9 em 9:16 obriga a recortar uma
 * fatia estreita e estica-la: um print de 1920x1080 -- a entrada NORMAL deste
 * app -- ja sai ampliado 2,04x, e sempre saiu. Avisar sobre isso seria acusar
 * cem por cento das imagens de cem por cento dos projetos, e um aviso que
 * aparece sempre ensina o olho a ignorar o lugar onde os avisos moram.
 *
 * 2,5x e o primeiro degrau ACIMA do normal: pega 1280x720 (3,07x) e o que vier
 * pior, sem incomodar quem esta trabalhando em 1080p.
 */
const AMPLIACAO_MAXIMA = 2.5

/** Silencio no fim que denuncia plano mais curto que a narracao. */
const SOBRA_SEC = 0.5

export interface PreflightInput {
  plan: ScenePlan | null
  images: readonly ImageAsset[]
  captions: readonly CaptionBlock[]
  captionsEnabled: boolean
  durationSec: number
  /** O quadro em que estas imagens vao cair. Ausente = o vertical de sempre. */
  formato?: Formato
  /** O recado de roteiroNaoBate, quando o roteiro nao casou com a narracao. */
  notaDoRoteiro?: string | null
}

export function preflight({
  plan,
  images,
  captions,
  captionsEnabled,
  durationSec,
  formato = FORMATO_PADRAO,
  notaDoRoteiro = null,
}: PreflightInput): Aviso[] {
  if (!plan || plan.scenes.length === 0) return []

  // A ampliacao de uma imagem depende do QUADRO: a mesma foto que estica num
  // 9:16 pode caber folgada num 16:9, e vice-versa.
  const medidas = medidasDo(formato)

  const avisos: Aviso[] = []

  /*
   * Primeiro da lista: e o erro que mais estraga o video. Antes ele so
   * aparecia cortado na barra de status, e o rodape ainda dizia "Montado pelo
   * roteiro" -- um audio de outro assunto virava 59 cenas aleatorias calado.
   */
  if (notaDoRoteiro) {
    avisos.push({
      tipo: 'roteiro-nao-bate',
      texto: `O roteiro não bate com a narração: as legendas e os cortes seguem o que foi falado, e não o roteiro. ${notaDoRoteiro}`,
    })
  }

  const curto = avisoDeVideoCurto(durationSec, formato)
  if (curto) avisos.push({ tipo: 'video-curto', texto: curto })

  plan.scenes.forEach((scene, index) => {
    const duracao = scene.end - scene.start
    if (duracao < BLOCO_CURTO_SEC) {
      avisos.push({
        tipo: 'bloco-curto',
        texto: `Bloco ${index + 1} tem ${duracao.toFixed(1)}s e vai passar como um flash`,
        scene: index,
      })
    }

    const image = images[scene.imageIndex]
    if (!image) return

    // A imagem cobre o quadro, entao quem manda e o lado que precisa esticar
    // mais -- exatamente o mesmo calculo que o recorte faz com sharp, e contra
    // o tamanho de RENDER (com a folga do Ken Burns), que e o que de fato sai.
    const ampliacao = Math.max(medidas.renderWidth / image.width, medidas.renderHeight / image.height)
    if (ampliacao > AMPLIACAO_MAXIMA) {
      avisos.push({
        tipo: 'imagem-pequena',
        texto: `"${image.fileName}" tem ${image.width}x${image.height} e precisa ser ampliada ${ampliacao.toFixed(1)}x — vai sair mole`,
        scene: index,
      })
    }
  })

  if (captionsEnabled) {
    for (const block of captions) {
      const texto = block.words.map((word) => word.text).join(' ')
      if (texto.length > CAPTION_CHARS_PER_LINE) {
        avisos.push({
          tipo: 'legenda-comprida',
          texto: `A legenda "${texto}" tem ${texto.length} letras e vai encolher para caber na tela`,
        })
      }
    }
  } else if (captions.length > 0) {
    avisos.push({
      tipo: 'legenda-desligada',
      texto: `Ha ${captions.length} legendas prontas, mas elas não vão entrar no vídeo`,
    })
  }

  const fim = plan.scenes[plan.scenes.length - 1]?.end ?? 0
  if (durationSec - fim > SOBRA_SEC) {
    avisos.push({
      tipo: 'sobra-de-audio',
      texto: `Sobram ${(durationSec - fim).toFixed(1)}s de narração depois da última imagem — esse trecho sai preto`,
      scene: plan.scenes.length - 1,
    })
  }

  return avisos
}

/**
 * Uma imagem so aparece uma vez na lista, mesmo ocupando varios blocos.
 *
 * Sem isto, a mesma imagem pequena repetida em cinco blocos produziria cinco
 * avisos identicos e enterraria os outros.
 */
export function dedupe(avisos: readonly Aviso[]): Aviso[] {
  const vistos = new Set<string>()
  return avisos.filter((aviso) => {
    if (vistos.has(aviso.texto)) return false
    vistos.add(aviso.texto)
    return true
  })
}

/**
 * (2.22) OS AVISOS POR ASSUNTO. "198 avisos" ninguem le: a lista vira poucos
 * grupos, os que estragam o video primeiro, cada um com quantos sao.
 * `importante` = sai errado no MP4 (tela preta, imagem mole, legenda de outro
 * texto); o resto e para olhar se quiser.
 */
export const GRUPOS_DE_AVISO: Record<AvisoTipo, { titulo: string; importante: boolean; ordem: number }> = {
  'roteiro-nao-bate': { titulo: 'O roteiro não bate com a narração', importante: true, ordem: 0 },
  'sobra-de-audio': { titulo: 'Fim do vídeo sem imagem', importante: true, ordem: 1 },
  'video-curto': { titulo: 'Vídeo com menos de 61 segundos', importante: true, ordem: 0.5 },
  'imagem-pequena': { titulo: 'Imagens pequenas (vão sair moles)', importante: true, ordem: 2 },
  'barra-preta': { titulo: 'Barra preta aparecendo', importante: true, ordem: 3 },
  'super-close': { titulo: 'Close demais', importante: true, ordem: 4 },
  'personagem-cortado': { titulo: 'Personagem cortado pela borda', importante: true, ordem: 5 },
  'cena-repetida': { titulo: 'Cenas repetidas', importante: true, ordem: 6 },
  'som-alto': { titulo: 'Som mais alto que a voz', importante: true, ordem: 7 },
  'som-fora-do-corte': { titulo: 'Som fora do corte', importante: false, ordem: 8 },
  'desenho-atrasado': { titulo: 'Desenho animado fora da fala', importante: true, ordem: 7.5 },
  'fora-da-fala': { titulo: 'Imagem, legenda e voz desencontradas', importante: false, ordem: 9 },
  ritmo: { titulo: 'Equilíbrio do vídeo', importante: false, ordem: 9.5 },
  'bloco-curto': { titulo: 'Blocos curtos (passam como flash)', importante: false, ordem: 10 },
  'legenda-comprida': { titulo: 'Legendas compridas (encolhem para caber)', importante: false, ordem: 11 },
  'legenda-desligada': { titulo: 'Legendas desligadas', importante: false, ordem: 12 },
}

export interface GrupoDeAvisos {
  tipo: AvisoTipo
  titulo: string
  importante: boolean
  avisos: Aviso[]
}

export function agruparAvisos(avisos: readonly Aviso[]): GrupoDeAvisos[] {
  const porTipo = new Map<AvisoTipo, Aviso[]>()
  for (const a of avisos) {
    const lista = porTipo.get(a.tipo) ?? []
    lista.push(a)
    porTipo.set(a.tipo, lista)
  }
  return [...porTipo.entries()]
    .map(([tipo, lista]) => ({ tipo, ...GRUPOS_DE_AVISO[tipo], avisos: lista }))
    .sort((a, b) => GRUPOS_DE_AVISO[a.tipo].ordem - GRUPOS_DE_AVISO[b.tipo].ordem)
    .map(({ ordem: _o, ...g }) => g)
}

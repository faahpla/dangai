import {
  captionPresetSchema,
  captionStyleSchema,
  curvaGuardadaSchema,
  type CaptionPreset,
  type CaptionStyle,
  type CurvaDaEntrada,
  type CurvaGuardada,
  nomeDaFonteNaTela,
} from '@shared/contract'
import { useProject } from './project'
import { resolverFonte } from './projeto/estilo'
import { estaCarregando } from './quiet'
import { estaDesfazendo } from './undo'
import { exportarPreset, importarPreset, nomeLivre } from './arquivo-de-preset'

/**
 * O estilo de legenda vira PADRAO do proximo video.
 *
 * Cor, altura, tamanho, fonte, animacao, marcacao, sombra e contorno sao gosto
 * dele, nao caracteristica de um video. Guardados so no projeto, cada video
 * novo nascia no padrao de fabrica e obrigava a refazer os mesmos ajustes --
 * "toda vez ficar alterando e um saco".
 *
 * As curvas de movimento ja moravam nas configuracoes pelo mesmo motivo. Isto
 * e o irmao delas.
 *
 * O PROJETO CONTINUA MANDANDO NO QUE E DELE. Abrir um video antigo mostra o
 * estilo que aquele video tinha, e nao o de agora -- por isso o salvamento
 * ignora tudo que acontece enquanto um projeto esta sendo carregado. O padrao
 * so serve para quem comeca do zero.
 */

/** Espera o gesto terminar: arrastar um slider dispara dezenas de mudancas. */
const ESPERA_MS = 600

let timer: ReturnType<typeof setTimeout> | null = null

export function estiloAtual(): CaptionStyle {
  return estiloDe(useProject.getState())
}

function estiloDe(s: ReturnType<typeof useProject.getState>): CaptionStyle {
  return {
    color: s.captionColor,
    y: s.captionY,
    scale: s.captionScale,
    // Pelo NOME: a URL e desta sessao e nao vale amanha. Quem reencontra o
    // arquivo na pasta e o refreshFontes, na abertura.
    fontNome: s.captionFont?.nome ?? '',
    fontEstilo: s.captionFontEstilo,
    animation: s.captionAnimation,
    animationFrames: s.captionAnimationFrames,
    mark: s.captionMark,
    pontuacao: s.captionPontuacao,
    shadow: s.captionShadow,
    stroke: s.captionStroke,
    // As regras do LegendAI tambem sao gosto dele, nao do video.
    regras: s.captionRules,
    animationCurve: s.captionAnimationCurve,
  }
}

/** Mudou alguma coisa que o estilo descreve? */
function mudou(a: ReturnType<typeof useProject.getState>, b: typeof a): boolean {
  return (
    a.captionColor !== b.captionColor ||
    a.captionY !== b.captionY ||
    a.captionScale !== b.captionScale ||
    a.captionFont?.nome !== b.captionFont?.nome ||
    a.captionFontEstilo !== b.captionFontEstilo ||
    a.captionAnimation !== b.captionAnimation ||
    a.captionAnimationFrames !== b.captionAnimationFrames ||
    a.captionMark !== b.captionMark ||
    a.captionPontuacao !== b.captionPontuacao ||
    a.captionShadow !== b.captionShadow ||
    a.captionStroke !== b.captionStroke ||
    a.captionRules !== b.captionRules ||
    a.captionAnimationCurve !== b.captionAnimationCurve
  )
}

/** Ligado enquanto um modulo aplica um estilo que NAO deve virar o padrao. */
let semVirarPadrao = 0

/**
 * Poe um estilo na legenda SEM ele virar o padrao dos proximos videos -- a
 * troca de estilo que um modulo faz sozinho (a Edicao rapida), e que nao foi
 * escolha dele.
 */
export function aplicarEstiloSemVirarPadrao(e: CaptionStyle, comFonte: boolean): void {
  semVirarPadrao++
  try {
    aplicarEstilo(e, comFonte)
  } finally {
    semVirarPadrao--
  }
}

/**
 * O estilo que ESTA gravado como padrao agora (o ultimo que este observador
 * mandou gravar). Serve para o Ctrl+Z: desfazer so mexe no padrao quando o que
 * se desfaz ERA o padrao -- a mudanca dele mesmo. Desfazer um estilo que um
 * modulo pos (e que nunca virou padrao) gravava o estilo antigo do projeto
 * como padrao do usuario.
 */
let padraoGravado: string | null = null

/**
 * O PADRAO de agora, para o proximo video comecar nele.
 *
 * Gravar o padrao nao bastava: ele so era aplicado ao abrir o app. Abrir um
 * video antigo poe na tela o estilo DAQUELE video (com razao: o projeto manda no
 * que e dele) -- e o video novo, comecado depois disso, herdava esse estilo em
 * vez do padrao. O ajk escolhia a pontuacao, abria um projeto antigo, comecava
 * outro, e a pontuacao tinha "desconfigurado" (dez/2026).
 */
let estiloPadrao: CaptionStyle | null = null

export function startEstiloLegenda(): () => void {
  const unsubscribe = useProject.subscribe((state, anterior) => {
    // O projeto foi limpo (o "Novo" da barra, a paleta, o resumo de manga): o
    // video que comeca agora nasce no padrao, e nao no estilo do que fechou.
    if (anterior.audio && !state.audio && !state.projectPath && estiloPadrao) {
      aplicarEstiloSemVirarPadrao(estiloPadrao, true)
      return
    }
    if (semVirarPadrao > 0) return
    if (estaDesfazendo() && JSON.stringify(estiloDe(anterior)) !== padraoGravado) return
    // Abrir projeto e recuperar autosave escrevem nestes campos pela mesma
    // porta que ele usa. Sem esta guarda, abrir um video antigo trocaria o
    // padrao pelo estilo daquele video.
    if (estaCarregando()) return
    if (!mudou(state, anterior)) return

    // O estilo DESTA mudanca, e nao o da hora de gravar: abrir um projeto nos
    // 600 ms de espera (o estilo salvo aplicado na abertura do app, e logo em
    // seguida o autosave) gravava o estilo DAQUELE video como padrao.
    const estilo = estiloDe(state)
    padraoGravado = JSON.stringify(estilo)
    estiloPadrao = estilo
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void window.dangai.saveSettings({ captionStyle: estilo })
    }, ESPERA_MS)
  })

  return () => {
    if (timer) clearTimeout(timer)
    timer = null
    unsubscribe()
  }
}

/**
 * Aplica o estilo guardado, uma vez, na abertura do app.
 *
 * So mexe no que esta gravado: campo ausente fica no padrao de fabrica, e um
 * valor que deixou de existir numa versao nova cai no `.catch()` do schema sem
 * levar os outros junto.
 *
 * A FONTE fica de fora daqui de proposito. Ela precisa da URL que o
 * refreshFontes resolve lendo a pasta, e chutar uma URL agora daria legenda em
 * fallback ate a proxima abertura.
 */
export async function aplicarEstiloGuardado(): Promise<void> {
  const r = await window.dangai.getSettings()
  if (!r.ok) return

  // Os estilos com nome chegam na mesma leitura -- e ANTES do retorno abaixo:
  // quem nunca mexeu no estilo pode ter presets do mesmo jeito.
  useProject.setState({
    captionPresets: (r.value.captionPresets ?? []).flatMap((p) => {
      const ok = captionPresetSchema.safeParse(p)
      return ok.success ? [ok.data] : []
    }),
    curvasDeEntrada: (r.value.curvasDeEntrada ?? []).flatMap((c) => {
      const ok = curvaGuardadaSchema.safeParse(c)
      return ok.success ? [ok.data] : []
    }),
  })

  if (!r.value.captionStyle) return
  const parsed = captionStyleSchema.safeParse(r.value.captionStyle)
  if (!parsed.success) return
  // ??= : se ele ja mexeu no estilo enquanto as configuracoes eram lidas, vale o dele.
  estiloPadrao ??= parsed.data
  aplicarEstilo(parsed.data, false)

  /*
   * A FONTE vem depois, quando as listas (pasta e PC) estiverem lidas -- antes
   * ela nunca voltava: escolher uma fonte valia so ate fechar o app (26/11).
   * Se um projeto abriu nesse meio tempo, a fonte e a DELE: nao mexe.
   */
  const fonte = parsed.data.fontNome
  if (!fonte) return
  await useProject.getState().refreshFontes()
  const s = useProject.getState()
  if (s.projectPath || s.audio || s.captionFont) return
  aplicarEstilo({ fontNome: fonte }, true)
}

/**
 * Poe um estilo inteiro na legenda.
 *
 * `comFonte` false na abertura do app: la a fonte precisa da URL que o
 * refreshFontes resolve lendo a pasta. Aplicando um preset com a pasta ja lida,
 * a fonte vai junto, pelo nome.
 */
export function aplicarEstilo(e: CaptionStyle, comFonte: boolean): void {
  const store = useProject.getState()
  if (e.color !== undefined) store.setCaptionColor(e.color)
  if (e.y !== undefined) store.setCaptionY(e.y)
  if (e.scale !== undefined) store.setCaptionScale(e.scale)
  if (e.animation !== undefined) store.setCaptionAnimation(e.animation)
  if (e.animationFrames !== undefined) store.setCaptionAnimationFrames(e.animationFrames)
  if (e.animationCurve !== undefined) store.setCaptionAnimationCurve(e.animationCurve)
  if (e.mark !== undefined) store.setCaptionMark(e.mark)
  if (e.pontuacao !== undefined) store.setCaptionPontuacao(e.pontuacao)
  if (e.shadow !== undefined) store.setCaptionShadow(e.shadow)
  if (e.stroke !== undefined) store.setCaptionStroke(e.stroke)
  if (e.regras !== undefined) store.setCaptionRules(e.regras)
  if (e.fontEstilo !== undefined) store.setCaptionFontEstilo(e.fontEstilo)
  if (comFonte && e.fontNome !== undefined) {
    store.setCaptionFont(e.fontNome && fonteExiste(e.fontNome) ? e.fontNome : null)
  }
}

/** A fonte (da pasta ou instalada) existe neste PC? */
function fonteExiste(nome: string): boolean {
  const s = useProject.getState()
  return resolverFonte(nome, s.fontes, s.fontesDoPc) !== null
}

function gravarPresets(lista: CaptionPreset[]): void {
  useProject.setState({ captionPresets: lista })
  void window.dangai.saveSettings({ captionPresets: lista })
}

/** Guarda o estilo de agora com um nome. O mesmo nome substitui o antigo. */
export function salvarPreset(nome: string): void {
  const limpo = nome.trim().slice(0, 40)
  if (!limpo) return
  const outros = useProject.getState().captionPresets.filter((p) => p.nome !== limpo)
  gravarPresets([...outros, { nome: limpo, estilo: estiloAtual() }])
}

export function aplicarPreset(nome: string): void {
  const p = useProject.getState().captionPresets.find((x) => x.nome === nome)
  if (p) aplicarEstilo(p.estilo, true)
}

export function removerPreset(nome: string): void {
  gravarPresets(useProject.getState().captionPresets.filter((p) => p.nome !== nome))
}

/*
 * A LEGENDA INTEIRA NUM ARQUIVO: "inclusive uma configuracao inteira de
 * legenda". Cor, altura, tamanho, fonte (pelo nome), entrada e a curva dela,
 * marcacao, sombra, contorno e as regras -- tudo o que o estilo descreve.
 * Quem importa ganha um preset com esse nome, ja aplicado. A fonte so vem se
 * existir na pasta de fontes de quem importa; senao fica a embutida.
 */
export function exportarPresetDeLegenda(nome: string): Promise<string | null> {
  const p = useProject.getState().captionPresets.find((x) => x.nome === nome)
  return p ? exportarPreset('legenda', p.nome, p.estilo) : Promise.resolve(null)
}

export function exportarEstiloAtual(): Promise<string | null> {
  return exportarPreset('legenda', 'Minha legenda', estiloAtual())
}

export async function importarEstilo(): Promise<string | null> {
  const r = await importarPreset('legenda', captionStyleSchema)
  if (r === null) return null
  if ('erro' in r) return r.erro
  const nome = nomeLivre(r.nome, useProject.getState().captionPresets.map((p) => p.nome))
  gravarPresets([...useProject.getState().captionPresets, { nome, estilo: r.dados }])
  aplicarEstilo(r.dados, true)
  const fonte = r.dados.fontNome
  const semFonte = fonte && !fonteExiste(fonte)
  return semFonte
    ? `"${nome}" importado e aplicado. A fonte "${nomeDaFonteNaTela(fonte)}" não está instalada neste PC -- ficou a embutida.`
    : `"${nome}" importado e aplicado.`
}

function gravarCurvas(lista: CurvaGuardada[]): void {
  useProject.setState({ curvasDeEntrada: lista })
  void window.dangai.saveSettings({ curvasDeEntrada: lista })
}

/** Guarda a curva da entrada com um nome. O mesmo nome substitui. */
export function salvarCurvaDeEntrada(nome: string, curva: CurvaDaEntrada): void {
  const limpo = nome.trim().slice(0, 30)
  if (!limpo) return
  const outras = useProject.getState().curvasDeEntrada.filter((c) => c.nome !== limpo)
  gravarCurvas([...outras, { nome: limpo, curva }])
}

export function removerCurvaDeEntrada(nome: string): void {
  gravarCurvas(useProject.getState().curvasDeEntrada.filter((c) => c.nome !== nome))
}

import { APPS, type AreaEscolhida } from '@shared/area-do-app'
import { create } from 'zustand'

/**
 * O LAYOUT da tela, do jeito dele -- "me da a possibilidade de personalizar o
 * layout, assim como no Premiere".
 *
 * As divisorias se arrastam (altura da linha do tempo, largura da coluna do
 * bloco), e o preview pode morar ao lado do bloco ou na direita. E gosto desta
 * maquina, e nao do projeto: fica no localStorage, e qualquer valor estranho la
 * cai no padrao.
 */

export interface Layout {
  /** Altura da parte de baixo (a linha do tempo com a barra dela), em px. */
  alturaDeBaixo: number
  /** Largura da coluna do bloco, em px. */
  larguraDoBloco: number
  /**
   * O preview ao lado do bloco, ou na direita (padrao desde a 2.5.0): de cima a
   * baixo, com a linha do tempo ao lado dele, como no DaVinci.
   */
  previewAoLado: boolean
  /**
   * (2.21) No video DEITADO (16:9), a largura dos paineis do meio, em px. O
   * preview fica com o resto -- antes ele era preso em 560 px de largura e o
   * meio da tela sobrava vazio ("o preview fica horrivel no long form").
   */
  larguraDosPaineis: number
}

export const LAYOUT_PADRAO: Layout = { alturaDeBaixo: 350, larguraDoBloco: 236, previewAoLado: false, larguraDosPaineis: 680 }
/** O padrao de antes da 2.22: quem ainda esta nele nunca arrastou a divisoria, e ganha a altura nova. */
const ALTURA_DE_BAIXO_ANTIGA = 290

const CHAVE = 'dangai.layout'

/*
 * A BARRA DE RENDER SUBIU para o alto da janela (2.5.0). Ela morava dentro da
 * parte de baixo, com 44 px (botao e folga); quem tinha arrastado a divisoria
 * guardou uma altura que contava com ela. Sem descontar, a linha do tempo
 * cresceria 44 px e o preview encolheria o mesmo tanto -- na primeira abertura
 * a altura guardada perde a barra, uma vez so (`versao`).
 */
const VERSAO = 4
const ALTURA_DA_BARRA_ANTIGA = 44

function ler(): Layout {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as (Partial<Layout> & { versao?: number }) | null
    if (!bruto) return LAYOUT_PADRAO
    const versao = typeof bruto.versao === 'number' ? bruto.versao : 1
    const antigo = versao !== VERSAO
    const layout: Layout = {
      // A barra saiu da parte de baixo na versao 2 do layout (2.5.0).
      /*
       * VERSAO 4 (2.22): a linha do tempo nasce mais alta (290 -> 350 px) --
       * as faixas de audio ficavam escondidas embaixo. So para quem continua
       * no padrao antigo; altura arrastada a mao fica como esta.
       */
      alturaDeBaixo:
        typeof bruto.alturaDeBaixo === 'number'
          ? versao < 4 && bruto.alturaDeBaixo === ALTURA_DE_BAIXO_ANTIGA
            ? LAYOUT_PADRAO.alturaDeBaixo
            : Math.max(150, bruto.alturaDeBaixo - (versao < 2 ? ALTURA_DA_BARRA_ANTIGA : 0))
          : LAYOUT_PADRAO.alturaDeBaixo,
      larguraDoBloco: typeof bruto.larguraDoBloco === 'number' ? bruto.larguraDoBloco : LAYOUT_PADRAO.larguraDoBloco,
      larguraDosPaineis:
        typeof bruto.larguraDosPaineis === 'number' && bruto.larguraDosPaineis >= 320
          ? bruto.larguraDosPaineis
          : LAYOUT_PADRAO.larguraDosPaineis,
      /*
       * VERSAO 3 (2.6.2): o preview de cima a baixo vale para todo mundo uma
       * vez. Arrastar uma divisoria guardava o "ao lado" do padrao antigo junto
       * com a altura, e essa pessoa nunca via o jeito novo -- que as novidades
       * da 2.5.0 prometem. Quem quiser o antigo volta pelo botao de layout, e
       * dai em diante a escolha fica.
       */
      previewAoLado:
        versao < 3 ? false : typeof bruto.previewAoLado === 'boolean' ? bruto.previewAoLado : LAYOUT_PADRAO.previewAoLado,
    }
    if (antigo) gravar(layout)
    return layout
  } catch {
    return LAYOUT_PADRAO
  }
}

function gravar({ alturaDeBaixo, larguraDoBloco, previewAoLado, larguraDosPaineis }: Layout): void {
  try {
    localStorage.setItem(
      CHAVE,
      JSON.stringify({ versao: VERSAO, alturaDeBaixo, larguraDoBloco, previewAoLado, larguraDosPaineis }),
    )
  } catch {
    /* sem armazenamento: vale so nesta sessao */
  }
}

export const useLayout = create<Layout & { mudar: (patch: Partial<Layout>) => void; restaurar: () => void }>(
  (set, get) => ({
    ...ler(),
    mudar: (patch) => {
      set(patch)
      gravar(get())
    },
    restaurar: () => get().mudar(LAYOUT_PADRAO),
  }),
)

/**
 * (2.30) OS BOTOES COM O NOME, OU SO O ICONE: "faca uma variacao deles so com o
 * icone e outra com o nome junto, o usuario escolhe". Vale para o app inteiro; o
 * nome continua na dica do mouse. Quem esconde e o CSS (`.nome-do-botao`), pelo
 * atributo no <html>: nenhum botao precisa saber.
 */
const CHAVE_DOS_BOTOES = 'dangai.botoes'
export type JeitoDosBotoes = 'nome' | 'icone'
function lerBotoes(): JeitoDosBotoes {
  try {
    return localStorage.getItem(CHAVE_DOS_BOTOES) === 'icone' ? 'icone' : 'nome'
  } catch {
    return 'nome'
  }
}
function marcarBotoes(jeito: JeitoDosBotoes): void {
  document.documentElement.dataset['botoes'] = jeito
}
export const useBotoes = create<{ jeito: JeitoDosBotoes; mudar: (j: JeitoDosBotoes) => void }>((set) => {
  const jeito = lerBotoes()
  if (typeof document !== 'undefined') marcarBotoes(jeito)
  return {
    jeito,
    mudar: (j) => {
      marcarBotoes(j)
      try {
        localStorage.setItem(CHAVE_DOS_BOTOES, j)
      } catch {
        /* vale so nesta sessao */
      }
      set({ jeito: j })
    },
  }
})

/*
 * O IMA da linha do tempo, ligado ou nao. Mora fora da Timeline porque agora
 * um atalho (N, como no DaVinci) liga e desliga, e o atalho vive no App.
 */
/**
 * O ZOOM DO VISOR (o preview), como no DaVinci: "porque o preview voce nao deixa
 * algo parecido com o DaVinci?". Em 100% o video ocupa o visor inteiro; abaixo
 * disso sobra uma margem escura em volta, onde aparecem as alcas da caixa de
 * um insert maior que a tela -- antes elas passavam por cima do resto do app.
 * Fica guardado entre as sessoes. Ctrl+roda no preview muda.
 */
export const ZOOM_DO_VISOR_MIN = 0.3

function lerZoomDoVisor(): number {
  try {
    const v = Number(localStorage.getItem('dangai.visor.zoom'))
    return Number.isFinite(v) && v >= ZOOM_DO_VISOR_MIN && v <= 1 ? v : 1
  } catch {
    return 1
  }
}

export const useVisor = create<{ zoom: number; definir: (zoom: number) => void }>((set) => ({
  zoom: lerZoomDoVisor(),
  definir: (zoom) => {
    const z = Math.round(Math.min(1, Math.max(ZOOM_DO_VISOR_MIN, zoom)) * 100) / 100
    try {
      localStorage.setItem('dangai.visor.zoom', String(z))
    } catch {
      /* sem armazenamento: vale so nesta sessao */
    }
    set({ zoom: z })
  },
}))

/**
 * ASSISTIR EM TELA CHEIA: o preview do tamanho da janela, por cima de tudo. O
 * video e em pe, e a altura e o que limita o visor -- ao lado da linha do tempo
 * ele mede uns 600 px; aqui, a janela inteira. Tecla F (ou o botao no canto do
 * preview) abre e fecha; Esc fecha. Nao fica guardado: e um jeito de olhar.
 */
/**
 * (2.21) AS GUIAS DO VISOR, como no CapCut e no DaVinci: desenhadas so no
 * preview, nunca no video.
 * - `segura`: no deitado, as margens de seguranca de titulo (90%) e de acao
 *   (95%). No em pe, quem faz isso e a area do app (useAreaDoApp).
 * - `grade`: os tercos, para compor.
 * - `centro`: a cruz do meio, para alinhar texto e insert.
 */
export interface Guias {
  segura: boolean
  grade: boolean
  centro: boolean
}

function lerGuias(): Guias {
  try {
    const bruto = JSON.parse(localStorage.getItem('dangai.guias') ?? 'null') as Partial<Guias> | null
    return { segura: bruto?.segura === true, grade: bruto?.grade === true, centro: bruto?.centro === true }
  } catch {
    return { segura: false, grade: false, centro: false }
  }
}

export const useGuias = create<Guias & { alternar: (qual: keyof Guias) => void }>((set, get) => ({
  ...lerGuias(),
  alternar: (qual) => {
    set({ [qual]: !get()[qual] } as Partial<Guias>)
    const { segura, grade, centro } = get()
    try {
      localStorage.setItem('dangai.guias', JSON.stringify({ segura, grade, centro }))
    } catch {
      /* vale so nesta sessao */
    }
  },
}))

/**
 * (2.26) DE QUAL APP E A AREA na previa: TikTok, Reels, Shorts, os tres juntos
 * ou nenhuma. Quem tinha a "area do app" antiga ligada (uma so, generica)
 * continua com ela: virou "os tres juntos".
 */
function lerArea(): AreaEscolhida {
  try {
    const v = localStorage.getItem('dangai.area-do-app')
    if (v === null) return lerGuias().segura ? 'todos' : null
    return v === 'todos' || (APPS as readonly string[]).includes(v) ? (v as AreaEscolhida) : null
  } catch {
    return null
  }
}
export const useAreaDoApp = create<{ area: AreaEscolhida; escolher: (a: AreaEscolhida) => void; proxima: () => void }>((set, get) => ({
  area: lerArea(),
  escolher: (area) => {
    set({ area })
    try {
      localStorage.setItem('dangai.area-do-app', area ?? 'nenhuma')
    } catch {
      /* vale so nesta sessao */
    }
  },
  proxima: () => {
    const roda: readonly AreaEscolhida[] = [null, ...APPS, 'todos']
    get().escolher(roda[(roda.indexOf(get().area) + 1) % roda.length]!)
  },
}))

export const useVisorCheio = create<{ aberto: boolean; alternar: () => void; fechar: () => void }>((set, get) => ({
  aberto: false,
  alternar: () => set({ aberto: !get().aberto }),
  fechar: () => set({ aberto: false }),
}))

function lerIma(): boolean {
  try {
    return localStorage.getItem('dangai.ima') !== 'nao'
  } catch {
    return true
  }
}

export const useIma = create<{ ligado: boolean; alternar: () => void }>((set, get) => ({
  ligado: lerIma(),
  alternar: () => {
    const novo = !get().ligado
    set({ ligado: novo })
    try {
      localStorage.setItem('dangai.ima', novo ? 'sim' : 'nao')
    } catch {
      /* vale so nesta sessao */
    }
  },
}))

/*
 * A FERRAMENTA da linha do tempo, como no DaVinci: com a de AGULHA, clicar e
 * arrastar no vazio de uma faixa leva a agulha; com a de SELECAO (tecla V),
 * abre um laco que escolhe os clipes que tocar. Nas cenas a agulha vale sempre.
 */
export type Ferramenta = 'agulha' | 'selecao'
export const useFerramenta = create<{
  ferramenta: Ferramenta
  definir: (f: Ferramenta) => void
  alternar: () => void
}>((set, get) => ({
  ferramenta: 'agulha',
  definir: (ferramenta) => set({ ferramenta }),
  alternar: () => set({ ferramenta: get().ferramenta === 'selecao' ? 'agulha' : 'selecao' }),
}))

/*
 * A ALTURA DAS FAIXAS, como no DaVinci/Premiere: Shift+roda encolhe ou estica
 * todas de uma vez (o `fator`), e a borda de baixo do cabecalho estica uma so
 * (a altura propria dela). Gosto desta maquina: fica no localStorage.
 *
 * Chaves: 'cenas', 'video-0', 'audio-2'...
 */
export const ALTURA_PADRAO = { cenas: 104, video: 40, audio: 52, legendas: 28 } as const
const LIMITES = { cenas: [44, 260], video: [20, 220], audio: [20, 220], legendas: [16, 72] } as const

function lerAlturas(): { fator: number; proprias: Record<string, number> } {
  try {
    const bruto = JSON.parse(localStorage.getItem('dangai.alturas') ?? 'null') as {
      fator?: unknown
      proprias?: unknown
    } | null
    const fator = typeof bruto?.fator === 'number' && bruto.fator >= 0.4 && bruto.fator <= 3 ? bruto.fator : 1
    const proprias: Record<string, number> = {}
    if (bruto?.proprias && typeof bruto.proprias === 'object') {
      for (const [k, v] of Object.entries(bruto.proprias as Record<string, unknown>)) {
        if (typeof v === 'number' && v > 0 && v < 400) proprias[k] = v
      }
    }
    return { fator, proprias }
  } catch {
    return { fator: 1, proprias: {} }
  }
}

export const useAlturas = create<{
  fator: number
  /** Alturas proprias, ja sem o fator (o fator multiplica por cima). */
  proprias: Record<string, number>
  escalar: (multiplicador: number) => void
  definir: (chave: string, altura: number) => void
  voltar: (chave: string) => void
}>((set, get) => {
  const gravar = (): void => {
    try {
      const { fator, proprias } = get()
      localStorage.setItem('dangai.alturas', JSON.stringify({ fator, proprias }))
    } catch {
      /* vale so nesta sessao */
    }
  }
  return {
    ...lerAlturas(),
    escalar: (m) => {
      set({ fator: Math.min(Math.max(get().fator * m, 0.4), 3) })
      gravar()
    },
    definir: (chave, altura) => {
      set({ proprias: { ...get().proprias, [chave]: altura / get().fator } })
      gravar()
    },
    voltar: (chave) => {
      const { [chave]: _fora, ...resto } = get().proprias
      set({ proprias: resto })
      gravar()
    },
  }
})

/** A altura de uma faixa agora, em px, ja dentro dos limites do tipo dela. */
export function alturaDaFaixa(
  estado: { fator: number; proprias: Record<string, number> },
  chave: string,
): number {
  const tipo =
    chave === 'cenas' ? 'cenas' : chave === 'legendas' ? 'legendas' : chave.startsWith('video') ? 'video' : 'audio'
  const [min, max] = LIMITES[tipo]
  const base = estado.proprias[chave] ?? ALTURA_PADRAO[tipo]
  return Math.round(Math.min(Math.max(base * estado.fator, min), max))
}

/** O FX Console (Ctrl+Espaco): busca nas bins sem sair da linha do tempo. */
export const useConsoleFx = create<{ aberto: boolean; alternar: () => void; fechar: () => void }>((set, get) => ({
  aberto: false,
  alternar: () => set({ aberto: !get().aberto }),
  fechar: () => set({ aberto: false }),
}))

/*
 * OS PRESETS DE VOLUME dos audios da timeline: "me de a possibilidade de
 * criar novos presets de dB manualmente". Comeca com os seis de sempre; ele
 * acrescenta (o "+") e tira (botao direito). Gosto desta maquina.
 */
const PRESETS_DE_VOLUME_PADRAO = [-3, -5, -10, -15, -20, -25]
function lerPresetsDeVolume(): number[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem('dangai.presetsDeVolume') ?? 'null')
    if (Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x))) return v as number[]
  } catch {
    /* padrao */
  }
  return PRESETS_DE_VOLUME_PADRAO
}
export const usePresetsDeVolume = create<{
  lista: number[]
  adicionar: (db: number) => void
  remover: (db: number) => void
  restaurar: () => void
}>((set, get) => {
  const gravar = (lista: number[]): void => {
    const limpa = [...new Set(lista.map((x) => Math.round(Math.min(Math.max(x, -40), 12) * 10) / 10))].sort((a, b) => b - a)
    set({ lista: limpa })
    try {
      localStorage.setItem('dangai.presetsDeVolume', JSON.stringify(limpa))
    } catch {
      /* vale so nesta sessao */
    }
  }
  return {
    lista: lerPresetsDeVolume(),
    adicionar: (db) => gravar([...get().lista, db]),
    remover: (db) => gravar(get().lista.filter((x) => x !== db)),
    restaurar: () => gravar(PRESETS_DE_VOLUME_PADRAO),
  }
})

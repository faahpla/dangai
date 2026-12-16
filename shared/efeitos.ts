import { z } from 'zod'

/**
 * EFEITOS NO CLIPE (27/11): "uma secao para aplicar efeitos nos clipes ou nos
 * inserts; tem situacoes que preciso censurar alguma coisa e nao consigo".
 *
 * Desfoque, mosaico e tarja, na tela toda ou so numa AREA (um retangulo, em
 * fracao do quadro). Valem no bloco da faixa de cenas, no clipe da faixa de
 * video (o insert) e na camada de ajuste -- nessa, censuram tudo o que esta
 * embaixo no trecho dela, seja qual for o clipe.
 *
 * Sao desenhados por um filtro SVG (src/remotion/Efeitos.tsx), o mesmo
 * caminho da camada de ajuste: a previa e o render saem iguais e nada e
 * reprocessado em ffmpeg -- mexer na forca ou na area aparece na hora.
 */

/** Os que censuram: filtro por cima da imagem, parados. */
export const EFEITOS_DE_CENSURA = ['desfoque', 'mosaico', 'tarja'] as const
/**
 * (2.24) Os que APONTAM: o marca-texto que corre a frase, o circulo e o risco
 * a mao, e o holofote que escurece o resto. Sao animados: comecam `em`
 * segundos depois do clipe e levam `dur` para se desenhar.
 */
export const EFEITOS_DE_DESTAQUE = ['marca-texto', 'circulo', 'sublinhado', 'holofote'] as const
export const TIPOS_DE_EFEITO = [...EFEITOS_DE_CENSURA, ...EFEITOS_DE_DESTAQUE] as const
export type TipoDeEfeito = (typeof TIPOS_DE_EFEITO)[number]

export const NOME_DO_EFEITO: Record<TipoDeEfeito, string> = {
  desfoque: 'Desfoque',
  mosaico: 'Mosaico',
  tarja: 'Tarja',
  'marca-texto': 'Marca-texto',
  circulo: 'Círculo',
  sublinhado: 'Sublinhado',
  holofote: 'Holofote',
}

/** Um retangulo do quadro, em fracao (0..1): canto de cima a esquerda, largura e altura. */
export const areaDoEfeitoSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0.01).max(1),
  h: z.number().min(0.01).max(1),
})
export type AreaDoEfeito = z.infer<typeof areaDoEfeitoSchema>

export const efeitoDoClipeSchema = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_DE_EFEITO),
  /** 0..1: o quanto desfoca, o tamanho dos quadradinhos. Na tarja, nada. */
  forca: z.number().min(0).max(1).catch(0.5),
  /** null = a tela toda. */
  area: areaDoEfeitoSchema.nullable().catch(null),
  /** Cor da tarja, do marca-texto, do circulo e do risco (#RRGGBB). */
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).catch('#000000').optional(),
  /** Desligado sem apagar: para comparar com e sem. */
  ligado: z.boolean().catch(true).optional(),
  /** Destaques: quantos segundos depois do comeco do clipe ele aparece... */
  em: z.number().min(0).max(36000).catch(0.4).optional(),
  /** ...e quantos leva para se desenhar. */
  dur: z.number().min(0.05).max(30).catch(0.6).optional(),
  /** Marca-texto: em quantas linhas a area se divide (uma corre depois da outra). */
  linhas: z.number().int().min(1).max(12).catch(1).optional(),
  /** Marca-texto num print de tema escuro (a tinta clareia em vez de tingir). */
  escuro: z.boolean().catch(false).optional(),
})
export type EfeitoDoClipe = z.infer<typeof efeitoDoClipeSchema>

/** A lista de um clipe; o que estiver quebrado sai, o resto fica. */
export const efeitosSchema = z
  .array(z.unknown())
  .transform((l) => l.flatMap((e) => {
    const ok = efeitoDoClipeSchema.safeParse(e)
    return ok.success ? [ok.data] : []
  }))

/** A area padrao de quem liga "so uma area": um retangulo no meio. */
export const AREA_PADRAO: AreaDoEfeito = { x: 0.3, y: 0.35, w: 0.4, h: 0.3 }

/** O retangulo de quem acabou de por um destaque: largo e baixo, como uma linha de texto. */
export const AREA_DO_DESTAQUE: AreaDoEfeito = { x: 0.2, y: 0.46, w: 0.6, h: 0.06 }
export const EM_PADRAO = 0.4
export const DUR_PADRAO = 0.6

const COR_DO_DESTAQUE: Partial<Record<TipoDeEfeito, string>> = {
  'marca-texto': '#ffe14d',
  circulo: '#ff3b30',
  sublinhado: '#ff3b30',
}

export function ehDestaque(tipo: TipoDeEfeito): boolean {
  return (EFEITOS_DE_DESTAQUE as readonly string[]).includes(tipo)
}

export function novoEfeito(tipo: TipoDeEfeito, em = EM_PADRAO): EfeitoDoClipe {
  if (ehDestaque(tipo)) {
    const cor = COR_DO_DESTAQUE[tipo]
    return {
      id: `ef-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      tipo,
      forca: tipo === 'holofote' ? 0.65 : 0.5,
      area: tipo === 'marca-texto' || tipo === 'sublinhado' ? { ...AREA_DO_DESTAQUE } : { ...AREA_PADRAO },
      em,
      dur: DUR_PADRAO,
      ...(cor ? { cor } : {}),
    }
  }
  return {
    id: `ef-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    tipo,
    forca: 0.5,
    area: null,
    ...(tipo === 'tarja' ? { cor: '#000000' } : {}),
  }
}

/** Os que valem de fato (ligados, e a tarja/forca que desenha algo). */
export function efeitosAtivos(l: readonly EfeitoDoClipe[] | undefined | null): EfeitoDoClipe[] {
  return (l ?? []).filter((e) => e.ligado !== false && (e.tipo === 'tarja' || e.forca > 0))
}

/** Quanto do destaque ja se desenhou, em `t` segundos do clipe (0 a 1, sem curva). */
export function progressoDoDestaque(e: Pick<EfeitoDoClipe, 'em' | 'dur'>, t: number): number {
  return Math.min(1, Math.max(0, (t - (e.em ?? EM_PADRAO)) / (e.dur ?? DUR_PADRAO)))
}

/**
 * O marca-texto de varias linhas: a mao corre uma de cada vez. Devolve quanto
 * da linha `i` (de `n`) ja foi pintado.
 */
export function progressoDaLinha(p: number, i: number, n: number): number {
  return Math.min(1, Math.max(0, p * n - i))
}

/** A area que fica dentro do quadro (nada passa da borda). */
export function areaNoQuadro(a: AreaDoEfeito | null): AreaDoEfeito {
  if (!a) return { x: 0, y: 0, w: 1, h: 1 }
  const w = Math.min(Math.max(a.w, 0.01), 1)
  const h = Math.min(Math.max(a.h, 0.01), 1)
  return { x: Math.min(Math.max(a.x, 0), 1 - w), y: Math.min(Math.max(a.y, 0), 1 - h), w, h }
}

/**
 * Do 0..1 da tela para o filtro, em px do quadro de 1080 de largura:
 * desfoque de 4 a 60 px (desvio), mosaico de quadradinhos de 12 a 120 px.
 * Proporcional a largura do quadro, para o 16:9 ficar igual ao 9:16.
 */
export function desvioDoDesfoque(forca: number, largura: number): number {
  return ((4 + 56 * Math.min(Math.max(forca, 0), 1)) * largura) / 1080
}

export function ladoDoMosaico(forca: number, largura: number): number {
  return Math.max(2, Math.round(((12 + 108 * Math.min(Math.max(forca, 0), 1)) * largura) / 1080))
}

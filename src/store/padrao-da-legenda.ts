import type { CaptionStyle } from '@shared/contract'

export const igual = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * SO O QUE ELE MUDOU VIRA PADRAO (2.30). Antes, mexer na cor de um projeto antigo
 * gravava como padrao o estilo INTEIRO daquele projeto -- e a pontuacao, a fonte e
 * a curva que ele tinha escolhido se perdiam: "sempre lembrar da ultima
 * configuracao da pontuacao".
 *
 * No Ctrl+Z, so volta o campo que ERA o padrao: desfazer um estilo que um modulo
 * pos nao mexe no gosto dele.
 */
export function padraoComAMudanca(padrao: CaptionStyle, antes: CaptionStyle, depois: CaptionStyle, desfazendo: boolean): CaptionStyle {
  const novo: Record<string, unknown> = { ...padrao }
  for (const k of Object.keys(depois) as (keyof CaptionStyle)[]) {
    if (igual(antes[k], depois[k])) continue
    if (desfazendo && !igual(antes[k], padrao[k])) continue
    novo[k] = depois[k]
  }
  return novo as CaptionStyle
}

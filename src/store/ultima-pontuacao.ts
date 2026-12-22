import { CAPTION_PONTUACAO_DEFAULT, type CaptionPontuacao } from '@shared/contract'

/**
 * A ULTIMA PONTUACAO que ele escolheu na legenda (2.30). Mora sozinha porque o
 * abrir projeto precisa dela, e o estilo-legenda.ts depende do store do editor.
 */
let ultima: CaptionPontuacao = CAPTION_PONTUACAO_DEFAULT
export const ultimaPontuacao = (): CaptionPontuacao => ultima
export const lembrarPontuacao = (p: CaptionPontuacao | undefined): void => {
  if (p) ultima = p
}

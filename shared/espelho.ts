/**
 * O ESPELHO DAS TRANSICOES (src/remotion/Transition.tsx). Quando a cena encolhe
 * ou desliza, a borda que ficaria descoberta mostra a propria cena virada. No MP4
 * cada lado e uma copia dela, entao so se desenha o lado que o quadro alcanca.
 */

/** Quais copias aparecem: -1 = esquerda/cima, 0 = a cena, 1 = direita/baixo. */
export interface Vizinhas {
  x: readonly number[]
  y: readonly number[]
}
export const SEM_VIZINHAS: Vizinhas = { x: [0], y: [0] }

/**
 * `s` e a escala da cena, `x`/`y` o deslocamento em % do quadro. `r` e o borrao do
 * zoom (a razao entre as escalas: ele busca de r^-0,5 a r^+0,5), e `folga` ate onde
 * o resto (borrao de lado, glitch) busca imagem, em fracao da medida.
 */
export function vizinhasDaPose(pose: { s: number; x: number; y: number }, r: number, folgaX: number, folgaY: number): Vizinhas {
  const abre = Math.max(r, 1 / r) ** 0.5
  const lados = (desvio: number, folga: number): number[] => {
    const meio = ((0.5 + folga) * abre) / pose.s
    const centro = -desvio / 100 / pose.s
    return [...(centro - meio < -0.5 ? [-1] : []), 0, ...(centro + meio > 0.5 ? [1] : [])]
  }
  return { x: lados(pose.x, folgaX), y: lados(pose.y, folgaY) }
}

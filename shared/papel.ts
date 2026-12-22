/**
 * PARA ONDE VAI A FOLHA na transicao de papel rasgado (src/remotion/Transition.tsx).
 * A metade da esquerda sai para a esquerda e desce um pouco; a da direita, o
 * contrario. A folha tinha o tamanho exato do quadro, entao esse sobe e desce
 * deixava uma faixa reta descoberta em cima e outra embaixo. Agora ela chega
 * mais perto enquanto abre (`escala`), e a borda dela nunca entra na tela.
 */
const DESCE = 0.05

/** `abertura` 0..1. Tudo em fracao da medida do quadro. */
export function folhaDoPapel(abertura: number): { x: number; y: number; escala: number } {
  return {
    // Abre ate a metade sair inteira da tela (a linha e torta: 0,4 a 0,6).
    x: 0.012 + 0.72 * abertura,
    y: DESCE * abertura,
    // Cresce para os dois lados o que cada metade anda, e mais um pouco de sobra.
    escala: 1 + 2 * 1.2 * DESCE * abertura,
  }
}

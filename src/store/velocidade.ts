import { create } from 'zustand'

/**
 * (01/12) A VELOCIDADE DO PREVIEW: "ver a preview do video em 2x, apertando L,
 * e apertando de novo volta pra 1x". So o preview do editor (o player e os sons
 * que seguem a agulha); o render nunca muda. Nao e gravada: abre sempre em 1x.
 */
export const VELOCIDADE_RAPIDA = 2

export const useVelocidadeDaPrevia = create<{ vel: number; alternar: () => void }>((set, get) => ({
  vel: 1,
  alternar: () => set({ vel: get().vel === 1 ? VELOCIDADE_RAPIDA : 1 }),
}))

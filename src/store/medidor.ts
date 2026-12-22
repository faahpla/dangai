import { useMemo } from 'react'
import { medir, type Medidor } from '@shared/medidor'
import { useProject, type ProjectState } from './project'

/** O mesmo, fora do React. */
export const equilibrioDoVideo = (s: ProjectState): Medidor | null =>
  s.plan && s.audio
    ? medir({ duracao: s.audio.durationSec, formato: s.formato, cenas: s.plan.scenes, imagens: s.images, sobreposicoes: s.sobreposicoes, trilhas: s.trilhas, palavras: s.transcript?.words ?? [], rosto: s.rosto, mudas: s.faixasMudas })
    : null

/** (2.31) O equilibrio do video aberto (a conta em shared/medidor.ts). null = ainda sem video montado. */
export function useMedidor(): Medidor | null {
  const plan = useProject((s) => s.plan)
  const imagens = useProject((s) => s.images)
  const sobreposicoes = useProject((s) => s.sobreposicoes)
  const trilhas = useProject((s) => s.trilhas)
  const palavras = useProject((s) => s.transcript?.words)
  const rosto = useProject((s) => s.rosto)
  const formato = useProject((s) => s.formato)
  const mudas = useProject((s) => s.faixasMudas)
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  return useMemo(
    () => (plan && duracao > 0 ? medir({ duracao, formato, cenas: plan.scenes, imagens, sobreposicoes, trilhas, palavras: palavras ?? [], rosto, mudas }) : null),
    [plan, imagens, sobreposicoes, trilhas, palavras, rosto, formato, mudas, duracao],
  )
}

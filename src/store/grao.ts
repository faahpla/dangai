import { graoSchema, type Grao } from '@shared/grao'
import { useProject } from './project'

/**
 * (2.22) O GRAO DO VIDEO ABERTO, e o "jeito dele": o ultimo grao escolhido
 * vira o do proximo projeto novo (como a marca d'agua). Projeto que ja existe
 * abre com o grao que tinha -- o antigo, sem grao.
 */
const CHAVE = 'dangai.grao.padrao'

export function graoPadrao(): Grao | null {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (!bruto) return null
    const r = graoSchema.safeParse(JSON.parse(bruto))
    return r.success && r.data.intensidade > 0 ? r.data : null
  } catch {
    return null
  }
}

/** Muda o grao DESTE video (um passo de Ctrl+Z) e guarda como o do proximo. */
export function escolherGrao(grao: Grao | null): void {
  useProject.setState({ grao, projectDirty: true })
  try {
    if (grao) localStorage.setItem(CHAVE, JSON.stringify(grao))
    else localStorage.removeItem(CHAVE)
  } catch {
    // Sem localStorage o padrao so nao e lembrado; o video segue certo.
  }
}

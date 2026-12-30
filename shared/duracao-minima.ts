import type { Formato } from './contract'

/**
 * (2.33) NENHUM SHORT ABAIXO DE 61 SEGUNDOS. Regra fixa dele (29/12): dois videos
 * sairam com menos de um minuto porque a voz foi acelerada sem fazer a conta.
 * So avisa; quem decide a velocidade e ele. Video deitado nao tem minimo.
 */
export const MINIMO_DO_SHORT_SEC = 61

const segundos = (s: number): string => `${(Math.floor(s * 10 + 1e-6) / 10).toFixed(1).replace('.', ',')} s`

/** O aviso da etapa de Audio: a duracao com esta velocidade, e ate onde da para acelerar. null = esta certo. */
export function avisoDaVelocidade(duracaoA100: number, velocidade: number, formato: Formato): { curto: string; inteiro: string } | null {
  if (formato !== 'short' || duracaoA100 <= 0 || velocidade <= 0) return null
  const final = (duracaoA100 * 100) / velocidade
  if (final >= MINIMO_DO_SHORT_SEC - 1e-6) return null
  // Para baixo: arredondar para cima daria 60,9.
  const cabe = Math.floor((duracaoA100 / MINIMO_DO_SHORT_SEC) * 100 + 1e-6)
  const regra = `O short precisa de ${MINIMO_DO_SHORT_SEC} segundos ou mais.`
  return cabe >= 100
    ? { curto: `Vai ficar com ${segundos(final)}. Dá para ir até ${cabe}%`, inteiro: `${regra} A ${cabe}% ele fica com ${segundos((duracaoA100 * 100) / cabe)}.` }
    : { curto: `Vai ficar com ${segundos(final)}. Faltam ${segundos(MINIMO_DO_SHORT_SEC - duracaoA100 + 0.0999)} de fala`, inteiro: `${regra} Nem a 100% ele chega lá: tem ${segundos(duracaoA100)}. Corte menos silêncio ou grave mais um pouco.` }
}

/** O aviso do video montado (a lista antes do render, e o "conferir" do Claude). null = esta certo. */
export function avisoDeVideoCurto(duracao: number, formato: Formato): string | null {
  if (formato !== 'short' || duracao <= 0 || duracao >= MINIMO_DO_SHORT_SEC - 1e-6) return null
  return `O vídeo tem ${segundos(duracao)}, menos de ${MINIMO_DO_SHORT_SEC}. Baixe a velocidade da voz na etapa de Áudio`
}

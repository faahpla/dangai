/**
 * O VIGIA DO RENDER (2.31). Quando o Chrome que desenha um trecho morre (falta
 * de memoria, placa que reiniciou), o renderMedia do Remotion nao avisa: fica
 * esperando para sempre. Em 22/12 um render ficou 24 minutos parado assim, e o
 * "tenta de novo" e os jeitos 2 e 3 do render.ts nunca chegavam a rodar.
 *
 * A regra e so uma: tempo demais sem NENHUM quadro novo e trecho parado. Conta o
 * numero de quadros, e nao o aviso: com o Chrome morto o Remotion abre outro e
 * continua avisando o mesmo progresso, sem desenhar mais nada. Quadro lento de
 * verdade nao cai aqui: o proprio Remotion desiste dele antes
 * (timeoutInMilliseconds), e o silencio permitido e sempre bem maior que isso.
 *
 * Sem Electron e sem Remotion: o teste (v-render-vigiado) roda com relogio curto.
 */
import { execFile } from 'node:child_process'

export class TrechoParado extends Error {
  constructor(segundos: number) {
    super(`O render ficou ${Math.round(segundos)} s sem desenhar nenhum quadro`)
    this.name = 'TrechoParado'
  }
}

export async function comVigia<T>(
  { silencioMs, passoMs = 1000, parar }: { silencioMs: number; passoMs?: number; parar: () => void },
  rodar: (quadrosProntos: (quantos: number) => void) => Promise<T>,
): Promise<T> {
  let calado = 0
  let ultimo = 0
  let antes = Date.now()
  let relogio: ReturnType<typeof setInterval> | undefined
  const parou = new Promise<never>((_, rejeitar) => {
    relogio = setInterval(() => {
      const agora = Date.now()
      // PC que dormiu no meio: o relogio pula horas de uma vez, e isso nao e silencio.
      calado += Math.min(agora - antes, passoMs * 2)
      antes = agora
      if (calado < silencioMs) return
      clearInterval(relogio)
      // Rejeita antes de parar: senao quem espera recebe "cancelado", e nao o motivo.
      rejeitar(new TrechoParado(calado / 1000))
      parar()
    }, passoMs)
  })
  try {
    const contar = (quantos: number): void => {
      if (quantos <= ultimo) return
      ultimo = quantos
      calado = 0
    }
    return await Promise.race([rodar(contar), parou])
  } finally {
    clearInterval(relogio)
  }
}

/**
 * Fecha os Chromes de render que sobraram. O Chrome que o Remotion abre no lugar
 * do que morreu ele nunca fecha: ficava aberto, segurando memoria, ate o Dangai
 * sair. So filhos deste processo, e so os abertos ate agora -- o render que vier
 * em seguida nao perde os dele.
 */
export function fecharChromesPerdidos(): Promise<void> {
  if (process.platform !== 'win32') return Promise.resolve()
  const ate = new Date().toISOString()
  const comando = [
    `$ate = [datetime]::Parse('${ate}', $null, 'RoundtripKind')`,
    `Get-CimInstance Win32_Process -Filter "Name='chrome-headless-shell.exe' AND ParentProcessId=${process.pid}"`,
    `| Where-Object { $_.CreationDate.ToUniversalTime() -le $ate.ToUniversalTime() }`,
    `| ForEach-Object { taskkill /pid $_.ProcessId /T /F }`,
  ]
  return new Promise((resolve) => {
    execFile(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-Command', `${comando[0]}; ${comando.slice(1).join(' ')}`],
      { windowsHide: true, timeout: 15_000 },
      () => resolve(),
    )
  })
}

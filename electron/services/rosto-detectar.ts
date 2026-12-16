import { spawn } from 'node:child_process'

/**
 * ONDE ESTA O ROSTO DE GENTE num quadro. O detector do app (faces.ts) foi
 * treinado em desenho: numa pessoa filmada ele quase nunca dispara. O Windows
 * ja traz um detector de rosto humano (Windows.Media.FaceAnalysis, o mesmo da
 * Camera), sem baixar nada; ele e chamado pelo PowerShell que vem no sistema.
 *
 * Testado em quadros de filme com gente de perto, de longe e de perfil: achou
 * os de frente, e nos de perfil ou sem rosto disse que nao ha -- que e o certo:
 * rosto inventado joga o enquadramento para o lado.
 */
const ROTEIRO = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.FaceAnalysis.FaceDetector,Windows.Media.FaceAnalysis,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.SoftwareBitmap,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$tarefa=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Esperar($op,$tipo){ $t=$tarefa.MakeGenericMethod($tipo).Invoke($null,@($op)); $t.Wait(); $t.Result }
$det=Esperar ([Windows.Media.FaceAnalysis.FaceDetector]::CreateAsync()) ([Windows.Media.FaceAnalysis.FaceDetector])
foreach($a in ($env:DANGAI_QUADROS -split '\\|')){
  try {
    $f=Esperar ([Windows.Storage.StorageFile]::GetFileFromPathAsync($a)) ([Windows.Storage.StorageFile])
    $s=Esperar ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $d=Esperar ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $b=Esperar ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $g=[Windows.Graphics.Imaging.SoftwareBitmap]::Convert($b,[Windows.Graphics.Imaging.BitmapPixelFormat]::Gray8)
    $r=Esperar ($det.DetectFacesAsync($g)) ([System.Collections.Generic.IList[Windows.Media.FaceAnalysis.DetectedFace]])
    $m=$null
    foreach($x in $r){ $q=$x.FaceBox; if($m -eq $null -or $q.Width*$q.Height -gt $m.Width*$m.Height){ $m=$q } }
    if($m -ne $null){ "ROSTO $($m.X) $($m.Y) $($m.Width) $($m.Height) $($g.PixelWidth) $($g.PixelHeight)" }
    $s.Dispose()
  } catch {}
}
`

export interface RostoDeGente {
  /** O centro e a altura do rosto, em fracao do quadro. */
  x: number
  y: number
  alto: number
}

/** O rosto de quem fala, pela MEDIANA dos quadros (um quadro de perfil ou com a mao na frente nao manda). */
export async function acharRostoDeGente(quadros: readonly string[]): Promise<RostoDeGente | null> {
  if (process.platform !== 'win32' || quadros.length === 0) return null
  const saida = await new Promise<string>((resolve) => {
    let texto = ''
    const filho = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(ROTEIRO, 'utf16le').toString('base64')],
      // "|" nao existe em nome de arquivo do Windows: separa sem ambiguidade.
      { windowsHide: true, env: { ...process.env, DANGAI_QUADROS: quadros.map((q) => q.replace(/\//g, '\\')).join('|') } },
    )
    const relogio = setTimeout(() => filho.kill(), 25_000)
    filho.stdout.on('data', (d: Buffer) => (texto += d.toString()))
    filho.on('error', () => resolve(''))
    filho.on('close', () => {
      clearTimeout(relogio)
      resolve(texto)
    })
  })
  const achados = [...saida.matchAll(/^ROSTO (\d+) (\d+) (\d+) (\d+) (\d+) (\d+)/gm)].map((m) => {
    const [x, y, w, h, W, H] = m.slice(1).map(Number) as [number, number, number, number, number, number]
    return { x: (x + w / 2) / W, y: (y + h / 2) / H, alto: h / H }
  })
  // Um quadro so, de varios, e mais provavel ser engano que rosto.
  if (achados.length === 0 || (quadros.length >= 5 && achados.length < 2)) return null
  const meio = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!
  return { x: meio(achados.map((a) => a.x)), y: meio(achados.map((a) => a.y)), alto: meio(achados.map((a) => a.alto)) }
}

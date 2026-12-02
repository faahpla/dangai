import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { ffmpegPath } from './ffmpeg-path'

/**
 * A PAUSA PARA O MEME (02/12): "quero pausar o video, colocar o meme e depois
 * voltar pro video normal... eu escolho onde, o audio e cortado naquele
 * momento, o bloco entra no meio, e as legendas nao podem dessincronizar".
 *
 * Aqui so o som: a narracao ganha `duracao` segundos de silencio em `em`. O
 * arquivo NOVO fica ao lado do de agora ("... (pausa 1).wav") e o de agora
 * nao e tocado -- o Ctrl+Z volta para ele, com os tempos de antes. Quem leva
 * legendas, cenas e faixas para os tempos novos e o store
 * (src/store/projeto/pausa.ts).
 */
export async function narracaoComPausa(caminho: string, em: number, duracao: number): Promise<string> {
  if (!existsSync(caminho)) throw new Error('A narração não está mais no disco.')
  if (!(duracao > 0.05) || !(em >= 0)) throw new Error('Pausa inválida.')
  const saida = caminhoLivre(caminho)
  // Antes do ponto, com o silencio no fim (apad); depois do ponto; e um seguido do outro.
  const filtro =
    `[0:a]asplit=2[x][y];` +
    `[x]atrim=end=${em.toFixed(6)},asetpts=PTS-STARTPTS,apad=pad_dur=${duracao.toFixed(6)}[a];` +
    `[y]atrim=start=${em.toFixed(6)},asetpts=PTS-STARTPTS[b];` +
    `[a][b]concat=n=2:v=0:a=1[out]`
  await rodar(['-hide_banner', '-y', '-i', caminho, '-filter_complex', filtro, '-map', '[out]', '-c:a', 'pcm_s16le', saida])
  if (!existsSync(saida)) throw new Error('A narração com a pausa não foi gravada.')
  return saida
}

/** "<nome> (pausa N).wav" ao lado, o primeiro N livre; uma pausa sobre outra nao empilha o sufixo. */
function caminhoLivre(caminho: string): string {
  const pasta = dirname(caminho)
  const base = basename(caminho, extname(caminho)).replace(/ \(pausa \d+\)$/, '')
  for (let n = 1; ; n++) {
    const alvo = join(pasta, `${base} (pausa ${n}).wav`)
    if (!existsSync(alvo)) return alvo
  }
}

function rodar(args: string[]): Promise<void> {
  return new Promise((ok, falhou) => {
    const filho = spawn(ffmpegPath, args, { windowsHide: true })
    let erro = ''
    filho.stderr.on('data', (d: Buffer) => {
      erro = (erro + d.toString()).slice(-2000)
    })
    filho.on('error', falhou)
    filho.on('close', (codigo) => (codigo === 0 ? ok() : falhou(new Error(`ffmpeg falhou ao abrir a pausa: ${erro.split('\n').slice(-3).join(' ')}`))))
  })
}

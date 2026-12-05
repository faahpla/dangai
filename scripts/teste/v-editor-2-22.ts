/**
 * (2.22) O EDITOR DA 2.22: avisos juntos por tipo (os importantes primeiro),
 * velocidade nos clipes da faixa de video (quanto toca, o corte no meio e o
 * "Pausa p/ meme" continuam o arquivo do lugar certo) e o que o arquivo guarda
 * (faixas trancadas, marcador novo azul, projeto antigo abre igual).
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-editor-2-22.ts`.
 */
import { agruparAvisos, type Aviso } from '../../shared/preflight.ts'
import { tocaDaSobreposicao, tocaMaximaDaSobreposicao } from '../../shared/contract.ts'
import { cortarNoPonto } from '../../shared/pausa.ts'
import { marcadorSchema, projectFileSchema } from '../../shared/project-file.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}
const perto = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6

// --- Avisos por tipo -------------------------------------------------------
const avisos: Aviso[] = [
  { tipo: 'bloco-curto', texto: 'Bloco 1', scene: 0 },
  { tipo: 'legenda-comprida', texto: 'L' },
  { tipo: 'bloco-curto', texto: 'Bloco 5', scene: 4 },
  { tipo: 'imagem-pequena', texto: 'I', scene: 2 },
]
const grupos = agruparAvisos(avisos)
ok('um grupo por tipo', grupos.length === 3, grupos.map((g) => g.tipo).join(','))
ok('importante vem primeiro', grupos[0]?.tipo === 'imagem-pequena' && grupos[0].importante)
const curtos = grupos.find((g) => g.tipo === 'bloco-curto')
ok('o grupo guarda todos, na ordem', curtos?.avisos.map((a) => a.texto).join(',') === 'Bloco 1,Bloco 5')
ok('sem avisos, sem grupos', agruparAvisos([]).length === 0)

// --- Velocidade no clipe da faixa de video ---------------------------------
const clipe = { durationSec: 10, inicioSec: 2, usarSec: null as number | null }
ok('1x: toca o resto do arquivo', perto(tocaDaSobreposicao(clipe), 8))
ok('0,5x: toca o dobro', perto(tocaDaSobreposicao({ ...clipe, velocidade: 0.5 }), 16))
ok('2x: toca a metade', perto(tocaDaSobreposicao({ ...clipe, velocidade: 2 }), 4))
ok('usarSec manda quando existe', perto(tocaDaSobreposicao({ ...clipe, usarSec: 3, velocidade: 0.5 }), 3))
ok('o maximo segue a velocidade', perto(tocaMaximaDaSobreposicao({ ...clipe, velocidade: 0.25 }), 32))

// O "Pausa p/ meme" no meio de um clipe a 0,5x: a segunda parte continua o
// ARQUIVO de onde a primeira parou (4 s de video = 2 s de arquivo).
const lento = { id: 'a', at: 10, durationSec: 20, inicioSec: 1, usarSec: null, velocidade: 0.5 }
const partes = cortarNoPonto([lento], 14)
ok('o corte divide em dois', partes.length === 2)
ok('a primeira acaba no ponto', perto(partes[0]!.usarSec ?? -1, 4))
ok('a segunda continua o arquivo na velocidade', perto(partes[1]!.inicioSec, 3), String(partes[1]?.inicioSec))
ok('a segunda toca o que sobrava', perto(partes[1]!.usarSec ?? -1, (20 - 1) / 0.5 - 4))
ok('as duas mantem a velocidade', partes.every((p) => p.velocidade === 0.5))
const normal = cortarNoPonto([{ ...lento, velocidade: undefined }], 14)
ok('sem velocidade, como antes', perto(normal[1]!.inicioSec, 5))

// --- O arquivo ---------------------------------------------------------------
const antigo = projectFileSchema.safeParse({ version: 1, savedAt: '', audio: { path: 'a.mp3', rel: null, fileName: 'a.mp3' }, images: [], script: null, subtitle: null, plan: null, planOrigin: null, planEdited: false, transcript: null, captions: [], captionsEdited: false, captionsEnabled: true, captionY: 0.5, captionScale: 1, sfxEnabled: false })
ok('projeto antigo abre', antigo.success, antigo.success ? '' : antigo.error.issues[0]?.message)
ok('projeto antigo: nenhuma faixa trancada', antigo.success && antigo.data.faixasTrancadas.video.length === 0 && antigo.data.faixasTrancadas.audio.length === 0)
const trancado = projectFileSchema.safeParse({ ...(antigo.success ? antigo.data : {}), faixasTrancadas: { video: [1], audio: [0, 2] } })
ok('faixas trancadas voltam do arquivo', trancado.success && trancado.data.faixasTrancadas.audio.join() === '0,2')
ok('marcador sem cor nasce azul', marcadorSchema.parse({ id: 'm', at: 1 }).cor === 'azul')
ok('marcador de cor desconhecida vira azul', marcadorSchema.parse({ id: 'm', at: 1, cor: 'laranja' }).cor === 'azul')

console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)

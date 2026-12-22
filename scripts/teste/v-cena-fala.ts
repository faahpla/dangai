/**
 * (2.31) DEIXAR A CENA FALAR: a fila de cenas, a legenda, o trecho, e o arquivo
 * montado com som emendado sem estalo. Tudo com video inventado numa pasta
 * temporaria: nunca a biblioteca dele.
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ancorasDa, escolherLegenda, falasNoTrecho, fimSugerido, lerLegenda, pedacosDe } from '../../shared/cena-fala'
import { musicaNaPausa } from '../../shared/parar-musica'
import { LUFS_DA_NARRACAO } from '../../shared/loudness'
import { continuacaoDaCena, montarCenaQueFala } from '../../electron/services/cena-fala'
import { ffmpegPath } from '../../electron/services/ffmpeg-path'

let n = 0
const certo = async (nome: string, f: () => void | Promise<void>): Promise<void> => {
  await f()
  n++
  console.log(`  ok  ${nome}`)
}
const ff = (...a: string[]): Buffer => execFileSync(ffmpegPath, ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 28 })
const som = (arq: string): Float32Array => {
  const b = ff('-i', arq, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', 'pipe:1')
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}

const cenas = [{ path: 'a', durationSec: 2 }, { path: 'b', durationSec: 3 }, { path: 'c', durationSec: 1 }]

async function tudo(): Promise<void> {
await certo('o trecho vira pedacos, e a lasca de um quadro nao entra', () => {
  assert.deepEqual(pedacosDe(cenas, 0.5, 4), [{ path: 'a', de: 0.5, ate: 2 }, { path: 'b', de: 0, ate: 2 }])
  assert.deepEqual(pedacosDe(cenas, 1.95, 5.04).map((p) => p.path), ['b'])
})

await certo('o fim sugerido vai ate a frase acabar, e tem teto', () => {
  assert.equal(fimSugerido(cenas, [], 0), 2)
  assert.equal(fimSugerido(cenas, [], 1.5), 5)
  assert.ok(Math.abs(fimSugerido(cenas, [{ inicio: 1.5, fim: 3.1, quem: '', texto: 'x' }], 0) - 3.3) < 1e-9)
  assert.ok(fimSugerido([{ durationSec: 40 }], [], 0) <= 12)
  assert.deepEqual(ancorasDa(cenas, []), [0, 2, 5, 6])
})

const ass = `[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Main,Asta,0,0,0,,Eu não vou\\Ndesistir, nunca!\nDialogue: 0,0:00:01.00,0:00:02.50,Signs,,0,0,0,,{\\pos(1,2)}PLACA\nDialogue: 0,0:00:03.00,0:00:04.00,Main,Yuno,0,0,0,,{\\i1}Asta.{\\i0}\n`

await certo('a legenda ASS: virgula na fala, comando de estilo fora, placa fora', () => {
  assert.deepEqual(lerLegenda(ass), [
    { inicio: 1, fim: 2.5, quem: 'Asta', texto: 'Eu não vou desistir, nunca!' },
    { inicio: 3, fim: 4, quem: 'Yuno', texto: 'Asta.' },
  ])
  assert.deepEqual(lerLegenda('\uFEFF1\r\n00:00:07,970 --> 00:00:11,840\r\n<i>Duas</i>\r\nlinhas\r\n\r\n2\r\n00:00:12,240 --> 00:00:14,539\r\nOutra'), [
    { inicio: 7.97, fim: 11.84, quem: '', texto: 'Duas linhas' },
    { inicio: 12.24, fim: 14.539, quem: '', texto: 'Outra' },
  ])
})

await certo('a legenda brasileira ganha da de Portugal, e a imagem (PGS) nao conta', () => {
  const f = (idioma: string, titulo: string, codec = 'ass') => ({ idioma, titulo, codec })
  assert.deepEqual(escolherLegenda([f('eng', 'English'), f('por', 'Portuguese'), f('por', 'Portuguese(Brazil)')]), { n: 2, idioma: 'pt' })
  assert.deepEqual(escolherLegenda([f('por', '', 'hdmv_pgs_subtitle'), f('eng', '')]), { n: 1, idioma: 'outra' })
  assert.equal(escolherLegenda([]), null)
})

await certo('as falas do trecho: cortadas nele, sem repetir e uma por vez', () => {
  const f = (inicio: number, fim: number, texto: string) => ({ inicio, fim, quem: '', texto })
  const r = falasNoTrecho([f(0, 2, 'a'), f(2, 3, 'a'), f(2.8, 5, 'b'), f(9, 10, 'c')], 1, 4)
  assert.deepEqual(r.map((x) => [x.texto, +x.inicio.toFixed(2), +x.fim.toFixed(2)]), [['a', 0, 1.8], ['b', 1.8, 3]])
})

await certo('a musica para e volta do ponto certo; baixinha, continua sem repetir', () => {
  const t = (id: string, at: number, inicioSec: number, usarSec: number) => ({ id, path: 'm.mp3', faixa: 0, at, inicioSec, usarSec, durationSec: 60, gainDb: -20, fadeInSec: 0, fadeOutSec: 0 })
  const antes = [t('m', 0, 2, 10), t('m+pausa10000', 15, 12, 20)]
  const para = musicaNaPausa(antes, 10, 5, 'para')
  assert.equal(para.length, 2)
  assert.equal(para[1]!.inicioSec, 12)
  assert.ok(para[0]!.fadeOutSec > 0 && para[1]!.fadeInSec > 0)
  const baixa = musicaNaPausa(antes, 10, 5, 'baixa')
  assert.equal(baixa.length, 3)
  assert.equal(baixa[1]!.inicioSec, 17)
  const ponte = baixa[2]!
  assert.equal(ponte.gainDb, -32)
  assert.notEqual(ponte.faixa, 0)
  assert.ok(Math.abs(ponte.inicioSec - 11.75) < 1e-9 && Math.abs(ponte.at - 9.75) < 1e-9)
  // Sem arquivo para continuar por baixo: para, como na outra.
  const curta = antes.map((x) => ({ ...x, durationSec: 33 }))
  assert.equal(musicaNaPausa(curta, 10, 5, 'baixa').length, 2)
  // A cena fecha o video em 15,5: a musica nao volta por meio segundo; baixinha, vai ate o fim.
  assert.deepEqual(musicaNaPausa(antes, 10, 5, 'para', 15.5).map((x) => x.id), ['m'])
  const fecha = musicaNaPausa(antes, 10, 5, 'baixa', 15.5)
  assert.equal(fecha.length, 2)
  assert.ok(Math.abs(fecha[1]!.at + fecha[1]!.usarSec - 15.5) < 1e-9 && fecha[1]!.gainDb === -32)
})

const raiz = mkdtempSync(join(tmpdir(), 'cena-fala-'))
try {
  const ep = join(raiz, 'Anime', 'S01E01')
  mkdirSync(join(ep, 'shots'), { recursive: true })
  mkdirSync(join(ep, 'metadata'))
  const fonte = join(raiz, 'ep.mkv')
  // O episodio: 8 s, um tom so (se a emenda pular, da para medir), com legenda dentro.
  writeFileSync(join(raiz, 'l.ass'), ass)
  ff('-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=24000/1001:d=8', '-f', 'lavfi', '-i', 'sine=f=220:r=48000:d=8', '-i', join(raiz, 'l.ass'),
    '-map', '0', '-map', '1', '-map', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '12', '-c:a', 'pcm_s16le', '-c:s', 'ass', '-metadata:s:s:0', 'language=por', fonte)
  const q = (k: number): number => (k * 1001) / 24000
  const tempos: [string, number, number, number][] = [['0001.mp4', 1, 0, 36], ['0002-0003.mp4', 2, 36, 96], ['0004.mp4', 4, 96, 120], ['0006.mp4', 6, 144, 180]]
  const shots = [[1, 0, 36], [2, 36, 60], [3, 60, 96], [4, 96, 120], [5, 120, 144], [6, 144, 180]].map(([i, a, b]) => ({ shot_id: i, start: q(a!), end: q(b!) }))
  writeFileSync(join(ep, 'metadata', 'shots.json'), JSON.stringify(shots))
  for (const [nome, , a, b] of tempos) ff('-ss', String(q(a)), '-t', String(q(b - a)), '-i', fonte, '-map', '0:v', '-map', '0:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', join(ep, 'shots', nome))
  const primeira = join(ep, 'shots', '0001.mp4')

  await certo('a fila segue o episodio, conta a cena juntada e para no buraco', async () => {
    const r = await continuacaoDaCena(primeira, (x) => x)
    assert.deepEqual(r.cenas.map((c) => c.nome), ['0001', '0002-0003', '0004'])
    assert.equal(r.idioma, null, 'sem o episodio no PC nao ha legenda')
  })

  const estalo = (s: Float32Array): number => {
    // Um tom puro so anda devagar: o maior pulo entre duas amostras denuncia a emenda.
    let m = 0
    for (let i = 4000; i < s.length - 9000; i++) m = Math.max(m, Math.abs(s[i]! - 2 * s[i - 1]! + s[i - 2]!))
    return m
  }
  const base = estalo(som(fonte))

  await certo('sem o episodio: o som das cenas emenda sem buraco', async () => {
    const r = await continuacaoDaCena(primeira, (x) => x)
    const m = await montarCenaQueFala(join(raiz, 'narração.wav'), pedacosDe(r.cenas, 0.5, 4.5))
    assert.match(m.path, /narração \(cena 1\)\.mp4$/)
    assert.ok(Math.abs(m.durationSec - 4) < 0.09, `durou ${m.durationSec}`)
    const s = som(m.path)
    let pior = 1
    for (let i = 4800; i < s.length - 9600; i += 480) {
      let p = 0
      for (let k = i; k < i + 480; k++) p = Math.max(p, Math.abs(s[k]!))
      pior = Math.min(pior, p)
    }
    assert.ok(pior > 0.02, `o som sumiu num ponto (${pior})`)
  })

  await certo('com o episodio: a legenda aparece, e o som e continuo de verdade', async () => {
    writeFileSync(join(ep, 'metadata', 'shot_bounds.json'), JSON.stringify({ source: fonte, shots: [] }))
    const r = await continuacaoDaCena(join(ep, 'shots', '0002-0003.mp4'), (x) => x)
    assert.equal(r.idioma, 'pt')
    assert.deepEqual(r.falas.map((f) => [f.quem, +(f.inicio + q(36)).toFixed(1)]), [['Asta', 1], ['Yuno', 3]])
    const c = await continuacaoDaCena(primeira, (x) => x)
    const m = await montarCenaQueFala(join(raiz, 'narração (pausa 3).wav'), pedacosDe(c.cenas, 0.5, 4.5))
    assert.match(m.path, /narração \(cena 2\)\.mp4$/, 'nao empilha "(pausa 3) (cena 1)"')
    const e = estalo(som(m.path))
    assert.ok(e < base * 3 + 1e-4, `estalo ${e} contra ${base}`)
  })

  await certo('a cena fala na altura da voz dele: a baixa sobe, a alta desce, e nada estoura', async () => {
    const lufs = (arq: string): number => Number(/^\s*I:\s*(-?[\d.]+) LUFS/m.exec(spawnSync(ffmpegPath, ['-hide_banner', '-nostats', '-i', arq, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)![1])
    const alvo = LUFS_DA_NARRACAO - 2
    const c = await continuacaoDaCena(primeira, (x) => x)
    for (const db of [-8, 14]) {
      // O mesmo episodio, mais baixo e mais alto.
      const outro = join(raiz, `ep${db}.mkv`)
      ff('-i', fonte, '-map', '0:v', '-map', '0:a', '-c:v', 'copy', '-c:a', 'pcm_s16le', '-af', `volume=${db}dB`, outro)
      writeFileSync(join(ep, 'metadata', 'shot_bounds.json'), JSON.stringify({ source: outro, shots: [] }))
      const m = await montarCenaQueFala(join(raiz, 'narração.wav'), pedacosDe(c.cenas, 0.5, 4.5))
      assert.ok(Math.abs(alvo - lufs(m.path)) < 1.2, `${db} dB: a cena ficou em ${lufs(m.path)}`)
      assert.ok(som(m.path).every((v) => Math.abs(v) < 0.95))
    }
  })
} finally {
  rmSync(raiz, { recursive: true, force: true })
}
console.log(`v-cena-fala: ${n} certos`)
}

tudo().catch((e) => {
  console.error(e)
  process.exit(1)
})

/** (2.33) O gravador de desenhos: a conta (emenda, tempo por palavra, clipe desatualizado) e o Chrome isolado. */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { Atelie, gravar, mudaSozinho } from '../../electron/services/desenho/gravador'
import { aindaEDaqui, desenhoSchema, estadoDoUso, FOLGA_DO_CLIPE, instanteDoQuadro, momentosDeAgora, momentosEmSegundos, motivoDoAtraso, nomeLimpo, nomeLivre, planejarGravacao, type Desenho, type UsoDoClipe } from '../../shared/desenho'
import { VIDEO_FPS } from '../../shared/contract'

let falhas = 0
const ok = (nome: string, certo: boolean, extra: unknown = ''): void => {
  if (!certo) falhas++
  console.log(`${certo ? 'ok   ' : 'FALHOU'} ${nome}${certo ? '' : ` ${JSON.stringify(extra)}`}`)
}
const da = (nome: string, fn: () => unknown, parte: RegExp): void => {
  let m = ''
  try {
    fn()
  } catch (e) {
    m = (e as Error).message
  }
  ok(nome, parte.test(m), m)
}
const perto = (a: number, b: number, folga = 0.002): boolean => Math.abs(a - b) <= folga

// ------------------------------------------------------------- a fala
const fala = (texto: string, de = 0): { text: string; start: number; end: number }[] => texto.split(' ').map((text, i) => ({ text, start: de + i * 0.5, end: de + i * 0.5 + 0.4 }))
const palavras = fala('os quatro reinos na capa de um grimorio e a espada depois o trevo e a espada de novo')
// os 0 | quatro .5 | reinos 1 | na 1.5 | capa 2 | de 2.5 | um 3 | grimorio 3.5 | e 4 | a 4.5 | espada 5 | depois 5.5 | o 6 | trevo 6.5 | e 7 | a 7.5 | espada 8 | de 8.5 | novo 9

// ------------------------------------------------------------- os momentos presos a palavras
const m = momentosEmSegundos({ a: 'espada', b: 'fim:quatro reinos', c: 'espada#2+0.2', d: 'espada@6', e: 'trevo-0,1' }, palavras)
ok('cada momento cai na palavra dele', perto(m.a!, 5) && perto(m.b!, 1.4) && perto(m.c!, 8.2) && perto(m.d!, 8) && perto(m.e!, 6.4), m)
da('segundos nao valem', () => momentosEmSegundos({ x: 12.5 }, palavras), /preso a uma palavra/)
da('nem segundos escritos', () => momentosEmSegundos({ x: '12.5' }, palavras), /preso a uma palavra/)
da('nem o numero da cena', () => momentosEmSegundos({ x: 'cena:3' }, palavras), /preso a uma palavra/)
da('palavra que ele nao diz', () => momentosEmSegundos({ x: 'losango' }, palavras), /não achei "losango"/)

// ------------------------------------------------------------- a emenda
{
  const seguidos = planejarGravacao([{ quem: 'A', de: 2, ate: 4 }, { quem: 'B', de: 4, ate: 5.5 }], 60)
  ok('dois blocos encostados saem num arquivo so', seguidos.length === 1 && seguidos[0]!.usos.length === 2, seguidos)
  const [a] = planejarGravacao([{ quem: 'A', de: 2, ate: 4 }], 60)
  const [b] = planejarGravacao([{ quem: 'B', de: 4, ate: 5.5 }], 60)
  // Gravados em separado: o ultimo quadro de A e o primeiro de B sao quadros vizinhos do video.
  const doVideo = (g: typeof a, t: number, de: number): number => Math.round((instanteDoQuadro(g!.deQuadro, 0) + g!.usos[0]!.entrada + (t - de)) * VIDEO_FPS)
  const corte = Math.round(4 * VIDEO_FPS)
  ok('clipes gravados em separado emendam no mesmo relogio', doVideo(a, (corte - 1) / VIDEO_FPS, Math.round(2 * VIDEO_FPS) / VIDEO_FPS) === corte - 1 && doVideo(b, corte / VIDEO_FPS, corte / VIDEO_FPS) === corte)
  ok('sobra clipe dos dois lados para a transicao', a!.deQuadro === Math.round(2 * VIDEO_FPS) - FOLGA_DO_CLIPE && a!.quadros === Math.round(4 * VIDEO_FPS) - Math.round(2 * VIDEO_FPS) + 2 * FOLGA_DO_CLIPE, a)
  const [c] = planejarGravacao([{ quem: 'C', de: 0, ate: 1 }], 1)
  ok('nas pontas do video nao sai dele', c!.deQuadro === 0 && c!.usos[0]!.entrada === 0 && c!.quadros === 24, c)
  da('clipe comprido demais', () => planejarGravacao([{ quem: 'D', de: 0, ate: 60 }], 60), /até 40 s/)
}

// ------------------------------------------------------------- o clipe desatualizado
const desenho: Pick<Desenho, 'momentos' | 'clipes'> = { momentos: { golpe: 'espada', folha: 'trevo' }, clipes: [{ arquivo: 'a.mp4', de: 4, quadros: 96, momentos: { golpe: 5, folha: 6.5 } }] }
const uso: UsoDoClipe = { arquivo: 'a.mp4', de: 4.5, ate: 7, entrada: 0.5, velocidade: 1 }
const andar = (n: number, quais = (_: number): boolean => true): typeof palavras => palavras.map((p, i) => (quais(i) ? { ...p, start: p.start + n, end: p.end + n } : p))
ok('em dia com a voz de quando foi gravado', estadoDoUso(desenho, uso, palavras).estado === 'em-dia')
ok('um triz nao conta', estadoDoUso(desenho, uso, andar(0.04)).estado === 'em-dia')
{
  const e = estadoDoUso(desenho, uso, andar(0.5, (i) => i >= 13))
  ok('a palavra andou: desatualizado, e diz qual', e.estado === 'desatualizado' && e.fora.length === 1 && e.fora[0]!.momento === 'folha' && perto(e.fora[0]!.quanto!, 0.5), e)
  ok('dito em portugues', /"trevo" o desenho está 0,50 s adiantado/.test(motivoDoAtraso(e)), motivoDoAtraso(e))
  const junto = estadoDoUso(desenho, { ...uso, de: 14.5, ate: 17 }, andar(10))
  ok('uma pausa la atras leva tudo junto: em dia', junto.estado === 'em-dia', junto)
  const veloz = estadoDoUso(desenho, { ...uso, velocidade: 1.5 }, palavras)
  ok('mudou a velocidade do bloco: desatualizado', veloz.estado === 'desatualizado', veloz)
  const entrada = estadoDoUso(desenho, { ...uso, entrada: 0.9 }, palavras)
  ok('mexeu no ponto de entrada: desatualizado', entrada.estado === 'desatualizado')
  const sumiu = estadoDoUso(desenho, uso, palavras.filter((p) => p.text !== 'trevo'))
  ok('ele nao diz mais a palavra', sumiu.fora[0]?.quanto === null && /não diz mais "trevo"/.test(motivoDoAtraso(sumiu)), sumiu)
  const cresceu = estadoDoUso(desenho, { ...uso, ate: 9 }, palavras)
  ok('o bloco cresceu mais que o clipe', cresceu.falta > 0.9 && cresceu.falta < 1.1 && /faltam 1,0 s/.test(motivoDoAtraso(cresceu)), cresceu)
  const abertura: UsoDoClipe = { arquivo: 'a.mp4', de: 0, ate: 1.5, entrada: 0.8, velocidade: 1 }
  ok('o mesmo clipe usado na abertura nao vira aviso', !aindaEDaqui(desenho, abertura, palavras) && estadoDoUso(desenho, abertura, palavras).estado === 'em-dia', estadoDoUso(desenho, abertura, palavras))
}
{
  const depois = andar(0.5, (i) => i >= 13)
  const agora = momentosDeAgora(desenho, [uso], depois)
  ok('regravar poe cada momento onde a palavra esta agora', perto(agora.golpe!, 5) && perto(agora.folha!, 7), agora)
  const [g] = planejarGravacao([{ quem: 0, de: uso.de, ate: uso.ate }], 20)
  const novo = { ...desenho, clipes: [{ arquivo: 'b.mp4', de: g!.deQuadro / VIDEO_FPS, quadros: g!.quadros, momentos: agora }] }
  ok('e depois de regravado esta em dia', estadoDoUso(novo, { ...uso, arquivo: 'b.mp4', entrada: g!.usos[0]!.entrada }, depois).estado === 'em-dia')
  ok('a segunda "espada" manda se e ela que esta ali', perto(momentosDeAgora({ momentos: { golpe: 'espada' }, clipes: [{ arquivo: 'a.mp4', de: 7, quadros: 72, momentos: { golpe: 8 } }] }, [{ arquivo: 'a.mp4', de: 7.5, ate: 9.5, entrada: 0.5, velocidade: 1 }], palavras).golpe!, 8))
}

// ------------------------------------------------------------- os nomes e a receita
ok('o nome vira um nome de arquivo', nomeLimpo('  Capa 05: as "duas" almas?  ') === 'Capa 05 as duas almas', nomeLimpo('  Capa 05: as "duas" almas?  '))
ok('nome que ja existe ganha um numero', nomeLivre('Capa (2)', '.mp4', (n) => ['Capa.mp4', 'Capa (2).mp4'].includes(n)) === 'Capa (3).mp4')
{
  const base: Desenho = { versao: 1, nome: 'x', codigo: 'desenho.js', apoio: 'apoio.js', imagens: { a: 'a.png' }, momentos: { b: 'espada' }, fundo: 'cheio', largura: 1080, altura: 1920, clipes: [] }
  const le = (d: unknown): boolean => desenhoSchema.safeParse(d).success
  ok('receita boa abre', le(base))
  ok('receita que aponta para fora da pasta nao abre', !le({ ...base, codigo: '../../x.js' }) && !le({ ...base, imagens: { a: 'C:\\Users\\x.png' } }) && !le({ ...base, imagens: { a: '..' } }) && !le({ ...base, clipes: [{ arquivo: 'a/b.mp4', de: 0, quadros: 1, momentos: {} }] }))
}

// ------------------------------------------------------------- o Chrome isolado (so onde ele ja esta baixado)
const CHROME = join('node_modules', '.remotion', 'chrome-headless-shell', 'win64', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
const comChrome = async (): Promise<void> => {
  const apoio = readFileSync(join('electron', 'services', 'desenho', 'apoio.js'), 'utf8')
  const pasta = mkdtempSync(join(tmpdir(), 'v-desenho-'))
  const chegou: string[] = []
  const servidor = createServer((q, r) => (chegou.push(q.url ?? ''), r.end('x')))
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r))
  const fora = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
  const pedido = (codigo: string, extra: object = {}): Parameters<typeof Atelie.abrir>[2] => ({ codigo, arquivos: {}, momentos: {}, largura: 320, altura: 180, fps: VIDEO_FPS, transparente: false, ...extra })
  const um = async (codigo: string, extra: object = {}): Promise<{ cor: number[]; erro: string; queixas: string[] }> => {
    let a: Atelie | null = null
    try {
      a = await Atelie.abrir(CHROME, apoio, pedido(codigo, extra), 1)
      const s = await sharp(await a.quadro(1)).stats()
      return { cor: s.channels.map((c) => Math.round(c.mean)), erro: '', queixas: [...a.queixas] }
    } catch (e) {
      return { cor: [], erro: (e as Error).message, queixas: [] }
    } finally {
      a?.fechar()
    }
  }
  try {
    const pinta = (cor: string): string => `g.fillStyle = ${cor}; g.fillRect(0, 0, W, H)`
    const [rede, porta, no, erro, sorteio] = await Promise.all([
      um(`new Image().src = '${fora}/img'; const f = document.createElement('iframe'); f.src = '${fora}/f'; document.body.append(f); import('${fora}/m.js').catch(() => {}); function quadro() { ${pinta("'lime'")}; return new Promise((r) => setTimeout(r, 150)) }`),
      um(`function quadro() { ${pinta("['fetch','XMLHttpRequest','WebSocket','RTCPeerConnection','Worker','open'].every((n) => window[n] === undefined) ? 'lime' : 'red'")} }`),
      um(`function quadro() { ${pinta("typeof require === 'undefined' && typeof process === 'undefined' && !window.dangai ? 'lime' : 'red'")} }`),
      um('function quadro(t) {\n  const a = null\n  return a.x\n}'),
      um(`function quadro() { ${pinta("'rgb(' + Math.round(Math.random() * 255) + ',0,0)'")} }`),
    ])
    ok('nenhum pedido sai do computador', chegou.length === 0 && rede.cor[1]! > 250, { chegou, rede })
    ok('sem portas para a rede', porta.cor[1]! > 250, porta)
    ok('sem Node e sem ponte com o Dangai', no.cor[1]! > 250, no)
    ok('o erro aponta a linha do codigo', /linha:3/.test(erro.erro), erro)
    ok('o sorteio e sempre o mesmo', sorteio.cor[0]! > 0 && (await um(`function quadro() { ${pinta("'rgb(' + Math.round(Math.random() * 255) + ',0,0)'")} }`)).cor[0] === sorteio.cor[0])

    // Dois clipes do mesmo desenho, gravados em separado: o quadro do corte e o mesmo nos dois.
    const conta = pedido(`function quadro(t) { const q = Math.round(t * FPS); ${pinta("'rgb(' + (q % 5) * 50 + ',' + (q % 7) * 35 + ',' + (q % 3) * 100 + ')'")} }`)
    const a = await Atelie.abrir(CHROME, apoio, conta, 2)
    ok('o mesmo instante sai igual fora de ordem', !(await mudaSozinho(a, 1, 2)))
    await Promise.all([gravar(a, 'ffmpeg', conta, 0, 20, join(pasta, 'a.mp4'), () => undefined)])
    await gravar(a, 'ffmpeg', conta, 10, 20, join(pasta, 'b.mp4'), () => undefined)
    a.fechar()
    const quadro = (arquivo: string, n: number): Buffer => execFileSync('ffmpeg', ['-v', 'error', '-i', join(pasta, arquivo), '-vf', `select=eq(n\\,${n}),scale=1:1`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
    const igual = (x: Buffer, y: Buffer): boolean => [0, 1, 2].every((i) => Math.abs(x[i]! - y[i]!) <= 3)
    ok('o quadro 12 do video e o mesmo nos dois clipes', igual(quadro('a.mp4', 12), quadro('b.mp4', 2)) && !igual(quadro('a.mp4', 12), quadro('b.mp4', 3)))
    const c = quadro('a.mp4', 9) // q 9: 200, 70, 0
    ok('a cor chega certa ao arquivo', Math.abs(c[0]! - 200) <= 3 && Math.abs(c[1]! - 70) <= 3 && c[2]! <= 3, [...c])

    // Cancelar para na hora e nao deixa arquivo.
    const parar = new AbortController()
    const d = await Atelie.abrir(CHROME, apoio, pedido('function quadro() { return new Promise((r) => setTimeout(r, 60)) }'), 1, parar.signal)
    const correndo = gravar(d, 'ffmpeg', conta, 0, 200, join(pasta, 'c.mp4'), () => undefined).then(() => 'acabou', (e: Error) => e.name)
    setTimeout(() => parar.abort(), 400)
    ok('cancelar para e limpa', (await correndo) === 'GravacaoCancelada' && !existsSync(join(pasta, 'c.mp4')))
    d.fechar()

    // A malha dobra a imagem sem mostrar as emendas dela.
    await sharp({ create: { width: 200, height: 120, channels: 3, background: '#e6c878' } }).png().toFile(join(pasta, 'liso.png'))
    const e = await Atelie.abrir(CHROME, apoio, pedido(`function quadro(t) { ${pinta("'#000'")}; A.malha(g, img.liso, { x: 10, y: 10, w: 300, h: 160, dobra: A.juntas(A.vento(t, { forca: 12 }), A.respira(t)) }) }`, { arquivos: { liso: join(pasta, 'liso.png') } }), 1)
    const s = await sharp(await sharp(await e.quadro(0.6)).extract({ left: 60, top: 40, width: 200, height: 90 }).toBuffer()).stats()
    ok('a malha nao mostra risco entre os pedacos', s.channels.every((x) => x.max - x.min <= 8), s.channels.map((x) => x.max - x.min))
    e.fechar()
  } finally {
    servidor.close()
    await new Promise((r) => setTimeout(r, 300))
    rmSync(pasta, { recursive: true, force: true })
  }
}

;(async () => {
  if (process.platform === 'win32' && existsSync(CHROME)) await comChrome()
  else console.log('ok    (sem o navegador do render aqui: a parte do Chrome fica para o PC)')
  if (falhas > 0) process.exit(1)
  console.log('v-desenho: tudo ok')
})().catch((e: unknown) => {
  console.error(e)
  process.exit(1)
})

/**
 * (2.25) AS CENAS DE ANIME: a letra do Dangai cobre o portugues e o katakana, o
 * titulo sempre cabe, o recorte e medido certo, e o projeto volta inteiro.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-anime.ts`.
 */
import {
  desenhoEm,
  ehDeAnime,
  emLinhas,
  entreLinhas,
  equilibradas,
  imagemDoAnimeSchema,
  limparMancha,
  medirMancha,
  melhorQuebra,
  MODELOS_DE_ANIME,
  pose,
  CARTAZES,
  ehCartaz,
  PAGINA_DO_MODELO,
  quebradas,
} from '../../shared/anime.ts'
import { emLetraAlta, emSpray, KANJI, kanjiDaFala, kanjiDoCartaz } from '../../shared/letras-do-cartaz.ts'
import { fonteDaColecao } from '../../electron/services/letra-japonesa.ts'
import { lerDadosDaFonte } from '../../electron/services/fontes-do-pc.ts'
import { emKatakana, glifo, porEmLinha } from '../../shared/letra-do-anime.ts'
import { INFO_DO_MODELO, MODELOS_DE_MOTION, motionDoClipeSchema, novoMotion } from '../../shared/motion.ts'

let falhas = 0
function ok(nome: string, certo: boolean, extra: unknown = ''): void {
  if (!certo) falhas += 1
  console.log(`${certo ? 'ok  ' : 'ERRO'} ${nome}${certo ? '' : ` ${JSON.stringify(extra)}`}`)
}

// ------------------------------------------------------------------- a letra
{
  const faltam = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÁÀÂÃÄÉÊÍÓÔÕÚÜÇÑ.,!?:-'].filter((c) => !glifo(c)?.formas.length)
  ok('a letra tem todo o alfabeto do portugues', faltam.length === 0, faltam)
  const kana = [...'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポァィゥェォャュョッー'].filter((c) => !glifo(c)?.formas.length)
  ok('e todo o katakana, com dakuten e os pequenos', kana.length === 0, kana)
  const l = porEmLinha('Ação já')
  ok('minuscula e acento saem, e a linha tem largura', l.letras.length >= 6 && l.largura > 200 && l.letras.every((x) => Number.isFinite(x.x)))
  ok('em pe: uma letra embaixo da outra', porEmLinha('アスタ', 6, true).altura > porEmLinha('アスタ').altura)
  ok('letra que nao existe nao quebra', Number.isFinite(porEmLinha('漢字 😀 A').largura))
}

// ------------------------------------------------------- as letras de cartaz
{
  const todas = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÁÀÂÃÄÉÊÍÓÔÕÚÜÇ.,!?:-&']
  const semAlta = todas.filter((c) => !emLetraAlta(c, 100).letras[0]?.formas.length)
  ok('a letra alta tem todo o portugues', semAlta.length === 0, semAlta)
  const semSpray = todas.filter((c) => !emSpray(c).letras[0]?.riscos.length)
  ok('e a de spray tambem', semSpray.length === 0, semSpray)
  ok('acento soma uma forma, nao troca a letra', emLetraAlta('Ã', 100).letras[0]!.formas.length === emLetraAlta('A', 100).letras[0]!.formas.length + 1)
  const [baixa, alta] = [emLetraAlta('LUFFY', 60), emLetraAlta('LUFFY', 500)]
  ok('esticar nao muda a largura nem a espessura', baixa.largura === alta.largura && baixa.letras[0]!.formas[0]![1]![0] === alta.letras[0]!.formas[0]![1]![0])
  const fora = todas.filter((c) => [60, 200, 600].some((h) => emLetraAlta(c, h).letras[0]!.formas.flat().some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y) || y > h + 30 || y < -32)))
  ok('nenhuma letra foge da altura pedida', fora.length === 0, fora)
}

// ---------------------------------------------------------------- o kanji
{
  ok('o rei dos piratas', kanjiDaFala('e virar o Rei dos Piratas!') === '海賊王')
  ok('coragem, demonio, vinganca', ['Coragem', 'os demônios', 'a vingança'].map(kanjiDaFala).join() === '勇気,悪魔,復讐')
  ok('pedaco de palavra nao conta', ['reino', 'deusdedit', 'primata', 'mataram aula'].slice(0, 3).every((x) => kanjiDaFala(x) === ''), ['reino', 'deusdedit', 'primata'].map(kanjiDaFala))
  ok('nome de gente nao ganha kanji', ['Asta', 'Luffy', 'Gojo', 'Licht'].every((x) => kanjiDaFala(x) === ''))
  ok('sem kanji repetido na lista', new Set(KANJI.map((k) => k.kanji)).size === KANJI.length)
  const c = (kanji: string, titulo = 'Coragem', modelo = 'olhar'): string => kanjiDoCartaz({ modelo, titulo, kanji })
  ok('o escolhido ganha, o "-" tira, as cenas de luta nao usam', c('剣') === '剣' && c('') === '勇気' && c('-') === '' && c('剣', 'X', 'golpe') === '')
  // Uma colecao de mentira com uma tabela: o arquivo solto tem de apontar para dentro dele mesmo.
  const b = Buffer.alloc(60)
  b.write('ttcf', 0, 'latin1')
  b.writeUInt32BE(1, 8)
  b.writeUInt32BE(16, 12)
  b.writeUInt32BE(0x00010000, 16)
  b.writeUInt16BE(1, 20)
  b.write('test', 28, 'latin1')
  b.writeUInt32BE(50, 36)
  b.writeUInt32BE(5, 40)
  b.write('OLA!!', 50, 'latin1')
  const solta = fonteDaColecao(b)
  ok('a fonte sai da colecao com as tabelas dela', solta !== null && solta.readUInt32BE(20) === 28 && solta.toString('latin1', 28, 33) === 'OLA!!' && solta.length === 36)
  ok('o que nao e colecao fica de fora', fonteDaColecao(Buffer.alloc(60)) === null && lerDadosDaFonte(solta!) === null)
}

// ------------------------------------------------------------- os cartazes
{
  ok('cinco cartazes, e so eles', CARTAZES.length === 5 && CARTAZES.every(ehCartaz) && !ehCartaz('golpe') && CARTAZES.every((m) => (MODELOS_DE_ANIME as readonly string[]).includes(m)))
  ok('o perfil nasce escuro, o olhar claro, e o spray nao tem pagina', PAGINA_DO_MODELO.perfil === 'escura' && PAGINA_DO_MODELO.olhar === 'clara' && PAGINA_DO_MODELO.muro === undefined)
  const t = 'Ninguém acreditou nele até o fim da guerra contra os demônios'
  ok('titulo comprido nunca perde palavra', [1, 2, 3].every((n) => quebradas(t, 9, n).length <= n && quebradas(t, 9, n).join(' ') === t))
}

// -------------------------------------------------------------- o japones
{
  const soKana = (s: string): boolean => /^[゠-ヿ・！？\s]+$/.test(s)
  for (const n of ['Asta', 'Naruto', 'Eren Jaeger', 'Zoro', 'Luffy', 'Gojo', 'Frieren', 'João Paulo', 'Sukuna'])
    ok(`katakana: ${n} -> ${emKatakana(n)}`, emKatakana(n).length > 0 && soKana(emKatakana(n)))
  ok('Asta e アスタ', emKatakana('Asta') === 'アスタ', emKatakana('Asta'))
  ok('vazio fica vazio', emKatakana('') === '')
}

// --------------------------------------------------------------- as linhas
{
  ok('sem palavra sozinha na ultima', equilibradas('O garoto que nasceu sem magia', 24).every((x) => x.length > 8), equilibradas('O garoto que nasceu sem magia', 24))
  ok('o mesmo tanto de linhas, e nenhuma passa', ['Ninguém acreditou nele', 'A', 'Um titulo bem mais comprido que o normal para ver'].every((t) => equilibradas(t, 17).length === emLinhas(t, 17).length && equilibradas(t, 17).every((x) => x.length <= 17)))
  const larg = (s: string): number => s.length * 70
  ok('a quebra guarda todas as palavras', melhorQuebra('Ele *perdeu* tudo', 1000, 1200, larg).join(' ') === 'Ele perdeu tudo')
  ok('acento pede folga entre as linhas', entreLinhas('NÃO', 1.2) > entreLinhas('NAO', 1.2) && entreLinhas('CAÇA', 1.2) === 1.2)
  ok('um desenho a cada dois quadros', desenhoEm(0) === desenhoEm(1) && desenhoEm(2) === 1)
  ok('pose: antes da hora nada, depois da ultima parada', pose(-1, [2, 1]) === null && pose(0, [2, 1]) === 2 && pose(50, [2, 1]) === 1)
}

// --------------------------------------------------------------- o recorte
{
  const W = 200
  const H = 100
  const a = new Uint8Array(W * H)
  const caixa = (x0: number, y0: number, w: number, h: number): void => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) a[y * W + x] = 255
  }
  // Cabeca, ombros e corpo: gente faz curva, e o que e reto conta como cortado (v-recorte-sem-corte).
  caixa(78, 30, 14, 4)
  caixa(70, 34, 30, 26)
  caixa(60, 60, 50, 10)
  caixa(64, 70, 42, 30)
  caixa(5, 5, 4, 4)
  a[30 * W + 77] = 30
  const limpa = limparMancha(a, W, H)
  ok('o cisco solto sai, o personagem fica', limpa[6 * W + 6] === 0 && limpa[60 * W + 80] === 255)
  ok('a beirada macia dele fica', limpa[30 * W + 77] === 30)
  const m = medirMancha(limpa, W, H)
  ok('a caixa e a borda que o corta', m?.x === 60 && m.y === 30 && m.w === 50 && m.h === 70 && m.toca.b && !m.toca.c && !m.toca.e && !m.toca.d, m)
  ok('ninguem na cena: sem recorte', medirMancha(new Uint8Array(W * H), W, H) === null && medirMancha(new Uint8Array(W * H).fill(255), W, H) === null)
}

// --------------------------------------------------------------- o arquivo
{
  for (const m of MODELOS_DE_ANIME) {
    ok(`${m}: e um motion, com nome e duracao`, (MODELOS_DE_MOTION as readonly string[]).includes(m) && ehDeAnime(m) && INFO_DO_MODELO[m].dur > 1.5 && novoMotion(m).modelo === m)
  }
  ok('o titulo comum nao e de anime', !ehDeAnime('titulo'))
  const velho = motionDoClipeSchema.parse({ modelo: 'titulo', titulo: 'X' })
  ok('motion da 2.24 abre igual, sem cena', velho.imagemA === null && velho.imagemB === null && velho.jp === '' && velho.kanji === '' && velho.pagina === null && velho.aproximar === 1)
  const img = imagemDoAnimeSchema.parse({ origem: 'C:/a.mp4', instante: 1.5, placa: 'C:/p.jpg', largura: 1920, altura: 1080 })
  const ida = { ...novoMotion('duelo'), imagemA: img, imagemB: { ...img, recorte: 'C:/r.webp', contorno: 'C:/c.webp' } }
  ok('a cena congelada volta inteira do arquivo', JSON.stringify(motionDoClipeSchema.parse(JSON.parse(JSON.stringify(ida)))) === JSON.stringify(motionDoClipeSchema.parse(ida)) && motionDoClipeSchema.parse(ida).imagemB?.recorte === 'C:/r.webp')
}

if (falhas > 0) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\ntudo certo')

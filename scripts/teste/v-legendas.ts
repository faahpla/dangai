/**
 * As regras de montagem da legenda, na frase real dele.
 *
 * Duas palavras por linha, doze caracteres, e nunca juntar uma palavra com a
 * que vem depois de um ponto final.
 *
 * Com UMA excecao, coberta no fim: quando a regra deixaria uma palavrinha
 * sozinha por tres quadros, ela e resgatada junto com a vizinha -- ate tres
 * palavras e dezoito caracteres. O ponto final continua sendo parede mesmo ali.
 *
 * `npx tsx scripts/teste/v-legendas.ts`.
 */
import { buildCaptions } from '../../shared/plan.ts'
import {
  CAPTION_MAX_CHARS,
  CAPTION_MAX_WORDS,
  VIDEO_FPS,
  type Transcript,
  type Word,
} from '../../shared/contract.ts'

const frase =
  'MANO... BLEACH MUDOU O FINAL DE NOVO. E nesse ponto, ate quem leu o manga ja ' +
  'nao sabe exatamente como essa guerra vai terminar no anime.'

// Meio segundo por palavra, coladas: o pior caso para as regras, porque nenhuma
// quebra vem de pausa -- toda quebra tem que sair das regras de texto.
const palavras = frase.split(' ').map((text, i) => ({
  text,
  start: i * 0.5,
  end: i * 0.5 + 0.48,
}))
const transcript: Transcript = {
  source: 'whisper',
  words: palavras,
  segments: [],
  text: frase,
  cutCandidates: [],
}

const blocos = buildCaptions(transcript)
console.log(`${blocos.length} blocos:\n`)
for (const b of blocos) {
  const texto = b.words.map((w) => w.text).join(' ')
  console.log(`  ${(b.from / VIDEO_FPS).toFixed(2)}s  ${texto}`)
}

let falhas = 0
/** Um par obtido/esperado, no mesmo formato das outras suites. */
function conferir(nome: string, obtido: unknown, esperado: unknown): void {
  const a = JSON.stringify(obtido)
  const b = JSON.stringify(esperado)
  if (a === b) console.log(`  ok   ${nome}`)
  else {
    falhas += 1
    console.log(`  FALHA ${nome}
        obtido:   ${a}
        esperado: ${b}`)
  }
}

const falhar = (msg: string): void => {
  falhas += 1
  console.log(`  FALHA ${msg}`)
}

console.log('\nconferencia:')
for (const b of blocos) {
  const texto = b.words.map((w) => w.text).join(' ')
  if (b.words.length > CAPTION_MAX_WORDS) falhar(`"${texto}" tem ${b.words.length} palavras`)
  // A palavra sozinha comprida demais e a excecao conhecida: quebrar palavra no
  // meio seria pior que a linha passar do limite.
  if (texto.length > CAPTION_MAX_CHARS && b.words.length > 1) {
    falhar(`"${texto}" tem ${texto.length} caracteres com ${b.words.length} palavras`)
  }
}
console.log(`  ok   sem resgate, nenhuma linha passa de ${CAPTION_MAX_WORDS} palavras`)
console.log(`  ok   sem resgate, nenhuma linha passa de ${CAPTION_MAX_CHARS} caracteres`)

// A regra que ele pediu com todas as letras: depois de ponto final, a proxima
// palavra nunca divide linha com a anterior.
for (const b of blocos) {
  for (let i = 0; i < b.words.length - 1; i++) {
    if (/[.!?…]["')\]]?$/.test(b.words[i]!.text)) {
      falhar(`"${b.words[i]!.text}" fecha frase e ainda tem "${b.words[i + 1]!.text}" na mesma linha`)
    }
  }
}
console.log('  ok   nenhuma palavra depois de ponto divide linha com a anterior')

/*
 * O RESGATE DA PISCADA.
 *
 * Fala rapida com uma palavra longa deixa a palavrinha seguinte orfa, e orfa
 * ela dura tres quadros. Foi o que ele viu em 45,44s do video do Rudeus: a
 * legenda "para" aparecendo e sumindo. O resgate junta ela com a vizinha,
 * quebrando os limites dele SO nesse caso e dentro de um teto.
 */
console.log('\nresgate da piscada (o caso de 45,44s)')
{
  // Reproduz o ritmo real: "suficiente" longa, "para" curtissima.
  const rapidas: Word[] = [
    { text: 'vive', start: 0, end: 0.2 },
    { text: 'tempo', start: 0.2, end: 0.44 },
    { text: 'suficiente', start: 0.44, end: 0.93 },
    { text: 'para', start: 0.93, end: 1.06 },
    { text: 'descobrir', start: 1.06, end: 1.48 },
    { text: 'coisas', start: 1.48, end: 1.9 },
  ]
  const blocos = buildCaptions({
    source: 'whisper',
    words: rapidas,
    segments: [],
    text: '',
    cutCandidates: [],
  })
  const textos = blocos.map((b) => b.words.map((w) => w.text).join(' '))
  // (2.30) "para" nunca mais fica sozinha: gruda na seguinte mesmo passando do teto.
  conferir('"para" desce com "descobrir", mesmo dando 14 letras', textos.includes('para descobrir'), true)
}

console.log('\nas palavrinhas grudam na seguinte (2.30, uma palavra por legenda, 12 letras)')
{
  const regras = { palavras: 1, caracteres: 12, minimo: 0.45, maximo: 2, adiantar: 0.04, fecharVaos: 0.5 }
  const legenda = (frase: string, mais: Partial<typeof regras> = {}): string[] =>
    buildCaptions(
      {
        source: 'script',
        words: frase.split(' ').map((text, i) => ({ text, start: i * 0.3, end: i * 0.3 + 0.28 })),
        segments: [],
        text: frase,
        cutCandidates: [],
      },
      { ...regras, ...mais },
    ).map((b) => b.words.map((w) => w.text).join(' '))
  conferir('o exemplo dele: "a espada"', legenda('ele pegou a espada'), ['ele', 'pegou', 'a espada'])
  conferir('contracao que passa do teto: "do personagem"', legenda('morte do personagem'), ['morte', 'do personagem'])
  conferir('pronome: "se transformou"', legenda('Asta se transformou'), ['Asta', 'se transformou'])
  conferir('conjuncao: "que ninguém"', legenda('disse que ninguém viu'), ['disse', 'que ninguém', 'viu'])
  conferir('duas palavrinhas seguidas ficam juntas', legenda('lutou com a espada'), ['lutou', 'com a espada'])
  conferir('"o que aconteceu" nao se parte', legenda('sabe o que aconteceu'), ['sabe', 'o que aconteceu'])
  conferir('maiuscula conta igual', legenda('E A ESPADA CAIU'), ['E A ESPADA', 'CAIU'])
  conferir('no fim da frase gruda na de tras', legenda('cada uma. Depois morreu'), ['cada uma.', 'Depois', 'morreu'])
  conferir('a virgula nao separa a palavrinha', legenda('caiu e, mesmo assim'), ['caiu', 'e, mesmo', 'assim'])
  conferir('ponto final separa', legenda('o quê? A guerra'), ['o quê?', 'A guerra'])
  conferir('com duas por legenda tambem', legenda('ele pegou a espada negra', { palavras: 2 }), ['ele pegou', 'a espada', 'negra'])
  // Uma por uma: nenhuma da lista sobra sozinha, seja qual for a palavra que vem depois.
  const lista = 'o a os as um uma de do da em no na com pra para me te se e que mas'.split(' ')
  conferir('nenhuma da lista fica sozinha', lista.filter((p) => legenda(`Asta ${p} transformação`).includes(p)), [])
  conferir('a voz e a cor continuam: nenhuma palavra some', legenda('e a morte do rei que me viu').join(' '), 'e a morte do rei que me viu')
}

console.log('\no exemplo dele: "desde recem-nascido," com uma palavra por linha')
{
  const blocos = buildCaptions(
    {
      source: 'script',
      words: [
        { text: 'DESDE', start: 0, end: 0.3 },
        { text: 'RECÉM-NASCIDO,', start: 0.3, end: 1.0 },
        { text: 'A', start: 1.1, end: 1.15 },
        { text: 'LILIA', start: 1.15, end: 1.5 },
      ],
      segments: [],
      text: '',
      cutCandidates: [],
    },
    { palavras: 1, caracteres: 10, minimo: 0.45, maximo: 2, adiantar: 0.04, fecharVaos: 0.5 },
  )
  const textos = blocos.map((b) => b.words.map((w) => w.text).join(' '))
  conferir('"desde" numa linha, "recem-nascido," na outra', textos.slice(0, 2), ['DESDE', 'RECÉM-NASCIDO,'])
  conferir('artigo que cabe continua descendo junto ("a lilia")', textos.includes('A LILIA'), true)
}

console.log('\nos limites do resgate')
{
  // Depois de um ponto, resgatar juntaria duas ideias -- e proibido mesmo que
  // caiba nos limites de palavra e caractere.
  const comPonto: Word[] = [
    { text: 'ver', start: 0, end: 0.3 },
    { text: 'isso.', start: 0.3, end: 0.6 },
    { text: 'E', start: 0.6, end: 0.7 },
    { text: 'ai', start: 0.7, end: 1.2 },
  ]
  const blocos = buildCaptions({
    source: 'whisper',
    words: comPonto,
    segments: [],
    text: '',
    cutCandidates: [],
  })
  const textos = blocos.map((b) => b.words.map((w) => w.text).join(' '))
  conferir('nada atravessa o ponto final', textos.some((t) => t.includes('isso. E')), false)
}

console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)

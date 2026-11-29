/**
 * [recap] LIGAR AS FRASES SEM IA (29/11), puro. Rodar da raiz:
 *   npx tsx --tsconfig tsconfig.node.json modulos/recap/teste/v-ligar-local.ts
 */
import { ligarLocal, roteiroComLigacaoLocal } from '../shared/ligar-local'

let falhas = 0
function confere(ok: boolean, mensagem: string, extra?: unknown): void {
  if (ok) console.log(`ok    ${mensagem}`)
  else {
    falhas++
    console.log(`FALHA ${mensagem}`, extra ?? '')
  }
}

// Um episodio de verdade tem ~20 eventos: os de enchimento dao o peso (idf) das palavras.
const enchimento = Array.from({ length: 17 }, (_, k) => ({
  id: `e${String(k + 4).padStart(2, '0')}`,
  cueIds: [`c${String(100 + k).padStart(4, '0')}`],
  t0: 200 + k * 30,
  resumo: `Conversa numero ${k} sobre o jantar da familia ${'abcdefghijklmnopq'[k]}lopes`,
  personagens: ['Mae'],
}))
const eventos = [
  { id: 'e01', cueIds: ['c0001', 'c0002'], t0: 10, resumo: 'Toshiro descobre a Espiriflor no hospital', personagens: ['Toshiro'] },
  { id: 'e02', cueIds: ['c0003'], t0: 60, resumo: 'Yomiko pede ajuda na investigacao dos assassinatos', personagens: ['Yomiko'] },
  { id: 'e03', cueIds: ['c0004', 'c0005'], t0: 120, resumo: 'A criatura ataca o beco e Toshiro foge carregando a garota', personagens: ['Toshiro'] },
  ...enchimento,
]
const falas = new Map([
  ['c0001', 'Essa flor esta falando comigo'],
  ['c0002', 'O hospital esta cheio de Espiriflores'],
  ['c0003', 'Preciso de voce na investigacao'],
  ['c0004', 'Corre! A criatura esta vindo'],
  ['c0005', 'Segura firme, eu te carrego'],
])
const frases = [
  { id: 'f01', texto: 'Mano, a criatura atacou no beco!', gancho: true },
  { id: 'f02', texto: 'O Toshiro descobre que as Espiriflores do hospital falam.', gancho: false },
  { id: 'f03', texto: 'Ai a Yomiko pede ajuda pra investigacao dos assassinatos.', gancho: false },
  { id: 'f04', texto: 'Só que tinha um problema!', gancho: false },
  { id: 'f05', texto: 'E ele foge carregando a garota enquanto a criatura ataca.', gancho: false },
]
const l = ligarLocal(frases, eventos, falas)
confere(l.get('f01')?.eventoId === 'e03', 'gancho pega o melhor evento, fora da ordem', l.get('f01'))
confere(l.get('f02')?.eventoId === 'e01', 'frase 2 -> e01', l.get('f02'))
confere(l.get('f03')?.eventoId === 'e02' && l.get('f03')?.cueDoMomento === 'c0003', 'frase 3 -> e02, a fala da investigacao', l.get('f03'))
confere(!l.has('f04'), 'frase sem palavra forte fica sem evento (nao chuta)')
confere(l.get('f05')?.eventoId === 'e03' && ['c0004', 'c0005'].includes(l.get('f05')?.cueDoMomento ?? ''), 'frase 5 -> e03, uma fala dele', l.get('f05'))
confere(ligarLocal(frases, [], falas).size === 0, 'sem eventos: nada')

const roteiro = {
  secoes: [
    { papel: 'gancho', frases: [{ id: 'f01', texto: frases[0]!.texto, eventoIds: [] as string[], cueDoMomento: null as string | null }] },
    {
      papel: 'desenvolvimento',
      frases: [
        { id: 'f02', texto: frases[1]!.texto, eventoIds: ['e02'], cueDoMomento: 'c0003' as string | null },
        { id: 'f03', texto: frases[2]!.texto, eventoIds: [] as string[], cueDoMomento: null as string | null },
      ],
    },
  ],
}
const cues = [...falas].map(([id, texto]) => ({ id, texto }))
const ligado = roteiroComLigacaoLocal(roteiro, eventos, cues)
confere(ligado.secoes[1]!.frases[0]!.eventoIds.join() === 'e02', 'a ligacao da IA fica como estava')
confere(ligado.secoes[1]!.frases[1]!.eventoIds.join() === 'e02', 'a frase sem evento ganha o local')
confere(roteiro.secoes[1]!.frases[1]!.eventoIds.length === 0, 'o roteiro de entrada nao muda (so em memoria)')
const todas = { secoes: [{ papel: 'gancho', frases: [{ id: 'f01', texto: 'x', eventoIds: ['e01'], cueDoMomento: null }] }] }
confere(roteiroComLigacaoLocal(todas, eventos, cues) === todas, 'tudo ligado: o mesmo objeto')

process.exitCode = falhas === 0 ? 0 : 1

/**
 * (2.22) O GRAO DE FILME: o mesmo quadro tem sempre o mesmo grao (o render em
 * pedacos paralelos nao pode ver grao diferente do preview), o salto cobre o
 * ladrilho, a intensidade fica presa, e o projeto antigo abre sem grao.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-grao.ts`.
 */
import { graoSchema, opacidadeDoGrao, saltoDoGrao } from '../../shared/grao.ts'
import { projectFileSchema } from '../../shared/project-file.ts'
import { renderPropsSchema } from '../../shared/contract.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}

const a = saltoDoGrao(120)
const b = saltoDoGrao(120)
ok('mesmo quadro, mesmo salto', a.x === b.x && a.y === b.y)
const saltos = Array.from({ length: 2000 }, (_, i) => saltoDoGrao(i))
ok('salto sempre entre 0 e 1', saltos.every((s) => s.x >= 0 && s.x < 1 && s.y >= 0 && s.y < 1))
const vizinhos = saltos.slice(1).filter((s, i) => Math.abs(s.x - saltos[i]!.x) < 0.01 && Math.abs(s.y - saltos[i]!.y) < 0.01).length
ok('quadro seguinte quase nunca repete o lugar (o grao ferve)', vizinhos < 5, `${vizinhos} parecidos`)
const media = saltos.reduce((m, s) => m + s.x, 0) / saltos.length
ok('salto espalhado pelo ladrilho', media > 0.45 && media < 0.55, media.toFixed(3))

ok('intensidade 0 = invisivel', opacidadeDoGrao(0) === 0)
ok('intensidade presa no maximo', opacidadeDoGrao(5) === opacidadeDoGrao(1))
ok('tamanho desconhecido cai no medio', graoSchema.parse({ intensidade: 0.3, tamanho: 'enorme' }).tamanho === 'medio')

// Projeto antigo (sem o campo) abre sem grao; props antigas tambem.
const antigo = projectFileSchema.safeParse({ version: 1, savedAt: '', audio: { path: 'a.mp3', rel: null, fileName: 'a.mp3' }, images: [], script: null, subtitle: null, plan: null, planOrigin: null, planEdited: false, transcript: null, captions: [], captionsEdited: false, captionsEnabled: true, captionY: 0.5, captionScale: 1, sfxEnabled: false })
ok('projeto antigo abre', antigo.success, antigo.success ? '' : antigo.error.issues[0]?.message)
ok('projeto antigo: sem grao', antigo.success && antigo.data.grao === null)
const comGrao = projectFileSchema.safeParse({ ...(antigo.success ? antigo.data : {}), grao: { intensidade: 0.4, tamanho: 'grosso' } })
ok('projeto com grao guarda o grao', comGrao.success && comGrao.data.grao?.tamanho === 'grosso')
ok('props do render aceitam grao', 'grao' in renderPropsSchema.shape)

console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)

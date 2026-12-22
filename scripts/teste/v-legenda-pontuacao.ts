/**
 * "Pontuação: só ? ! %" na legenda queimada (textoNaLegenda). Mexe só no que aparece:
 * o hifen/apostrofo dentro da palavra e o separador de numero ficam.
 */
import assert from 'node:assert/strict'
import { captionStyleSchema, textoNaLegenda } from '../../shared/contract'
import { projectFileSchema } from '../../shared/project-file'
import { padraoComAMudanca } from '../../src/store/padrao-da-legenda'

const casos: [string, string][] = [
  ['Mano,', 'Mano'],
  ['briga.', 'briga'],
  ['sorrindo...', 'sorrindo'],
  ['sorrindo…', 'sorrindo'],
  ['sério?!', 'sério?!'],
  ['100%', '100%'],
  ['"forte"', 'forte'],
  ['(dela)', 'dela'],
  ['—', ''],
  ['guarda-chuva,', 'guarda-chuva'],
  ["d'água", "d'água"],
  ['1,5', '1,5'],
  ['2.000.', '2.000'],
  ['mostrá-lo:', 'mostrá-lo'],
  ['ela-', 'ela'],
]
for (const [entra, sai] of casos) assert.equal(textoNaLegenda(entra, 'limpar'), sai, entra)
for (const [entra] of casos) assert.equal(textoNaLegenda(entra, 'manter'), entra)

// Projeto e preset antigos (sem o campo) abrem como antes.
assert.equal(captionStyleSchema.parse({}).pontuacao, undefined)
assert.equal(captionStyleSchema.parse({ pontuacao: 'xyz' }).pontuacao, 'manter')
// (2.30) Projeto sem o campo nao inventa um: quem abre usa a ultima que ele escolheu.
const campo = projectFileSchema.shape.captionPontuacao
assert.equal(campo.parse(undefined), undefined)
assert.equal(campo.parse('limpar'), 'limpar')

// (2.30) So o que ele mudou vira padrao: mexer na cor de um projeto antigo nao leva a pontuacao dele junto.
const estilo = (e: object): ReturnType<typeof captionStyleSchema.parse> => captionStyleSchema.parse(e)
const padrao = estilo({ pontuacao: 'limpar', color: '#FF0000' })
const antigo = estilo({ pontuacao: 'manter', color: '#00FF00' })
const mexeu = padraoComAMudanca(padrao, antigo, { ...antigo, color: '#0000FF' }, false)
assert.equal(mexeu.pontuacao, 'limpar')
assert.equal(mexeu.color, '#0000FF')
assert.equal(padraoComAMudanca(padrao, antigo, { ...antigo, pontuacao: 'limpar' }, false).pontuacao, 'limpar')
// Ctrl+Z de um estilo que nao era o padrao nao mexe no gosto dele; do que ERA, volta.
assert.equal(padraoComAMudanca(padrao, estilo({ color: '#123456' }), estilo({ color: '#00FF00' }), true).color, '#FF0000')
assert.equal(padraoComAMudanca(padrao, padrao, { ...padrao, color: '#00FF00' }, true).color, '#00FF00')
console.log('v-legenda-pontuacao ok')

/**
 * (2.31) O medidor de equilibrio: acusa arte demais, som demais, cena parada e
 * falta de respiro, e fica quieto num video normal.
 * npx tsx --tsconfig tsconfig.node.json scripts/teste/v-medidor.ts
 */
import { medir, type ParaMedir } from '../../shared/medidor'
import { equilibrioDo } from '../../shared/equilibrio'
import { novoMotion } from '../../shared/motion'
import { sobreposicaoSchema, trechoDeAudioSchema } from '../../shared/contract'

let falhas = 0
const confere = (ok: boolean, nome: string, extra: unknown = ''): void => {
  if (!ok) falhas++
  console.log(`${ok ? '  ok ' : 'FALHOU'} ${nome}${ok ? '' : ` ${JSON.stringify(extra)}`}`)
}
const cena = (start: number, end: number): ParaMedir['cenas'][number] => ({ imageIndex: 0, start, end, effect: 'zoom-in' }) as unknown as ParaMedir['cenas'][number]
const cenas = (ate: number, cada: number): ParaMedir['cenas'] => Array.from({ length: Math.ceil(ate / cada) }, (_, i) => cena(i * cada, Math.min(ate, (i + 1) * cada)))
/** Fala corrida, com um buraco em cada ponto pedido. */
const voz = (ate: number, pausas: readonly [number, number][] = []): { start: number; end: number }[] =>
  Array.from({ length: Math.floor(ate / 0.4) }, (_, i) => ({ start: i * 0.4, end: i * 0.4 + 0.35 })).filter((w) => !pausas.some(([a, b]) => w.end > a && w.start < b))
const som = (at: number, i = 0): ParaMedir['trilhas'][number] => trechoDeAudioSchema.parse({ id: `s${at}-${i}`, path: 'C:/s.mp3', fileName: 's.mp3', faixa: 0, at, durationSec: 0.6, inicioSec: 0, usarSec: null, gainDb: 0, fadeInSec: 0, fadeOutSec: 0 }) as ParaMedir['trilhas'][number]
const arte = (id: string, modelo: 'quadro' | 'pagina', at: number, dur: number, ems: number[] = []): ParaMedir['sobreposicoes'][number] =>
  sobreposicaoSchema.parse({
    id, path: '', fileName: id, tipo: 'motion', faixa: 0, at, durationSec: 3600, inicioSec: 0, usarSec: dur, motion: novoMotion(modelo),
    ...(modelo === 'quadro' ? { quadro: { item: 'a', em: 0.6 } } : { pagina: { uso: 'poderes', itens: ems.map((em, i) => ({ id: `${i}`, nome: 'x', em })) } }),
  }) as ParaMedir['sobreposicoes'][number]
const video = (p: Partial<ParaMedir>): ParaMedir => ({ duracao: 120, formato: 'long', cenas: cenas(p.duracao ?? 120, 3), imagens: [{ path: 'D:/a.mp4' }], sobreposicoes: [], trilhas: [], palavras: voz(p.duracao ?? 120), rosto: null, ...p })
const tipos = (p: Partial<ParaMedir>): string => medir(video(p)).avisos.map((a) => a.tipo).join(',')

confere(tipos({}) === '', 'video normal: quieto', medir(video({})).avisos)
confere(tipos({ formato: 'short', duracao: 70 }) === '', 'short normal: quieto')

// Arte: quadro + pagina curtos passam; emendados por muito tempo, nao.
confere(tipos({ sobreposicoes: [arte('q', 'quadro', 10, 2.4), arte('p', 'pagina', 12.4, 7, [1, 3, 5])] }) === '', 'quadro + pagina de 9 s passa')
confere(tipos({ sobreposicoes: [arte('q', 'quadro', 10, 2.4), arte('p', 'pagina', 12.4, 11, [1, 5, 9])] }) === 'arte', 'mais de 12 s so de arte, avisa')
confere(tipos({ sobreposicoes: [arte('p', 'pagina', 10, 7), arte('p2', 'pagina', 20, 7)] }) === '', 'com 3 s de anime no meio, passa')

// Som.
confere(tipos({ trilhas: Array.from({ length: 11 }, (_, i) => som(20 + i * 2.5)) }) === '', 'os 11 em 30 s do longo dele passam')
const muitos = medir(video({ trilhas: Array.from({ length: 40 }, (_, i) => som(20 + i * 1.5)) })).avisos
confere(muitos.length === 1 && muitos[0]!.tipo === 'som' && Math.abs(muitos[0]!.de - 20) < 1e-6, 'um aviso so para o trecho inteiro', muitos)
confere(medir(video({ trilhas: [som(10), som(10.1), som(10.2)] })).sons.length === 1, 'riser e estalo juntos sao uma batida')
confere(tipos({ trilhas: Array.from({ length: 40 }, (_, i) => som(20 + i * 1.5)), mudas: { video: [], audio: [0] } }) === '', 'faixa muda nao conta')

// Cena parada: so com ele falando, e so sem nada novo na tela.
const longa = [...cenas(30, 3), cena(30, 40), ...cenas(120, 3).filter((c) => c.start >= 42)]
confere(tipos({ cenas: longa }) === 'parado', '10 s na mesma cena enquanto fala', medir(video({ cenas: longa })).avisos)
confere(tipos({ cenas: longa, palavras: voz(120, [[30, 40]]) }) === '', 'a cena que fala sozinha nao e cena parada')
confere(tipos({ cenas: longa, sobreposicoes: [arte('p', 'pagina', 30, 9, [1, 3, 5])] }) === '', 'com a pagina se montando por cima, nao esta parado')
confere(tipos({ cenas: longa.map((c) => ({ ...c, rosto: 'cheio' as const })), rosto: { capa: 'C:/x.jpg' } as unknown as ParaMedir['rosto'] }) === '', 'ele falando para a camera segura sozinho')

// Respiro.
const semPausa = medir(video({ duracao: 300 })).avisos
confere(semPausa.length === 1 && semPausa[0]!.tipo === 'respiro', '5 min sem respiro, avisa uma vez', semPausa)
confere(tipos({ duracao: 280, palavras: voz(280, [[140, 144]]) }) === '' && medir(video({ duracao: 280, palavras: voz(280, [[140, 144]]) })).calmas.length === 1, 'uma pausa no meio resolve')
const musica = (id: string, at: number, inicioSec: number, usarSec: number): ParaMedir['trilhas'][number] => ({ ...som(at), id, path: 'C:/m.mp3', durationSec: 400, inicioSec, usarSec })
confere(tipos({ duracao: 280, trilhas: [musica('a', 0, 0, 140), musica('b', 142, 142, 138)] }) === '', 'a musica que para tambem e respiro')
confere(tipos({ duracao: 300, formato: 'short' }) === '', 'no curto nao se cobra respiro')

// O medidor de motion nao briga mais com o quadro seguido da pagina.
const e = equilibrioDo([{ id: 'q', tipo: 'motion', at: 10, dur: 2.4, motion: { modelo: 'quadro', titulo: 'q' } }, { id: 'p', tipo: 'motion', at: 12.4, dur: 7, motion: { modelo: 'pagina', titulo: 'p' } }], { duracao: 120, formato: 'long', comRosto: false })
confere(e.avisos.length === 0, 'quadro seguido da pagina e um conjunto', e.avisos)

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)

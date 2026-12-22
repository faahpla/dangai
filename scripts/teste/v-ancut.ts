/**
 * O ANCUT DENTRO DO DANGAI (20/11): as contas puras de shared/ancut.ts.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-ancut.ts`.
 *
 * O corte e o do proprio AnCut (o motor instalado); aqui so o que o Dangai
 * decide sozinho:
 * - o pedido que vai ao motor: "Só cortar" nao reconhece ninguem; "Cortar e
 *   reconhecer" soma por cima do que ja existe; B-roll e sempre so corte, com
 *   episodio 0 (o motor escolhe o numero) e o titulo/link de onde veio; as
 *   opcoes que faltam saem das configuracoes do AnCut, com os padroes dele;
 * - o evento que volta: etapa em portugues, o pronto com a pasta e as cenas,
 *   a pergunta do motor (anime nao achado, faltam fotos) vira uma pergunta com o que
 *   fazer -- nunca uma fila girando para sempre;
 * - o andamento geral nao volta para tras e chega a 1 no fim;
 * - o rotulo do item e o titulo do video baixado.
 *
 * Nada aqui roda o motor nem toca o disco.
 */
import {
  andamentoGeral,
  conflitoDoPedido,
  corrigirNomeLido,
  ETAPAS_DO_CORTE,
  eventoDoMotor,
  pedidoParaOMotor,
  rotuloDaEtapa,
  rotuloDoEpisodio,
  tituloDoArquivoBaixado,
  type PedidoDeCorte,
} from '../../shared/ancut.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}

console.log('o pedido ao motor')
const episodio: PedidoDeCorte = {
  video: 'D:\\Downloads\\[SubsPlease] Kusuriya no Hitorigoto - 30.mkv',
  anime: '  Kusuriya no Hitorigoto ',
  temporada: 2,
  episodio: 30,
  tipo: '',
  modo: 'cortar',
}
const so = pedidoParaOMotor(episodio, {}, 'D:\\Animes')
ok('so cortar: cutOnly, sem somar por cima', so['cutOnly'] === true && so['mergePrevious'] === false)
ok('o anime vai sem espaco sobrando', so['anime'] === 'Kusuriya no Hitorigoto')
ok('temporada e episodio do pedido', so['season'] === 2 && so['episode'] === 30)
ok('a saida e a pasta do anime (vazia = o motor decide)', so['outputDir'] === 'D:\\Animes' && so['outputFolder'] === '')
ok('so cortar nao abre o batismo nem a revisao por IA', so['discovery'] === false && so['aiReview'] === false)
const p = so['params'] as Record<string, number>
ok('sem configuracao: os padroes do AnCut', p['threshold'] === 0.8 && p['margin'] === 0.03 && p['minShots'] === 3 && p['padding'] === 0.25 && p['credit'] === 0.55)
ok('sem configuracao: pula capitulos, sem danbooru, anime, compat', so['skipChapters'] === true && so['useDanbooru'] === false && so['mediaKind'] === 'anime' && so['renderExportMode'] === 'compat')

const rec = pedidoParaOMotor({ ...episodio, modo: 'reconhecer' }, { default_threshold: 0.7, use_danbooru: true, pular_capitulos: false, media_kind: 'live', render_export_mode: 'intra' }, 'D:\\Animes')
ok('reconhecer: analisa e soma por cima do que ja existe', rec['cutOnly'] === false && rec['mergePrevious'] === true)
ok('as configuracoes do AnCut valem', (rec['params'] as Record<string, number>)['threshold'] === 0.7 && rec['useDanbooru'] === true && rec['skipChapters'] === false && rec['renderExportMode'] === 'intra')
ok('filme gravado pelo AnCut HUB (media_kind live) nao vale: o Dangai corta anime', rec['mediaKind'] === 'anime')
const lixo = pedidoParaOMotor(episodio, { default_threshold: Number.NaN, render_export_mode: 'qualquer' }, 'D:\\Animes')
ok('configuracao estragada volta ao padrao', (lixo['params'] as Record<string, number>)['threshold'] === 0.8 && lixo['renderExportMode'] === 'compat')
const tortos = pedidoParaOMotor({ ...episodio, temporada: 0, episodio: -3.7 }, {}, 'D:\\Animes')
ok('temporada no minimo 1, episodio no minimo 0', tortos['season'] === 1 && tortos['episode'] === 0)

const broll = pedidoParaOMotor(
  { ...episodio, tipo: 'BROLL', modo: 'reconhecer', temporada: 4, episodio: 12, titulo: 'Official Trailer', origem: 'https://youtu.be/x', pastaDoAnime: 'GTA 6' },
  {},
  'D:\\Animes',
)
ok('B-roll: sempre so corte, mesmo pedindo reconhecer', broll['cutOnly'] === true && broll['mergePrevious'] === false)
ok('B-roll: temporada 1, episodio 0 (o motor numera)', broll['season'] === 1 && broll['episode'] === 0 && broll['kind'] === 'BROLL')
ok('B-roll: titulo, link e pasta do anime', broll['titulo'] === 'Official Trailer' && broll['origem'] === 'https://youtu.be/x' && broll['outputFolder'] === 'GTA 6')

console.log('o evento do motor')
const etapa = eventoDoMotor({ type: 'stage', stage: 'cut_shots', fraction: 0.4, message: 'clipe 10/25' })
ok('etapa em portugues', etapa?.tipo === 'etapa' && etapa.rotulo === 'Cortando os clipes' && etapa.fracao === 0.4 && etapa.mensagem === 'clipe 10/25')
const semFracao = eventoDoMotor({ type: 'stage', stage: 'detect_shots' })
ok('etapa sem fracao = -1 (nao sabe quanto falta)', semFracao?.tipo === 'etapa' && semFracao.fracao === -1)
ok('etapa desconhecida (motor mais novo) vai como veio', rotuloDaEtapa('nova_etapa') === 'nova_etapa')
const pronto = eventoDoMotor({
  type: 'done',
  result: { episodeId: 42, episodeRoot: 'D:\\Animes\\Kusuriya\\S02E30', totalShots: 310, identifiedCharacters: ['Maomao', 7, 'Jinshi'], animeTitle: 'Kusuriya', season: 2, episode: 30 },
})
ok(
  'pronto: pasta, cenas e personagens (so os nomes)',
  pronto?.tipo === 'pronto' && pronto.episodioId === 42 && pronto.pasta === 'D:\\Animes\\Kusuriya\\S02E30' && pronto.cenas === 310 && pronto.personagens.join() === 'Maomao,Jinshi',
)
const prontoVazio = eventoDoMotor({ type: 'done' })
ok('pronto sem resultado nao quebra', prontoVazio?.tipo === 'pronto' && prontoVazio.cenas === 0 && prontoVazio.pasta === '')
const falhou = eventoDoMotor({ type: 'failed', message: 'ffmpeg saiu com 1' })
ok('falha com a mensagem do motor', falhou?.tipo === 'falhou' && falhou.mensagem === 'ffmpeg saiu com 1')
const falhouMudo = eventoDoMotor({ type: 'failed' })
ok('falha sem mensagem ainda diz algo', falhouMudo?.tipo === 'falhou' && falhouMudo.mensagem.length > 0)
ok('cancelado', eventoDoMotor({ type: 'cancelled' })?.tipo === 'cancelado')
const semAnime = eventoDoMotor({ type: 'needs-input', kind: 'anime-not-found' })
ok('anime nao achado vira pergunta (batizar na mao)', semAnime?.tipo === 'pergunta' && semAnime.motivo === 'anime-nao-achado' && semAnime.mensagem.includes('batize na mão'))
const semFotos = eventoDoMotor({ type: 'needs-input', kind: 'refs-missing' })
ok('faltam fotos vira pergunta, com a pasta das fotos', semFotos?.tipo === 'pergunta' && semFotos.motivo === 'sem-fotos')
const semFotosComPasta = eventoDoMotor({ type: 'needs-input', kind: 'refs-missing', refsDir: 'D:\\refs' })
ok('a pasta das fotos vai junto', semFotosComPasta?.tipo === 'pergunta' && semFotosComPasta.pastaDasFotos === 'D:\\refs')
ok('outra pergunta tambem vira pergunta', eventoDoMotor({ type: 'needs-input', kind: 'outra' })?.tipo === 'pergunta')
const vazio = eventoDoMotor({ type: 'discovery-ready' })
ok('batismo sem nada nao quebra', vazio?.tipo === 'batismo' && vazio.batismo.grupos.length === 0 && vazio.batismo.fotos.length === 0)
const bat = eventoDoMotor({
  type: 'discovery-ready',
  episodeRoot: 'D:\\Animes\\X\\S01E02',
  animeTitle: 'X',
  season: 1,
  episode: 2,
  totalFaces: 40,
  online: true,
  roster: ['Maomao', 'Jinshi', 7],
  cast: [{ name: 'Maomao', photo: 'refs/maomao.jpg' }, { name: '', photo: 'x' }],
  groups: [
    { key: 3, faces: 12, shots: 5, crops: ['c/1.jpg', 'c/2.jpg', 9], suggestedName: 'Maomao', suggestedSim: 0.8, known: true, candidates: [{ name: 'Maomao', sim: 0.8 }] },
    { key: 4, faces: 3, shots: 1, crops: [], suggestedName: '', suggestedSim: 0 },
    { key: 5, faces: 9, shots: 4, crops: ['c/3.jpg'], suggestedName: 'Jinshi', suggestedSim: 0.6, known: false, minor: false },
    'lixo',
  ],
})
ok('batismo: os dados do episodio', bat?.tipo === 'batismo' && bat.batismo.anime === 'X' && bat.batismo.episodio === 2 && bat.batismo.online && bat.batismo.rostos === 40)
ok('batismo: o elenco so com nomes', bat?.tipo === 'batismo' && bat.batismo.elenco.join() === 'Maomao,Jinshi' && bat.batismo.fotos.length === 1)
ok('batismo: tres grupos (o lixo fica de fora)', bat?.tipo === 'batismo' && bat.batismo.grupos.length === 3)
const g = bat?.tipo === 'batismo' ? bat.batismo.grupos : []
ok('grupo conhecido vem com o palpite', g[0]?.conhecido === true && g[0].palpites[0]?.nome === 'Maomao' && g[0].recortes.length === 2)
ok('motor velho sem minor: menos de 2 cenas e figurante', g[1]?.figurante === true && g[1].conhecido === false)
ok('minor false nao e figurante', g[2]?.figurante === false)

console.log('o modo batizar')
const batizar = pedidoParaOMotor({ ...episodio, modo: 'batizar' }, {}, 'D:\\Animes')
ok('batizar: abre o batismo, nao e so corte, nao soma por cima', batizar['discovery'] === true && batizar['cutOnly'] === false && batizar['mergePrevious'] === false)
const brollBatizar = pedidoParaOMotor({ ...episodio, modo: 'batizar', tipo: 'BROLL' }, {}, 'D:\\Animes')
ok('B-roll nunca batiza', brollBatizar['discovery'] === false && brollBatizar['cutOnly'] === true)
ok('batizar conta as etapas do reconhecimento', andamentoGeral('analyze_shots', 0.5, 'batizar') > 0)
ok('log e tempos ficam de fora', eventoDoMotor({ type: 'log', message: 'x' }) === null && eventoDoMotor({ type: 'timings' }) === null)
ok('lixo nao quebra', eventoDoMotor(null) === null && eventoDoMotor('texto') === null && eventoDoMotor(3) === null)

console.log('o andamento geral')
for (const modo of ['cortar', 'reconhecer', 'batizar'] as const) {
  const conta = ETAPAS_DO_CORTE.filter((e) => modo === 'reconhecer' || e.soCorte)
  const pontos: number[] = []
  for (const e of conta) for (const f of [0, 0.5, 1]) pontos.push(andamentoGeral(e.id, f, modo))
  const sobe = pontos.every((v, i) => i === 0 || v >= pontos[i - 1]! - 1e-9)
  ok(`${modo}: nunca volta para tras`, sobe, pontos.map((v) => v.toFixed(2)).join(' '))
  ok(`${modo}: comeca em 0 e chega a 1`, pontos[0] === 0 && Math.abs(pontos[pontos.length - 1]! - 1) < 1e-9)
}
ok('so cortar: a etapa de reconhecer nao conta', andamentoGeral('analyze_shots', 0.5, 'cortar') === 0)
ok('fracao desconhecida conta como metade', andamentoGeral('detect_shots', -1, 'cortar') === andamentoGeral('detect_shots', 0.5, 'cortar'))
ok('fracao fora de 0..1 fica dentro', andamentoGeral('cut_shots', 7, 'cortar') === andamentoGeral('cut_shots', 1, 'cortar'))
ok('etapa desconhecida = 0', andamentoGeral('nova', 0.5, 'cortar') === 0)

console.log('os rotulos')
ok('episodio: S02E30', rotuloDoEpisodio({ tipo: '', temporada: 2, episodio: 30 }) === 'S02E30')
ok('episodio torto nao sai negativo', rotuloDoEpisodio({ tipo: '', temporada: 1, episodio: -2 }) === 'S01E00')
ok('B-roll com titulo', rotuloDoEpisodio({ tipo: 'BROLL', temporada: 1, episodio: 0, titulo: 'Teaser' }) === 'B-roll · Teaser')
ok('B-roll sem titulo', rotuloDoEpisodio({ tipo: 'BROLL', temporada: 1, episodio: 0 }) === 'B-roll')
ok('video baixado: sem o [codigo] e a extensao', tituloDoArquivoBaixado('D:\\Animes\\GTA 6\\Baixados\\Official Trailer [abc123def45].mp4') === 'Official Trailer')
ok('video baixado sem codigo: so tira a extensao', tituloDoArquivoBaixado('/tmp/Gameplay.webm') === 'Gameplay')

console.log('o nome lido pelo motor antigo (episodio de 4 digitos, 25/11)')
const lido = (anime: string, episodio = 1) => corrigirNomeLido({ anime, temporada: 1, episodio, tipo: '' })
const op = lido('One Piece - 1053 - Sanji’s Mutation – The Two Arms in Crisis!')
ok('"One Piece - 1053 - Titulo" vira One Piece, ep. 1053', op.anime === 'One Piece' && op.episodio === 1053, JSON.stringify(op))
const op925 = lido('One Piece - 0925 - Dashing! The Righteous Soba Mask!')
ok('zero na frente: 0925 vira 925', op925.anime === 'One Piece' && op925.episodio === 925, JSON.stringify(op925))
ok('sem titulo depois: "One Piece - 1178"', lido('One Piece - 1178').episodio === 1178)
ok('motor novo (ja leu o numero): nao mexe', lido('One Piece', 1053).anime === 'One Piece')
ok('ano nao e episodio', lido('Your Name - 2016').anime === 'Your Name - 2016')
ok('nome comum fica igual', lido('Chainsaw Man').anime === 'Chainsaw Man')
ok('B-roll fica igual', corrigirNomeLido({ anime: 'GTA - 1234', temporada: 1, episodio: 1, tipo: 'BROLL' }).anime === 'GTA - 1234')

console.log('o episodio pelo caminho do arquivo (2.30: o E06 virava S01E01)')
const pelo = (video: string, anime: string, temporada = 1, episodio = 1) => corrigirNomeLido({ anime, temporada, episodio, tipo: '' }, video)
const eh = (r: { anime: string; temporada: number; episodio: number; semNumero?: boolean }, a: string, t: number, e: number, sem = false) =>
  r.anime === a && r.temporada === t && r.episodio === e && (r.semNumero === true) === sem
const casos: [string, ReturnType<typeof pelo>, string, number, number, boolean?][] = [
  ['o do Faah: "Jujutsu Kaisen - E06"', pelo('D:\\Episódios\\Jujutsu Kaisen\\Season 1\\Jujutsu Kaisen - E06.mkv', 'Jujutsu Kaisen - E06'), 'Jujutsu Kaisen', 1, 6],
  ['"E06" sem traco, na pasta Season 2', pelo('D:\\E\\Jujutsu Kaisen\\Season 2\\Jujutsu Kaisen E06.mkv', 'Jujutsu Kaisen E06'), 'Jujutsu Kaisen', 2, 6],
  ['so "E06" na pasta do anime', pelo('D:\\E\\Jujutsu Kaisen\\Season 1\\E06.mkv', 'E06'), 'Jujutsu Kaisen', 1, 6],
  ['so "06" na pasta do anime', pelo('D:\\E\\JJK\\Temporada 2\\06.mkv', '06'), 'JJK', 2, 6],
  ['"06 - Titulo"', pelo('D:\\E\\JJK\\06 - Titulo.mkv', '06 - Titulo'), 'JJK', 1, 6],
  ['"Anime 06"', pelo('D:\\E\\Jujutsu Kaisen 06.mkv', 'Jujutsu Kaisen 06'), 'Jujutsu Kaisen', 1, 6],
  ['pontos: "Jujutsu.Kaisen.E06.1080p"', pelo('D:\\E\\Jujutsu.Kaisen.E06.1080p.mkv', 'Jujutsu Kaisen E06'), 'Jujutsu Kaisen', 1, 6],
  ['"E06v2 - Titulo"', pelo('D:\\E\\Eighty Six - E06v2 - Titulo.mkv', 'Eighty Six - E06v2 - Titulo'), 'Eighty Six', 1, 6],
  ['"(Season 3) - E12"', pelo('D:\\E\\Black Clover (Season 3) - E12.mkv', 'Black Clover (', 3), 'Black Clover', 3, 12],
  ['o motor ja leu: so a temporada da pasta entra', pelo('D:\\E\\JJK\\Season 2\\Jujutsu Kaisen - 06.mkv', 'Jujutsu Kaisen', 1, 6), 'Jujutsu Kaisen', 2, 6],
  ['S01 no nome manda na pasta', pelo('D:\\E\\JJK\\Season 2\\Jujutsu Kaisen S01E06.mkv', 'Jujutsu Kaisen', 1, 6), 'Jujutsu Kaisen', 1, 6],
  ['episodio 1 de verdade nao vira duvida', pelo('D:\\E\\Jujutsu Kaisen S01E01.mkv', 'Jujutsu Kaisen'), 'Jujutsu Kaisen', 1, 1],
  ['"- 01 (1080p)" tambem nao', pelo('D:\\E\\[SubsPlease] Jujutsu Kaisen - 01 (1080p) [AB12].mkv', 'Jujutsu Kaisen'), 'Jujutsu Kaisen', 1, 1],
  ['sem numero nenhum: pede para conferir', pelo('D:\\E\\Jujutsu Kaisen.mkv', 'Jujutsu Kaisen'), 'Jujutsu Kaisen', 1, 1, true],
  ['o 5.1 do audio nao e o episodio 1', pelo('D:\\E\\Jujutsu Kaisen S1 AAC 5.1.mkv', 'Jujutsu Kaisen'), 'Jujutsu Kaisen', 1, 1, true],
  ['nome com numero fica: Mob Psycho 100', pelo('D:\\E\\Mob Psycho 100.mkv', 'Mob Psycho 100'), 'Mob Psycho 100', 1, 1, true],
  ['Edgerunners nao e "E"', pelo('D:\\E\\Cyberpunk Edgerunners S01E02.mkv', 'Cyberpunk Edgerunners', 1, 2), 'Cyberpunk Edgerunners', 1, 2],
]
for (const [nome, r, a, t, e, sem] of casos) ok(nome, eh(r, a, t, e, sem), JSON.stringify(r))

console.log('um episodio nao apaga outro')
const ped = (video: string, episodio: number, mais: object = {}) => ({ video, anime: 'JJK', temporada: 1, episodio, tipo: '' as const, modo: 'cortar' as const, ...mais })
const a4 = ped('D:\\JJK - E04.mkv', 1)
const a5 = ped('D:\\JJK - E05.mkv', 1)
ok('dois da fila no mesmo lugar', conflitoDoPedido(a4, [{ nome: 'E05', pedido: a5 }], null)?.tipo === 'fila')
ok('lugares diferentes: livre', conflitoDoPedido(a4, [{ nome: 'E05', pedido: ped('D:\\JJK - E05.mkv', 5) }], null) === null)
ok('ja cortado de outro arquivo', conflitoDoPedido(a5, [], { pasta: 'x', origem: 'D:\\JJK - E04.mkv' })?.tipo === 'cortado')
ok('ja cortado sem saber de onde: tambem pergunta', conflitoDoPedido(a5, [], { pasta: 'x', origem: null })?.tipo === 'cortado')
ok('o mesmo arquivo (mudou de pasta): corta de novo sem perguntar', conflitoDoPedido(a5, [], { pasta: 'x', origem: 'E:\\outra\\JJK - E05.mkv' }) === null)
ok('ele mandou trocar', conflitoDoPedido({ ...a5, porCima: true }, [], { pasta: 'x', origem: 'D:\\JJK - E04.mkv' }) === null)
ok('B-roll nunca esbarra', conflitoDoPedido({ ...a4, tipo: 'BROLL' }, [{ nome: 'E05', pedido: a5 }], { pasta: 'x', origem: null }) === null)

console.log(falhas ? `\n${falhas} FALHA(S)` : '\ntudo ok')
process.exit(falhas ? 1 : 0)

import { cameraDosPontos } from '../../../shared/camera'
import type { CameraFrame } from '../../../shared/contract'
import { CURVA_DO_NUCLEO, CURVAS } from '../../../shared/passos'
import { aplicarSons, type LoteDeSons } from './trilhas'
/**
 * [claude] AS FERRAMENTAS DO MCP DO DANGAI (17/11) e o que aplica um lote de mudancas.
 *
 * O Levi: "tem como vc criar algo, um mcp, pra vc editar mais rapido?". Antes, o
 * Claude fechava o Dangai, mexia no .dangai, reabria e clicava por coordenada (um
 * clique errado apagou um bloco). Agora o Claude pede, o modulo aplica no projeto
 * aberto, valida com o mesmo esquema do Dangai, grava e o Dangai reabre sozinho.
 *
 * Tudo aqui e puro (sem fs, sem Electron): o main mede o que precisa medir (a
 * duracao de um som, o tamanho de uma imagem) e passa pronto.
 */

export const EFEITOS = ['nenhum', 'zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'pan-up', 'pan-down'] as const

export type Efeito = (typeof EFEITOS)[number]
export { cameraDosPontos, CURVAS }

export interface DefinicaoDeFerramenta {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

const DUCKING: Record<string, unknown> = {
  description: 'Ducking pela voz: true (6 dB), false/"desligar", ou {abaixoDb, ataqueSec, soltaSec, pausaMinSec}.',
  anyOf: [
    { type: 'boolean' },
    { type: 'string', enum: ['desligar'] },
    { type: 'object', properties: { abaixoDb: { type: 'number' }, ataqueSec: { type: 'number' }, soltaSec: { type: 'number' }, pausaMinSec: { type: 'number' } } },
  ],
}

const num = (description: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ type: 'number', description, ...extra })
const str = (description: string): Record<string, unknown> => ({ type: 'string', description })
/** Um ponto do video: segundos, ou as palavras que ele diz ali (shared/onde.ts). */
const quando = (description: string): Record<string, unknown> => ({ type: ['number', 'string'], description })

export const FERRAMENTAS: DefinicaoDeFerramenta[] = [
  {
    name: 'estado',
    description: 'O que esta aberto no Dangai agora: o projeto (caminho), a duracao, quantas cenas, sons e imagens por cima.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'listar_cenas',
    description:
      'As cenas (blocos) do projeto aberto, numeradas de 1: tempo na timeline, a FALA que toca nela, clipe, ponto de entrada no clipe (s), enquadramento horizontal (focoX 0-1), efeito, camera livre, grid e zoom fixo. ' +
      'Clipes relativos a "pasta" (mande o relativo de volta no editar); campo que falta = o valor de "padrao". Peca so o trecho que precisa (de/ate).',
    inputSchema: {
      type: 'object',
      properties: { de: num('Primeira cena (1 = a primeira). Padrao: 1.'), ate: num('Ultima cena. Padrao: a ultima.') },
    },
  },
  {
    name: 'ver_cenas',
    description:
      'IMAGEM das cenas como o Dangai mostra no video vertical 9:16 (o recorte pelo focoX ou pela camera, com o zoom do efeito): o 1o e o ultimo quadro de cada cena. Use para conferir enquadramento, rosto cortado, borrao no comeco.',
    inputSchema: {
      type: 'object',
      properties: {
        cenas: { type: 'array', items: { type: 'number' }, description: 'Numeros das cenas (1 = a primeira). Vazio = todas.' },
      },
    },
  },
  {
    name: 'ver_clipe',
    description:
      'IMAGEM de um clipe inteiro (8 quadros ao longo dele) no recorte 9:16 de um focoX: para escolher o melhor momento (entrada) e o enquadramento antes de editar.',
    inputSchema: {
      type: 'object',
      properties: { caminho: str('Caminho do mp4 do clipe.'), focoX: num('Enquadramento horizontal 0-1 (0,5 = centro).') },
      required: ['caminho'],
    },
  },
  {
    name: 'ver_varios',
    description:
      'IMAGEM com o quadro INTEIRO (16:9) de varios clipes lado a lado (ate 48), numerados na ordem da lista: para escolher por EXPRESSAO ou ACAO ' +
      'entre muitos candidatos (ex.: "ele odeia" = a cara mais brava entre as cenas do personagem; "empurrado" = o empurrao). ' +
      'Os caminhos vem do buscar_na_biblioteca. momento 0-1 = onde em cada clipe (0,5 = o meio).',
    inputSchema: {
      type: 'object',
      properties: {
        caminhos: { type: 'array', items: { type: 'string' }, description: 'Os mp4 dos clipes.' },
        momento: num('Onde em cada clipe, 0-1 (padrao 0,5).'),
      },
      required: ['caminhos'],
    },
  },
  {
    name: 'editar',
    description:
      'Aplica um LOTE de mudancas no projeto aberto, valida, grava e reabre o projeto no Dangai (o recorte das cenas e refeito). Junte tudo num pedido so. Desfaz com "desfazer".',
    inputSchema: {
      type: 'object',
      properties: {
        cenas: {
          type: 'array',
          description: 'Mudancas por cena.',
          items: {
            type: 'object',
            properties: {
              cena: num('Numero da cena (1 = a primeira).'),
              clipe: str('Trocar o clipe: caminho do mp4.'),
              entrada: num('Ponto de entrada no clipe, em segundos.'),
              focoX: num('Enquadramento horizontal 0-1 (0 = esquerda, 1 = direita).'),
              efeito: { type: 'string', enum: [...EFEITOS], description: 'Movimento da cena.' },
              intensidade: num('Intensidade do movimento (0,02-0,2; padrao 0,1).'),
              zoomFixo: num('Zoom fixo do bloco (1 = sem; 1,3 = 30% mais perto).'),
              origemDoZoom: { type: 'object', properties: { x: num('0-1'), y: num('0-1') }, description: 'De onde o zoom fixo parte (0,0 = canto de cima a esquerda).' },
              camera: {
                description:
                  'CAMERA LIVRE: o caminho do enquadramento, em pontos onde o ASSUNTO esta no quadro 16:9 original ' +
                  '{pontos:[{t:0, cx:0.2}, {t:1, cx:0.7}]} (t = fracao da cena 0-1; cx/cy = centro do que mostrar, 0 = esquerda/topo, 1 = direita/base; zoom 1-3). ' +
                  'Pontos no meio (0<t<1) seguem quem anda. Fora do alcance, a janela para na borda (sem tarja preta). "desligar" volta ao focoX + efeito.',
                anyOf: [
                  { type: 'string', enum: ['desligar'] },
                  {
                    type: 'object',
                    properties: {
                      pontos: {
                        type: 'array',
                        items: { type: 'object', properties: { t: num('0-1'), cx: num('0-1'), cy: num('0-1 (padrao 0,5)'), zoom: num('1-3 (padrao 1)') }, required: ['t', 'cx'] },
                      },
                    },
                    required: ['pontos'],
                  },
                ],
              },
              curva: {
                type: 'string',
                enum: [...CURVAS],
                description: 'O RITMO do movimento (o grafico): constante, suave (acelera e freia), acelera, freia, chega-rapido (o pan do Levi: chega rapido e assenta).',
              },
              curvaPontos: { type: 'array', items: { type: 'number' }, description: 'O grafico desenhado: [x1, y1, x2, y2] do cubic-bezier, tudo 0-1.' },
              grid: {
                description: 'Tela dividida: a metade de baixo ({clipe, entrada, focoX}) ou "desligar".',
                anyOf: [
                  { type: 'string', enum: ['desligar'] },
                  { type: 'object', properties: { clipe: str('mp4 da metade de baixo'), entrada: num('s'), focoX: num('0-1') }, required: ['clipe'] },
                ],
              },
            },
            required: ['cena'],
          },
        },
        sons: {
          type: 'object',
          description:
            'Musica e SFX. Ordem: remover, editar, dividir, adicionar. Musica entra na pancada com inicioSec; SFX longo entra cortado com usarSec + fadeOutSec. ' +
            'Faixa com dinamica longa (parte baixa e parte alta): dividir em duas com ganhos diferentes.',
          properties: {
            adicionar: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  arquivo: str('Caminho do som.'),
                  em: quando('Instante no video (s, ou a fala).'),
                  ganhoDb: num('Volume em dB (0 = original).'),
                  faixa: { type: ['number', 'string'], description: 'Faixa de audio: "A3" (como o listar_faixas mostra) ou 2 (0 = A1). Padrao: a primeira livre a partir da A2.' },
                  inicioSec: num('De que ponto do ARQUIVO comeca (s). Padrao 0.'),
                  usarSec: num('Quanto toca (s). Padrao: ate o fim do arquivo.'),
                  fadeInSec: num('Fade de entrada (s).'),
                  fadeOutSec: num('Fade de saida (s).'),
                  ducking: DUCKING,
                },
                required: ['arquivo', 'em'],
              },
            },
            remover: { type: 'array', items: { type: 'string' }, description: 'ids dos sons (listar_faixas).' },
            editar: {
              type: 'array',
              description: 'Mudar um som que ja esta no projeto (id do listar_faixas).',
              items: {
                type: 'object',
                properties: {
                  id: str('id do som.'),
                  arquivo: str('Trocar o arquivo (a musica nova no mesmo lugar).'),
                  em: quando('Mover: instante no video (s, ou a fala).'),
                  faixa: { type: ['number', 'string'], description: 'Mover para a faixa: "A3" ou 2 (0 = A1).' },
                  inicioSec: num('De que ponto do arquivo comeca (s).'),
                  usarSec: { anyOf: [{ type: 'number' }, { type: 'null' }], description: 'Quanto toca (s); null = ate o fim do arquivo.' },
                  ganhoDb: num('Volume em dB.'),
                  fadeInSec: num('Fade de entrada (s).'),
                  fadeOutSec: num('Fade de saida (s).'),
                  ducking: DUCKING,
                },
                required: ['id'],
              },
            },
            dividir: {
              type: 'array',
              description: 'Partir um som em dois no instante "em" do video (a 2a parte continua o arquivo, sem fade no corte), cada parte com o seu ganho.',
              items: {
                type: 'object',
                properties: { id: str('id do som.'), em: quando('Instante no video (s, ou a fala).'), ganhoDbAntes: num('Ganho da 1a parte (dB).'), ganhoDbDepois: num('Ganho da 2a parte (dB).') },
                required: ['id', 'em'],
              },
            },
          },
        },
        imagens: {
          type: 'object',
          description: 'Imagens/videos por cima do video (ex.: uma seta).',
          properties: {
            adicionar: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  arquivo: str('Caminho do PNG/mp4/mov.'),
                  em: quando('Instante (s, ou a fala).'),
                  duracao: num('Quanto tempo fica (s).'),
                  x: num('Deslocamento horizontal em % do quadro (0 = centro).'),
                  y: num('Deslocamento vertical em % do quadro (0 = centro).'),
                  escala: num('Tamanho (1 = o arquivo inteiro cabendo no quadro).'),
                  rotacao: num('Giro em graus (-180 a 180).'),
                },
                required: ['arquivo', 'em', 'duracao'],
              },
            },
            remover: { type: 'array', items: { type: 'string' }, description: 'ids das imagens (listar_faixas).' },
          },
        },
        legenda: { type: 'object', description: 'Campos de estilo da legenda (captionFont, captionColor, captionScale, captionY...) copiados para o projeto.' },
        textos: {
          type: 'object',
          description: 'Titulo, descricao e hashtags da postagem (os da barra de render). Escreva voce mesmo, sem gastar a IA do Dangai.',
          properties: {
            titulos: { type: 'array', items: { type: 'string' }, description: 'Opcoes de titulo (a 1a e a principal).' },
            descricao: str('Descricao do video.'),
            hashtags: { type: 'array', items: { type: 'string' }, description: 'Hashtags, com ou sem #.' },
          },
        },
      },
    },
  },
  {
    name: 'conferir',
    description:
      'O CHECKLIST da skill dangai-edicao sobre o projeto aberto (so le, ~20-30 s): devolve os problemas POR CENA, com numero. ' +
      'Clipe repetido fora do gancho; congelamento (entrada + duracao > clipe - 0,1 s, nas duas metades do grid); close em tela cheia sem grid ' +
      '(detector de rosto do app, na janela 9:16); grid com o mesmo personagem em cima e embaixo (nomes da Biblioteca); cenas vizinhas parecidas ' +
      '(o vizinhas.py); cena >= 1,4 s com pouco movimento; gancho (cortes por segundo, cena > 1,2 s); seta sem Ping no mesmo instante; ' +
      'musica trocando mais de 2 vezes; SFX/musica fora da faixa de volume em relacao a voz do video (-14 LUFS). ' +
      'ERRO = regra que o Levi ja cobrou; aviso = olhe com ver_cenas. Rode ANTES de entregar e depois de cada lote grande.',
    inputSchema: {
      type: 'object',
      properties: {
        pular: {
          type: 'array',
          items: { type: 'string', enum: ['rostos', 'movimento', 'vizinhas', 'volume', 'personagens'] },
          description: 'Medidas para pular (mais rapido).',
        },
        detalhes: { type: 'boolean', description: 'Devolve tambem as medidas de cada cena (duracao, movimento, rosto, vizinha) e de cada trilha (LUFS, efetivo).' },
      },
    },
  },
  {
    name: 'dividir_cena',
    description:
      'Divide UMA cena em duas (a cena parada e longa que vira duas, cortando numa palavra). em = o instante no video (s) ou a PALAVRA ' +
      'onde a 2a parte comeca (ocorrencia: qual vez dela na cena). Sem clipe: a 2a parte continua o mesmo clipe de onde parou (o C da timeline); ' +
      'com clipe: a 2a parte ja entra com outro plano (entrada, focoX). A camera livre e partida no corte e a aba Cenas da Biblioteca divide junto. ' +
      'Valida, grava e reabre; as cenas depois andam uma. Desfaz com "desfazer".',
    inputSchema: {
      type: 'object',
      properties: {
        cena: num('Numero da cena (1 = a primeira).'),
        em: { anyOf: [{ type: 'number' }, { type: 'string' }], description: 'Instante no video (s) dentro da cena, ou a palavra onde a 2a parte comeca.' },
        ocorrencia: num('Com palavra: qual vez dela dentro da cena (padrao 1).'),
        clipe: str('A 2a parte com outro clipe (mp4).'),
        entrada: num('Entrada da 2a parte no clipe (s). Padrao: continua de onde a 1a parou (ou 0 com clipe novo).'),
        focoX: num('Enquadramento da 2a parte, 0-1.'),
      },
      required: ['cena', 'em'],
    },
  },
  {
    name: 'mescla',
    description:
      'As funcoes do Long Form, pelas mesmas acoes dos botoes do Dangai (2.31): "simples quando conta, editado quando explica, silencio quando pesa". ' +
      'Mande TODOS os passos numa lista; "em" = segundos no video ou as PALAVRAS que ele diz ali (vez = qual ocorrencia). Tipos: ' +
      'texto {em, jeito: gigante (1 palavra/numero) | brilho (frase que explica) | preto (frase que pesa) | maquina (momento triste), texto?}; ' +
      'parar-musica {em, ate?} (sem ate: ate a frase acabar); voltar-musica {em}; ' +
      'quadro {titulo, itens: [{nome, em?}], abertura?, comSom?} (acha na fala onde cada item da lista entra); ' +
      'pagina {em, uso: poderes (1-6 itens) | ligacao (1-3, com elo) | conta (2-6, itens "+300", "x2", "=1200"), nome, itens: [{nome, elo?}], cor?, comSom?}; ' +
      'spoiler {em, capitulo?, ate?} (o video vira manga com o ALERTA DE SPOILER; use quando o assunto passa do anime; ate: o selo fica no canto ate la); ' +
      'cena-fala {em, ver?, de?, ate?, escrever?, textos?: [traducao de cada fala do trecho], musica: para | baixa} (o anime fala no fim do bloco; ver: true so lista as falas; empurra o resto do video). ' +
      'A resposta diz onde cada um caiu e o equilibrio do video (avisos de som demais, arte demais, cena parada, sem respiro). Lista vazia: so mede. Desfaz a lista inteira com "desfazer".',
    inputSchema: {
      type: 'object',
      properties: { passos: { type: 'array', items: { type: 'object' }, description: 'Os passos, cada um com "tipo".' } },
      required: ['passos'],
    },
  },
  {
    name: 'passos',
    description:
      'EDITA O PROJETO ABERTO sem reabrir, pelas acoes do proprio editor: a lista inteira e um Ctrl+Z so, e se um passo falha NADA muda (o erro diz qual). Mande tudo numa lista. ' +
      'PONTO DO VIDEO (em, ate, para, bate, palavra, comecouEm) = segundos ou a fala: "espada", "espada#2" (2a vez), "espada@30" (a 1a de 30 s em diante), "fim:espada", "cena:5", "cena:5:fim", "video:fim", e com conta: "espada-0.24". ' +
      '"cena" = o numero do listar_cenas ANTES do pedido (continua valendo depois de juntar/dividir), ou "em" = um ponto dentro dela, ou "cenas": [2, 5] = o mesmo em cada uma. Tipos: ' +
      'cena {cena|em, clipe?, entrada?, comecouEm? (o ponto do video em que o ARQUIVO comecou: clipes do mesmo desenho emendam), velocidade 0.25-4, focoX, focoY, efeito, intensidade 0.02-0.2, zoom 1-4, zoomEm {x,y}, camera {pontos}|"desligar", parallax true|false|{direcao: aproximar|afastar|esquerda|direita|cima|baixo, forca 0-1} (imagem parada com profundidade: o personagem se descola do fundo; clipe congela na entrada; manda no lugar do efeito), curva, espelhar, giro; ' +
      'na tela dividida: clipeB, entradaB, focoXB, focoYB, efeitoB ("segue" = igual ao de cima), intensidadeB, zoomB, cameraB, parallaxB, trocarMetades: true}; ' +
      'transicao {cena|em|"todas"|"fim", transicao: cut|crossfade|zoom-in|zoom-out|glitch|papel|light|pan-left|pan-right|pan-up|pan-down|slide-left|slide-right, quadros? ou segundos?, intensidade? 0-1, borrao? 0-1, cor?, som? (false = sem o som que o Pan poe)}; ' +
      'juntar {cena|em, com: anterior|proxima} (a cena sai e a vizinha fica com o tempo); mover-corte {cena, para} (onde a cena comeca); dividir {em}; ' +
      'imagem {arquivo ou id, em, ate|duracao, faixa? "V2", x, y (% da tela), escala, rotacao, opacidade, fadeEntrada, fadeSaida, efeito, intensidade, curva, preencher, espelhar, semLegenda, cartao {cantos, sombra, inclinar, tombar, flutuar, entrada: subir|girar|aproximar|nenhuma, sair, fundo} (o padrao inclina -9, tomba 5, sai e escurece o fundo 0,4: mande 0/false para o cartao reto)|false, entra/sai (transicao), video: inicio, velocidade}; ' +
      'ajuste {id?, em, ate|duracao, flash: true (o clarao da abertura), forca 0-1, cor {exposicao -3..3, contraste, saturacao, temperatura...}, acabamento {vinheta, brilho, aberracao, tremor, luz, barras}, fadeEntrada, fadeSaida}; ' +
      'som {arquivo ou id, bate (a PANCADA cai ali, pulando o silencio do comeco do arquivo) | em, ate|duracao, inicio, volume (dB), faixa? "A3", fadeEntrada, fadeSaida} (a resposta diz se cobre a voz); tirar {ids}; ' +
      'palavra {palavra, comeca?, termina?} (corrige o tempo dela: legenda e corte vao junto); ' +
      'marcar {trecho (numero da ferramenta "palavras"), cenas: [{arquivo, palavra? (onde entra; a 1a entra com o trecho), junto? (divide a tela com a anterior, embaixo), + os campos do passo cena}]} e depois montar {} (os dois no MESMO pedido; dali em diante "cena" conta as novas); ' +
      'tela {em, ate, lugar} (o rosto dele: cheio|baixo|cima|nenhum|janela...); video {legendas?, grao: false, marca: false, titulos?, descricao?, hashtags?}. ' +
      'encaixar: true acerta sozinho a entrada do clipe que nao cobre a cena e a transicao. A resposta traz os AVISOS (clipe sem sobra, som que cobre a voz, clipe repetido) e o equilibrio.',
    inputSchema: {
      type: 'object',
      properties: {
        passos: { type: 'array', items: { type: 'object' }, description: 'Os passos, na ordem, cada um com "tipo".' },
        encaixar: { type: 'boolean', description: 'Acerta a entrada dos clipes sem sobra (padrao false: so avisa).' },
      },
      required: ['passos'],
    },
  },
  {
    name: 'ver_previa',
    description:
      'VE O VIDEO DE VERDADE: os quadros finais, desenhados como no MP4 (legenda, transicao, cartao, motion, cor). Nao mexe na agulha nem na tela dele. ' +
      '"em": pontos do video (segundos ou a fala, como no "passos"); "cenas": o meio de cada uma, ou "todas". "seguidos": 8 mostra 8 quadros em volta de cada ponto (conferir uma emenda: em "cena:5"). ' +
      'tamanho: folha (12 por imagem, o normal), grande (3 por imagem) ou inteiro (1 por imagem, para julgar arte). Ate 60 quadros por pedido; recusa durante um render.',
    inputSchema: {
      type: 'object',
      properties: {
        em: { description: 'Um ponto ou uma lista: 12.5, "espada", "cena:5", "video:fim-0.1".', anyOf: [{ type: 'number' }, { type: 'string' }, { type: 'array', items: { type: ['number', 'string'] } }] },
        cenas: { description: 'Os numeros das cenas, ou "todas".', anyOf: [{ type: 'array', items: { type: 'number' } }, { type: 'string' }] },
        seguidos: num('Quadros seguidos em volta de cada ponto (padrao 1).'),
        passo: num('Nos seguidos, de quantos em quantos quadros (padrao 1).'),
        tamanho: { type: 'string', enum: ['folha', 'grande', 'inteiro'] },
      },
    },
  },
  {
    name: 'pecas',
    description:
      'AS PECAS para animar: a cena parada ("placa"), o personagem recortado (webp transparente, "caixa" = onde ele fica na placa, em fracao; "toca" = os lados que o quadro corta: c cima, b baixo, e esquerda, d direita) e o "contorno"; com fundo: true, a cena SEM ele, com o buraco tapado (so para o que aparece em volta: nao mostre o fundo inteiro sozinho sem olhar). ' +
      'De uma "cena" (no ponto "em", padrao o meio) ou de um "arquivo" (clipe no "instante", print, arte). ' +
      'seguir {naTela: {x, y}} (so em cena com clipe): o caminho daquele ponto quadro a quadro, de "em" ate "ate" (padrao a cena toda), ja no lugar da TELA FINAL (fracao 0-1), com a confianca de cada ponto (abaixo de 0,5, nao use). Escolha um ponto com desenho (olho, simbolo, fivela); 0,5 / 0,3 = meio, a 30% do topo.',
    inputSchema: {
      type: 'object',
      properties: {
        cena: num('A cena (o numero do listar_cenas).'),
        metade: { type: 'string', enum: ['cima', 'baixo'], description: 'Na tela dividida (padrao cima).' },
        em: { description: 'O ponto do video (segundos ou a fala).', anyOf: [{ type: 'number' }, { type: 'string' }] },
        ate: { description: 'No seguir: ate onde.', anyOf: [{ type: 'number' }, { type: 'string' }] },
        arquivo: { type: 'string', description: 'Em vez da cena: um clipe, print ou arte.' },
        instante: num('Com arquivo de video: o segundo dele.'),
        fundo: { type: 'boolean', description: 'Tambem a cena sem o personagem.' },
        seguir: { type: 'object', description: '{naTela {x, y} ou noArquivo {x, y}, tamanho? (lado da caixa, fracao da largura do clipe, padrao 0.12)}.' },
      },
    },
  },
  {
    name: 'desenho',
    description:
      'DESENHO ANIMADO EM CODIGO: voce escreve o desenho, o Dangai grava com o Chrome do render e poe no video como clipe comum (em "Imagens", na pasta do video). SEMPRE primeiro sem "gravar": volta a folha de fotos; olhe, corrija, e so entao gravar: true (o codigo e o resto ficam lembrados pelo "nome"; mande so o que mudou). ' +
      'O CODIGO: uma funcao quadro(t) que desenha o instante t em SEGUNDOS DO VIDEO (o relogio do video inteiro, nao do clipe: clipes seguidos do mesmo desenho emendam sem pulo). Ja existem: g (canvas 2d, limpo a cada quadro), W, H, FPS, em.<momento> (s do video), img.<nome> (Image ja carregada), A (o apoio) e, opcional, prepara() rodada uma vez. Ou uma pagina HTML inteira com um <canvas> do tamanho do video e quadro(t). Tudo sai do t: nada guardado de um quadro para o outro, sem sorteio (use A.acaso(semente)). Sem rede e sem arquivos: so as "imagens" informadas (png, jpg, webp; fonte ttf/otf/woff2 vira a familia com o nome dado). ' +
      'MOMENTOS presos a PALAVRAS ({espada: "espada", fim: "fim:espada", b: "reino#2+0.1"}), nunca segundos: se a voz mudar, o clipe avisa e regrava sozinho certo. ' +
      'APOIO: A.vai(t,a,b) A.suave(t,a,b) 0 a 1; A.entra/sai/meio/mola(k); A.pulso(t,em,dura); A.mistura(a,b,k); A.acaso(semente)(); A.brilho(g,x,y,r,cor,forca); A.clarao(g,forca,cor); A.tremor(t,em,forca)->{x,y}; A.poeira(g,t,{n,cor,sobe,forca}); A.estouro(g,t-em,{x,y,cor,n,alcance,dura}); A.traco("M..C..")->{path,tamanho,ponto(p)}; A.riscar(g,traco,p,{cor,grossura,luz,miolo}); A.camera(g,{x,y,zoom,gira},[{z,desenha(g)}]) (z 0 anda com a camera, maior = mais longe; 0,0 e o meio da tela); A.cobrir(g,img,{x,y,w,h,focoX,focoY,zoom}); A.malha(g,img,{x,y,w,h,colunas,linhas,dobra}) dobra a imagem, com A.vento(t,{forca,prende,desde}) (cabelo, capa), A.respira(t,{forca,cx,cy,raio}), A.pisca(t,{olhos:[{x,y,w,h}],em:[t],altura}) e A.juntas(...). ' +
      'Personagem recortado (ferramenta pecas) nunca com o corte reto a mostra. No maximo dois clarões de tela cheia seguidos.',
    inputSchema: {
      type: 'object',
      required: ['nome'],
      properties: {
        nome: { type: 'string', description: 'O nome do desenho (e do clipe na pasta).' },
        codigo: { type: 'string', description: 'O codigo, ou o caminho de um arquivo .js/.html (mais barato para ir corrigindo). Sem ele: o ultimo deste nome.' },
        imagens: { type: 'object', description: '{nome: caminho}. Vira img.<nome>. Mande todas de uma vez.' },
        momentos: { type: 'object', description: '{nome: "palavra"}. Vira em.<nome>. Mande todos de uma vez.' },
        fundo: { type: 'string', enum: ['cheio', 'transparente'], description: 'cheio (padrao) toma o lugar do clipe das "cenas"; transparente entra por cima do video, de "em" a "ate".' },
        cenas: { type: 'array', description: 'As cenas do desenho cheio: numeros do listar_cenas, ou uma palavra dita nela.', items: { anyOf: [{ type: 'number' }, { type: 'string' }] } },
        metade: { type: 'string', enum: ['cima', 'baixo'], description: 'Na tela dividida (o desenho aparece cortado no meio dele).' },
        em: { description: 'Transparente: de onde (palavra ou segundos).', anyOf: [{ type: 'number' }, { type: 'string' }] },
        ate: { description: 'Transparente: ate onde.', anyOf: [{ type: 'number' }, { type: 'string' }] },
        fotos: { type: 'array', description: 'Os instantes da folha (palavra ou segundos do video, ate 16). Padrao: o comeco, cada momento e o fim.', items: { anyOf: [{ type: 'number' }, { type: 'string' }] } },
        tamanho: { type: 'string', enum: ['folha', 'grande'], description: 'O tamanho das fotos.' },
        gravar: { type: 'boolean', description: 'Grava e poe no video, num Ctrl+Z.' },
        regravar: { type: 'boolean', description: 'Refaz com os tempos de agora os clipes deste nome (nome vazio = todos os que ficaram desatualizados).' },
      },
    },
  },
  {
    name: 'palavras',
    description: 'A FALA com o instante de cada palavra (palavra@segundo), por trecho do roteiro (o numero do "marcar") e a cena em que ele cai; "..." = pausa. Peca so o pedaco que precisa.',
    inputSchema: {
      type: 'object',
      properties: {
        de: { description: 'De onde (segundos ou a fala).', anyOf: [{ type: 'number' }, { type: 'string' }] },
        ate: { description: 'Ate onde.', anyOf: [{ type: 'number' }, { type: 'string' }] },
        fins: { type: 'boolean', description: 'Tambem onde cada palavra acaba.' },
      },
    },
  },
  {
    name: 'listar_faixas',
    description: 'Os sons (musica, efeitos) e as imagens por cima do projeto aberto: id, arquivo, instante, duracao, volume, faixa.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'desfazer',
    description: 'Volta o projeto para antes do ultimo "editar" (e reabre).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'buscar_na_biblioteca',
    description:
      'Procura clipes ja cortados na Biblioteca do Dangai (todos os episodios): por texto (anime, personagem, etiqueta), personagem ou episodio (ex.: "S01E07"). ' +
      'favoritas: true = so as cenas que o usuario marcou com a estrela (as preferidas dele: use primeiro quando servirem). Cada clipe diz se e favorita e o MOVIMENTO ' +
      '(diferenca media entre quadros, a do ranking-animacao.py: > 25 muito animado, < 10 parado). ordenar: "movimento" = os mais animados primeiro ' +
      '(o ranking do episodio: rode ANTES de escolher o gancho e as cenas de poder; a 1a vez num episodio mede tudo, ~20-40 s, depois fica no cache).',
    inputSchema: {
      type: 'object',
      properties: {
        texto: str('Palavras para procurar (anime, personagem, etiqueta).'),
        personagem: str('Nome do personagem.'),
        episodio: str('Episodio, ex.: "S01E07".'),
        anime: str('Parte do nome do anime.'),
        limite: num('Maximo de resultados (padrao 40).'),
        favoritas: { type: 'boolean', description: 'So as favoritas (a estrela da Biblioteca).' },
        perto: str('Com episodio: so as cenas perto deste momento do episodio ("12:30" ou segundos), da mais perto para a mais longe.'),
        raio: num('Segundos para cada lado do "perto" (padrao 15).'),
        ordenar: { type: 'string', enum: ['movimento'], description: 'movimento = os mais animados primeiro.' },
        minMovimento: num('So clipes com movimento >= isto (ex.: 10).'),
        minDuracao: num('So clipes com pelo menos estes segundos (o ranking usa 0,5).'),
        movimento: { type: 'boolean', description: 'false = nao medir o movimento (mais rapido).' },
      },
    },
  },
  {
    name: 'buscar_fala',
    description:
      'Acha um momento pelas LEGENDAS dos episodios (video de curiosidade: cada frase pode ser de um episodio). ' +
      'Le a legenda dos .mkv (portugues primeiro) ou .ass/.srt soltos. Devolve episodio (SxxEyy do nome do arquivo), em/ate (segundos) e a fala. ' +
      'Depois: buscar_na_biblioteca {anime, episodio, perto: em} para as cenas daquele trecho.',
    inputSchema: {
      type: 'object',
      properties: {
        texto: str('Palavras da fala (todas precisam aparecer; sem acento tudo bem).'),
        arquivos: { type: 'array', items: { type: 'string' }, description: 'Episodios (.mkv) ou legendas (.ass/.srt) para procurar.' },
        pasta: str('Ou uma pasta: procura em todos os videos/legendas dela.'),
        idioma: str('Faixa de legenda preferida (ex.: "por", "eng"). Padrao: portugues, depois ingles.'),
        limite: num('Maximo de resultados (padrao 30).'),
      },
      required: ['texto'],
    },
  },
  {
    name: 'presets_de_legenda',
    description:
      'Os presets de legenda salvos no Dangai (nome e estilo) e qual deles bate com a legenda do projeto aberto. aplicar: "<nome>" poe aquele preset na legenda do projeto (sem virar o padrao dos proximos videos).',
    inputSchema: { type: 'object', properties: { aplicar: str('Nome do preset para aplicar.') } },
  },
  {
    name: 'listar_episodios',
    description: 'Os episodios do Gerar recap (rascunhos): id do episodio (ep_...), titulo, passo. Para o reconhecer_personagens.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'reconhecer_personagens',
    description:
      'O "Reconhecer na mao" do Gerar recap: o motor agrupa os rostos do episodio e voce da nome a cada grupo. ' +
      'acao "iniciar" (agrupa e devolve a FOLHA: uma linha por grupo com ate 8 rostos, + a folha do elenco com foto) -> ' +
      'voce compara e decide -> acao "confirmar" com jobId e decisao {nomes:{"<key>":"Nome"}, ignorados:[key], juntar:[[k1,k2]], removidos:{"<key>":[i]}}. ' +
      'Regras: grupo que JA TEM NOME (conhecido) define o texto do personagem -- use o mesmo nos outros grupos dele; personagem novo = nome EXATO do elenco; ' +
      'grupo misturado/figurante/duvida = sem nome. As fotos viram referencia: o proximo episodio ja vem reconhecido. ' +
      'Cenas cortadas pelo AnCut: o Dangai recusa (o reconhecimento e no AnCut). "ver" = a folha de novo; "cancelar" = nada muda.',
    inputSchema: {
      type: 'object',
      properties: {
        acao: { type: 'string', enum: ['iniciar', 'ver', 'confirmar', 'cancelar'] },
        episodio: str('Id do episodio (ep_...), de listar_episodios.'),
        jobId: str('O jobId que o iniciar/ver devolveu (confirmar/cancelar).'),
        decisao: { type: 'object', description: '{nomes, ignorados, juntar, removidos} (confirmar).' },
      },
      required: ['acao'],
    },
  },
  {
    name: 'episodios_extras',
    description:
      'Gerar recap: os EPISODIOS EXTRAS do recap (de onde a aba Cenas tambem tira cenas: video de curiosidade, flashback, "no ep 1 ele foi expulso"). ' +
      'O roteiro e a voz continuam do principal. Sem definir: o principal, os extras e os episodios que da para adicionar (os que este Dangai ja abriu). ' +
      'definir: [ids ep_...] troca a lista inteira ([] tira todos; frase com cena de um extra tirado volta para o Sugerir).',
    inputSchema: {
      type: 'object',
      properties: {
        episodio: str('O episodio PRINCIPAL do recap (ep_..., de listar_episodios).'),
        definir: { type: 'array', items: { type: 'string' }, description: 'A lista nova de extras (ids ep_...).' },
      },
      required: ['episodio'],
    },
  },
  {
    name: 'cenas_do_recap',
    description:
      'Gerar recap, passo Cenas. Sem frase: as frases do roteiro (id, texto) e as cenas escolhidas de cada uma. ' +
      'Com frase: as candidatas -- sugestoes (so do principal), perto (do momento da frase ou de "perto") e outras -- do principal ou de um extra (de). ' +
      'Cada cena traz planoIds, episodio, inSec, outSec e o arquivo (mp4: mande ao ver_varios para olhar). ' +
      'Cena de outro episodio: episodios_extras (adicionar) -> cenas_do_recap com de + perto (o minuto da cena naquele episodio) ou personagem/busca.',
    inputSchema: {
      type: 'object',
      properties: {
        episodio: str('O episodio PRINCIPAL do recap (ep_...).'),
        frase: str('Id da frase (f01...). Sem: a lista das frases.'),
        de: str('Id de um episodio EXTRA (ep_...). Sem: o principal.'),
        perto: str('"12:30" ou segundos: as cenas perto deste minuto do episodio escolhido.'),
        personagem: str('So cenas com este personagem.'),
        busca: str('Texto: fala, falante, descricao.'),
        limite: num('Quantas "outras" (padrao 40).'),
      },
      required: ['episodio'],
    },
  },
  {
    name: 'escolher_cenas_do_recap',
    description:
      'Gerar recap: troca as cenas de VARIAS frases num pedido so (frases: [{frase, cenas}]) -- mande todas as trocas juntas. ' +
      'Cada frase entra travada (o Sugerir nao mexe). cenas na ordem: [{planoIds, inSec, outSec, palavra}] copiados do cenas_do_recap ' +
      '(o episodio sai do planoId: com "~" e do extra do prefixo). palavra = em que palavra da frase a cena entra (a 1a e 0; as outras sobem). ' +
      'Uma frase errada = nada gravado. O "Abrir no editor" monta cada cena do episodio dela.',
    inputSchema: {
      type: 'object',
      properties: {
        episodio: str('O episodio PRINCIPAL do recap (ep_...).'),
        frases: {
          type: 'array',
          description: '[{frase: "f01", cenas: [{planoIds, inSec, outSec, palavra}]}]',
          items: {
            type: 'object',
            properties: { frase: str('Id da frase (f01...).'), cenas: { type: 'array', items: { type: 'object' } } },
            required: ['frase', 'cenas'],
          },
        },
        frase: str('(Uma frase so, jeito antigo) id da frase.'),
        cenas: { type: 'array', items: { type: 'object' }, description: '(Uma frase so, jeito antigo) as cenas dela.' },
      },
      required: ['episodio'],
    },
  },
  {
    name: 'abrir_projeto',
    description: 'Abre um projeto .dangai no Dangai.',
    inputSchema: { type: 'object', properties: { caminho: str('Caminho do .dangai.') }, required: ['caminho'] },
  },
]

// ------------------------------------------------------------- o lote

export interface MudancaDeCena {
  cena: number
  clipe?: string
  entrada?: number
  focoX?: number
  efeito?: string
  intensidade?: number
  zoomFixo?: number
  origemDoZoom?: { x: number; y: number }
  camera?: 'desligar' | { pontos: { t: number; cx: number; cy?: number; zoom?: number }[] }
  curva?: string
  curvaPontos?: number[]
  grid?: 'desligar' | { clipe: string; entrada?: number; focoX?: number }
}

export interface LoteDeMudancas {
  cenas?: MudancaDeCena[]
  sons?: LoteDeSons
  imagens?: {
    adicionar?: { arquivo: string; em: number; duracao: number; x?: number; y?: number; escala?: number; rotacao?: number }[]
    remover?: string[]
  }
  legenda?: Record<string, unknown>
  textos?: { titulos?: string[]; descricao?: string; hashtags?: string[] }
}

/** O que o main mediu para o lote: a duracao de cada som e o aspecto de cada imagem, pelo caminho. */
export interface Medidas {
  duracao: Record<string, number>
  aspecto: Record<string, number>
}

/** O projeto como o .dangai guarda (so os campos que o lote toca; o resto passa intacto). */
export interface ArquivoDoProjeto {
  images: Record<string, unknown>[]
  plan: { scenes: Record<string, unknown>[] } & Record<string, unknown>
  trilhas?: Record<string, unknown>[]
  sobreposicoes?: Record<string, unknown>[]
  [campo: string]: unknown
}

const nomeDo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho
const entre = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const EXT_DE_VIDEO = /\.(mp4|mov|webm|mkv|m4v)$/i
const CAMPOS_DA_LEGENDA = /^caption[A-Z]/

let contador = 0
const novoId = (tipo: string): string => `claude-${tipo}-${Date.now().toString(36)}-${(contador++).toString(36)}`

/**
 * Aplica o lote num COPIA do projeto e devolve a copia + o que mudou (para o
 * Claude conferir). Erro claro (cena que nao existe, efeito errado) derruba o
 * lote inteiro: nada pela metade.
 */
export function aplicarLote(original: ArquivoDoProjeto, lote: LoteDeMudancas, medidas: Medidas): { arquivo: ArquivoDoProjeto; feito: string[] } {
  const p = JSON.parse(JSON.stringify(original)) as ArquivoDoProjeto
  const cenas = p.plan.scenes
  const feito: string[] = []

  // Cada cena com a SUA imagem: mudar o foco de uma nao muda a de outra que dividia a entrada.
  const propria = (indice: number | null | undefined): number | null => {
    if (indice === null || indice === undefined) return null
    const copia = { ...(p.images[indice] as Record<string, unknown>) }
    p.images.push(copia)
    return p.images.length - 1
  }
  const imagemNova = (base: Record<string, unknown>, caminho: string, focoX: number): Record<string, unknown> => ({
    ...base,
    path: caminho,
    fileName: nomeDo(caminho),
    rel: null,
    focusX: entre(focoX, 0, 1),
    focusY: 0.5,
    focusAuto: false,
    invertido: false,
  })

  for (const m of lote.cenas ?? []) {
    const k = Math.round(m.cena) - 1
    const s = cenas[k]
    if (!s) throw new Error(`A cena ${m.cena} nao existe (o projeto tem ${cenas.length}).`)
    const o: string[] = []
    if (m.clipe) {
      const base = p.images[s['imageIndex'] as number] ?? {}
      p.images.push(imagemNova(base, m.clipe, m.focoX ?? 0.5))
      s['imageIndex'] = p.images.length - 1
      s['sourceStart'] = Math.max(0, m.entrada ?? 0)
      o.push(`clipe ${nomeDo(m.clipe)}`)
    } else if (m.focoX !== undefined) {
      const i = propria(s['imageIndex'] as number)!
      p.images[i] = { ...p.images[i], focusX: entre(m.focoX, 0, 1), focusAuto: false }
      s['imageIndex'] = i
    }
    if (m.focoX !== undefined) o.push(`focoX ${m.focoX}`)
    if (m.entrada !== undefined && !m.clipe) {
      s['sourceStart'] = Math.max(0, m.entrada)
      o.push(`entrada ${m.entrada}s`)
    }
    if (m.efeito !== undefined) {
      if (!(EFEITOS as readonly string[]).includes(m.efeito)) throw new Error(`Efeito "${m.efeito}" nao existe: ${EFEITOS.join(', ')}.`)
      s['effect'] = m.efeito
      o.push(`efeito ${m.efeito}`)
    }
    if (m.intensidade !== undefined) {
      s['intensity'] = entre(m.intensidade, 0.02, 0.2)
      o.push(`intensidade ${s['intensity']}`)
    }
    if (m.zoomFixo !== undefined) {
      if (m.zoomFixo <= 1.0001) {
        delete s['escala']
        delete s['escalaOrigem']
        o.push('sem zoom fixo')
      } else {
        s['escala'] = entre(m.zoomFixo, 1, 4)
        s['escalaOrigem'] = m.origemDoZoom ? { x: entre(m.origemDoZoom.x, 0, 1), y: entre(m.origemDoZoom.y, 0, 1) } : { x: 0.5, y: 0.5 }
        o.push(`zoom fixo ${s['escala']}`)
      }
    }
    if (m.camera === 'desligar') {
      s['camera'] = null
      o.push('camera desligada')
    } else if (m.camera && typeof m.camera === 'object') {
      const caminho = String((p.images[s['imageIndex'] as number] ?? {})['path'] ?? '')
      const aspecto = medidas.aspecto[caminho]
      if (!(aspecto && aspecto > 0)) throw new Error(`Nao consegui medir o clipe da cena ${m.cena} para a camera livre.`)
      const quadro = p['formato'] === 'long' ? 16 / 9 : 9 / 16
      const { camera, presos } = cameraDosPontos(m.camera.pontos ?? [], aspecto, quadro)
      s['camera'] = camera
      o.push(`camera livre ${camera.keys.length + 2} pontos (x ${camera.from.x} -> ${camera.to.x})${presos ? `, ${presos} ponto(s) parado(s) na borda` : ''}`)
    }
    if (m.curva !== undefined) {
      const c = CURVA_DO_NUCLEO[m.curva as (typeof CURVAS)[number]]
      if (!c) throw new Error(`Curva "${m.curva}" nao existe: ${CURVAS.join(', ')}.`)
      s['curve'] = c.curve
      s['curvePoints'] = c.pontos
      o.push(`curva ${m.curva}`)
    }
    if (m.curvaPontos !== undefined) {
      if (m.curvaPontos.length !== 4 || m.curvaPontos.some((v) => !Number.isFinite(v))) throw new Error('curvaPontos = [x1, y1, x2, y2] (4 numeros 0-1).')
      s['curvePoints'] = m.curvaPontos.map((v) => entre(v, 0, 1))
      o.push(`grafico [${(s['curvePoints'] as number[]).join(', ')}]`)
    }
    if (m.grid === 'desligar') {
      s['imageIndexB'] = null
      s['sourceStartB'] = 0
      o.push('sem grid')
    } else if (m.grid && typeof m.grid === 'object') {
      const base = p.images[s['imageIndex'] as number] ?? {}
      p.images.push(imagemNova(base, m.grid.clipe, m.grid.focoX ?? 0.5))
      s['imageIndexB'] = p.images.length - 1
      s['sourceStartB'] = Math.max(0, m.grid.entrada ?? 0)
      if (s['effectB'] === undefined) s['effectB'] = null
      o.push(`grid com ${nomeDo(m.grid.clipe)}`)
    }
    feito.push(`cena ${m.cena}: ${o.join(', ') || 'nada'}`)
  }

  // Sons (musica e SFX): remover, editar, dividir, adicionar (shared/trilhas.ts).
  if (lote.sons) feito.push(...aplicarSons((p.trilhas ??= []), lote.sons, medidas.duracao, novoId))

  // Imagens por cima.
  const sobre = (p.sobreposicoes ??= [])
  for (const id of lote.imagens?.remover ?? []) {
    const i = sobre.findIndex((t) => t['id'] === id)
    if (i < 0) throw new Error(`Nao achei a imagem "${id}".`)
    feito.push(`imagem removida: ${String(sobre[i]!['fileName'])}`)
    sobre.splice(i, 1)
  }
  for (const a of lote.imagens?.adicionar ?? []) {
    const video = EXT_DE_VIDEO.test(a.arquivo)
    const aspecto = medidas.aspecto[a.arquivo]
    if (!(aspecto && aspecto > 0)) throw new Error(`Nao consegui medir a imagem: ${a.arquivo}`)
    const durArquivo = video ? (medidas.duracao[a.arquivo] ?? a.duracao) : 3600
    const em = Math.max(0, a.em)
    const fim = em + Math.max(0.05, a.duracao)
    const ocupa = (f: number): boolean =>
      sobre.some((t) => t['faixa'] === f && (t['at'] as number) < fim && (t['at'] as number) + (((t['usarSec'] as number | null) ?? (t['durationSec'] as number)) || 0) > em)
    let faixa = 0
    while (ocupa(faixa) && faixa < 30) faixa++
    sobre.push({
      id: novoId('imagem'),
      path: a.arquivo,
      fileName: nomeDo(a.arquivo),
      tipo: video ? 'video' : 'image',
      faixa,
      at: em,
      durationSec: durArquivo,
      inicioSec: 0,
      usarSec: Math.max(0.05, a.duracao),
      x: a.x ?? 0,
      y: a.y ?? 0,
      escala: a.escala ?? 1,
      opacidade: 1,
      aspecto,
      rotacao: entre(a.rotacao ?? 0, -180, 180),
      efeito: 'nenhum',
      intensidade: 0.1,
      curva: 'ease-in-out',
      pontosDaCurva: null,
      espelhar: false,
      fadeInSec: 0,
      fadeOutSec: 0,
    })
    feito.push(`imagem ${nomeDo(a.arquivo)} em ${a.em.toFixed(2)}s por ${a.duracao}s`)
  }

  // Legenda: so os campos de estilo.
  for (const [k, v] of Object.entries(lote.legenda ?? {})) {
    if (!CAMPOS_DA_LEGENDA.test(k) || k === 'captions' || k === 'captionsEdited') throw new Error(`"${k}" nao e um campo de estilo da legenda.`)
    p[k] = v
    feito.push(`legenda ${k}`)
  }

  // Titulo, descricao e hashtags.
  if (lote.textos) {
    const atual = (p['metadata'] as { titles: string[]; description: string; hashtags: string[] } | null | undefined) ?? { titles: [], description: '', hashtags: [] }
    const t = lote.textos
    p['metadata'] = {
      titles: t.titulos ? t.titulos.map(String).filter(Boolean) : atual.titles,
      description: t.descricao !== undefined ? String(t.descricao) : atual.description,
      hashtags: t.hashtags ? t.hashtags.map((h) => `#${String(h).replace(/^#+/, '').trim()}`).filter((h) => h.length > 1) : atual.hashtags,
    }
    feito.push('titulo/descricao/hashtags')
  }

  // As imagens que ESTE lote deixou sem uso saem e os indices sao refeitos (a faixa
  // "Cenas N" conta as imagens). As que ja estavam sem uso antes ficam: podem ser
  // material que ele importou e ainda nao pos.
  const usadasAntes = indicesUsados(original.plan.scenes)
  const usadasAgora = indicesUsados(cenas)
  const fica = p.images.map((_, i) => usadasAgora.has(i) || (i < original.images.length && !usadasAntes.has(i)))
  const novo = new Map<number, number>()
  const imagens: Record<string, unknown>[] = []
  p.images.forEach((img, i) => {
    if (!fica[i]) return
    novo.set(i, imagens.length)
    imagens.push(img)
  })
  for (const s of cenas) {
    s['imageIndex'] = novo.get(s['imageIndex'] as number)
    if (typeof s['imageIndexB'] === 'number') s['imageIndexB'] = novo.get(s['imageIndexB'])
  }
  p.images = imagens
  return { arquivo: p, feito }
}

function indicesUsados(cenas: Record<string, unknown>[]): Set<number> {
  const s = new Set<number>()
  for (const c of cenas) {
    if (typeof c['imageIndex'] === 'number') s.add(c['imageIndex'])
    if (typeof c['imageIndexB'] === 'number') s.add(c['imageIndexB'])
  }
  return s
}

/** Uma cena do projeto como o Claude le (listar_cenas). */
export function resumoDasCenas(p: ArquivoDoProjeto, de = 1, ate = Number.POSITIVE_INFINITY): Record<string, unknown>[] {
  // (01/12) A FALA de cada cena (as palavras do transcript com o meio dentro dela): a imagem
  // tem que bater com a palavra, e sem isso o Claude adivinhava pelo tempo.
  const palavras = (((p['transcript'] as { words?: { text?: unknown; start?: unknown; end?: unknown }[] } | undefined)?.words) ?? []).filter(
    (w) => typeof w.text === 'string' && typeof w.start === 'number' && typeof w.end === 'number',
  ) as { text: string; start: number; end: number }[]
  const falaEntre = (a: number, b: number): string =>
    palavras
      .filter((w) => (w.start + w.end) / 2 >= a && (w.start + w.end) / 2 < b)
      .map((w) => w.text)
      .join(' ')
  return p.plan.scenes
    .map((s, k) => {
      const img = p.images[s['imageIndex'] as number] ?? {}
      const b = s['imageIndexB'] === null || s['imageIndexB'] === undefined ? null : p.images[s['imageIndexB'] as number]
      const cam = s['camera'] as { from?: CameraFrame; to?: CameraFrame; keys?: (CameraFrame & { t: number })[] } | null | undefined
      // A camera na MESMA lingua do editar: onde o assunto fica no quadro 16:9 (cx/cy 0-1).
      const ponto = (t: number, f: CameraFrame | undefined) => ({ t, cx: r(0.5 - (f?.x ?? 0) / 100, 3), cy: r(0.5 - (f?.y ?? 0) / 100, 3), zoom: r(f?.scale ?? 1, 2) })
      const curva = Object.entries(CURVA_DO_NUCLEO).find(([, c]) => c.curve === s['curve'] && JSON.stringify(c.pontos) === JSON.stringify(s['curvePoints'] ?? null))?.[0]
      const r = (v: unknown, c = 2): number | null => (typeof v === 'number' ? Math.round(v * 10 ** c) / 10 ** c : null)
      return {
        cena: k + 1,
        inicio: r(s['start']),
        fim: r(s['end']),
        duracao: r((s['end'] as number) - (s['start'] as number)),
        ...(palavras.length ? { fala: falaEntre(s['start'] as number, s['end'] as number) } : {}),
        clipe: img['path'],
        entrada: r(s['sourceStart'] ?? 0),
        focoX: r(img['focusX']),
        focoAutomatico: img['focusAuto'] === true,
        efeito: s['effect'],
        intensidade: s['intensity'],
        ...(cam
          ? { camera: { pontos: [ponto(0, cam.from), ...(cam.keys ?? []).map((k) => ponto(k.t, k)), ponto(1, cam.to)] } }
          : {}),
        curva: curva ?? (Array.isArray(s['curvePoints']) ? `grafico [${(s['curvePoints'] as number[]).join(', ')}]` : (s['curve'] ?? 'ease-in-out')),
        // O que so o "passos" muda: aparece quando foge do normal.
        ...(typeof img['focusY'] === 'number' && Math.abs(img['focusY'] - 0.5) > 0.004 ? { focoY: r(img['focusY']) } : {}),
        ...(typeof s['velocidade'] === 'number' && s['velocidade'] !== 1 ? { velocidade: s['velocidade'] } : {}),
        ...(b
          ? {
              grid: {
                clipe: b['path'],
                entrada: r(s['sourceStartB'] ?? 0),
                focoX: r(b['focusX']),
                ...(typeof s['effectB'] === 'string' ? { efeito: s['effectB'], ...(typeof s['intensityB'] === 'number' ? { intensidade: s['intensityB'] } : {}) } : {}),
              },
            }
          : {}),
        ...(typeof s['transitionIn'] === 'string' && s['transitionIn'] !== 'cut' && s['transitionIn'] !== 'none'
          ? { transicao: s['transitionIn'], ...((s['transicao'] as { frames?: number } | undefined)?.frames ? { quadrosDaTransicao: (s['transicao'] as { frames: number }).frames } : {}) }
          : {}),
        ...(typeof s['rotation'] === 'number' && s['rotation'] !== 0 ? { giro: s['rotation'] } : {}),
        ...(typeof s['escala'] === 'number' && s['escala'] > 1 ? { zoomFixo: s['escala'], origemDoZoom: s['escalaOrigem'] } : {}),
      }
    })
    .filter((c) => c.cena >= de && c.cena <= ate)
}

import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  AbsoluteFill,
  cancelRender,
  continueRender,
  delayRender,
  getRemotionEnvironment,
  Img,
  interpolate,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import { rampaDoFade, resolverTransicao, SEM_SINTESE, VIDEO_FPS, type RenderProps } from '@shared/contract'
import { transformNoTempo } from '@shared/transform'
import { Scene, easingFor, motionFor } from './Scene'
import { ClipeDeVideo } from './ClipeDeVideo'
import { CamadaDeAjuste } from './Ajuste'
import { ComEfeitos } from './Efeitos'
import { Captions } from './Captions'
import { legendaNaTela } from '@shared/motion'
import { Cards } from './Card'
import { Transicionada, type Ponta } from './Transition'
import { FundoDoTexto, TextoNoVideo } from './Texto'
import { FundoDoMotion, MotionNoVideo } from './Motion'
import { AtrasDoClean } from './Clean'
import { AtrasDoSpoiler } from './Spoiler'
import { alturaNaCena, cenaDoClean, ehClean } from '@shared/clean'
import { AtrasDoCartao, EmCartao } from './Cartao'
import { Rastro } from './Rastro'
import { GraoDeFilme } from './Grao'
import { AreaDoAnime, CamadaDoRosto, RostoNaCena } from './Rosto'
import { ehDividido } from '@shared/rosto'

/**
 * A composicao inteira, no formato do projeto: 1080x1920 no vertical,
 * 1920x1080 no horizontal. As medidas chegam pelas props -- ver Root.
 *
 * Sem audio aqui de proposito. O Remotion entrega video puro e o FFmpeg cuida
 * da narracao, dos SFX e do loudnorm -- e onde o loudnorm de duas passadas
 * precisa viver de qualquer jeito, e evita decodificar audio dentro do Chrome.
 *
 * As duracoes que chegam ja incluem a folga da sobreposicao das transicoes
 * (ver toRenderProps): somadas e descontadas as sobreposicoes, o total bate
 * exatamente com a duracao da narracao.
 */
/**
 * Segura o render ate a fonte das legendas estar pronta.
 *
 * Sem isso o Chrome desenha o primeiro frame com a fonte de fallback e o video
 * sai com legenda em outra tipografia -- um erro que so aparece no arquivo
 * final, nunca no preview, porque no preview a fonte ja carregou faz tempo.
 */
function useFontsReady(enabled: boolean): boolean {
  const [ready, setReady] = useState(!enabled)

  useEffect(() => {
    if (!enabled) return
    const handle = delayRender('carregando a fonte das legendas')
    document.fonts
      .ready.then(() => {
        setReady(true)
        continueRender(handle)
      })
      .catch((err: unknown) => {
        cancelRender(err instanceof Error ? err : new Error(String(err)))
      })
  }, [enabled])

  return ready
}

/** Folga, em quadros, de cada lado da agulha: o que entra e sai de cena sem piscar. */
const JANELA_QUADROS = 12

export function Video({
  scenes,
  captions,
  cards,
  captionColor,
  captionY,
  captionFont,
  captionFontSintese,
  marcaDagua,
  grao,
  captionAnimation,
  captionAnimationFrames,
  captionAnimationCurve,
  sobreposicoes,
  captionMark,
  captionPontuacao,
  captionShadow,
  captionStroke,
  captionScale,
  rosto,
}: RenderProps) {
  // Gancho e legenda usam a mesma fonte, entao qualquer um dos dois obriga a
  // esperar por ela -- senao o card sai no fallback e so aparece no MP4.
  const fontsReady = useFontsReady(captions.length > 0 || cards.length > 0)
  const { width, height } = useVideoConfig()

  /*
   * Trinta quadros sao 1,25s a 23,976: folga para um <video> abrir o arquivo,
   * procurar o ponto de entrada e decodificar o primeiro quadro. Menos que
   * isso corre o risco de nao dar tempo justamente nos clipes que comecam
   * longe do inicio do arquivo, que sao os que mais demoram.
   */
  const premount = getRemotionEnvironment().isRendering ? 0 : 30

  /*
   * ONDE CADA CENA COMECA. A emenda com transicao SOBREPOE as duas cenas pela
   * duracao dela (as duracoes ja vem com a folga, ver toRenderProps) -- a mesma
   * conta que o TransitionSeries fazia. A entrada do PRIMEIRO bloco e a do
   * video: nao sobrepoe nada.
   */
  const inicios = useMemo(() => {
    let t = 0
    return scenes.map((scene, index) => {
      if (index > 0) t -= scene.transitionInFrames
      const from = t
      t += scene.durationInFrames
      return from
    })
  }, [scenes])

  /*
   * QUEM FICA POR CIMA na emenda: a cena nova, menos no papel rasgado -- ali e a
   * velha que se rasga por cima dela. So as vizinhas se sobrepoem, entao basta a
   * ordem entre cada par.
   */
  const alturas = useMemo(() => {
    let z = 0
    return scenes.map((scene, index) => (index === 0 ? 0 : (z += scene.transitionIn === 'papel' ? -1 : 1)))
  }, [scenes])

  /*
   * SO O QUE ESTA PERTO DA AGULHA (04/12, Long Form). Cada <Sequence> le o
   * quadro do Remotion e era refeita a CADA quadro, mesmo fora da tela: num
   * video de 10 min eram ~600 blocos e ~1.500 legendas reavaliados 24 vezes
   * por segundo -- o preview andava 3 s em 8 ("mal consigo dar play"). Agora
   * so entram os blocos do quadro atual, com a folga do premount pela frente
   * (para o <video> ja estar pronto quando o bloco entra) e uns quadros para
   * tras. Fora da janela a Sequence nao desenhava nada de qualquer jeito.
   */
  const frame = useCurrentFrame()
  const perto = (from: number, duracao: number): boolean =>
    from <= frame + premount + JANELA_QUADROS && from + duracao >= frame - JANELA_QUADROS

  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      {/*
        A CAMA DO PREVIEW, por baixo de tudo e SEMPRE montada.

        Ela ja viveu dentro da Scene, e ali nao funcionava tocando -- so
        parado. Arrastando a agulha o player renderiza um quadro e espera, e
        tudo tem tempo de pintar; no play ele avanca 24 quadros por segundo, e
        no quadro em que o bloco entra o React MONTA a cena inteira. Uma <img>
        recem-criada nao pinta em 41ms nem com o arquivo em cache, entao o
        preto de tras aparecia mesmo com a cama existindo.

        Aqui ela nunca e montada na hora: e um elemento so, vivo do inicio ao
        fim do video, que apenas TROCA de src. E isso muda tudo -- ao trocar a
        fonte de uma imagem que ja esta na tela, o navegador segura o quadro
        anterior ate o novo decodificar. Nao ha buraco para o preto aparecer.
      */}
      <Pilha itens={sobreposicoes}>
        <>
      <CamaDoPreview scenes={scenes} />

      <AbsoluteFill style={{ isolation: 'isolate' }}>
      {scenes.map((scene, index) => {
        const dura = scene.durationInFrames + (scene.cauda ?? 0)
        if (!perto(inicios[index]!, dura)) return null
        // (15/12) "So eu", sem transicao: quem aparece e a camada do rosto, la embaixo.
        if (rosto && scene.soRosto === 'camada') return null
        const proxima = scenes[index + 1]
        const entrada = pontaDe(scene, index === 0)
        const saida = proxima ? pontaDe(proxima, false) : scene.saida ? { ...scene.saida, borda: true } : null
        return (
          <Fragment key={`${scene.url}-${index}`}>
            {/*
              PREMOUNT: a cena nasce ANTES de entrar, e por isso nao pisca.

              Era esta a causa do flash desde o comeco, e as tentativas de
              cobri-lo por baixo -- cama de miniatura, pre-carga fora do DOM --
              atacavam o sintoma. O <video> do bloco era criado no quadro exato
              em que o bloco comecava, e carregar, procurar o ponto e
              decodificar nao cabe nos 41ms de um quadro. Tocando, dava flash;
              parado, nao, porque ali o player espera.

              `premountFor` monta a sequencia trinta quadros antes, invisivel e
              congelada no frame 0: quando chega a hora, o video ja achou o
              quadro e so precisa aparecer.

              O CAST existe porque o TIPO nao declara a prop, mas a
              implementacao repassa tudo que nao seja durationInFrames,
              children, offset, controls e from para a <Sequence> interna --
              que a suporta. A documentacao do Remotion lista `premountFor`
              como aceito aqui; os tipos e que ficaram para tras.

              So no preview: no render o frame vem pronto do compositor, nao ha
              o que esconder, e montar cenas adiantado so custaria memoria.
            */}
            <Sequence
              from={inicios[index]!}
              durationInFrames={dura}
              style={{ zIndex: alturas[index] }}
              {...(premount > 0 ? { premountFor: premount } : {})}
            >
              <NaArea rosto={rosto ?? null} scene={scene} from={inicios[index]!}>
                <Transicionada entrada={entrada} saida={saida} duracao={scene.durationInFrames} area={areaDaTransicao(scene, rosto ?? null)}>
                  {rosto && scene.soRosto === 'aqui' ? (
                    <RostoNaCena rosto={rosto} from={inicios[index]!} duracao={scene.durationInFrames} />
                  ) : (
                    // Desfoque, mosaico e tarja do bloco, no quadro que sai (shared/efeitos.ts).
                    <ComEfeitos efeitos={scene.efeitos} opaco>
                      <Scene {...scene} parteDaTela={areaDaTransicao(scene, rosto ?? null)} />
                    </ComEfeitos>
                  )}
                </Transicionada>
              </NaArea>
            </Sequence>
          </Fragment>
        )
      })}
      </AbsoluteFill>
      {/* O rosto por cima das cenas e por baixo dos textos, dos climas e da legenda. */}
      {rosto && <CamadaDoRosto rosto={rosto} />}
        </>
      </Pilha>

      {/*
        (2.22) O GRAO DE FILME: por cima das cenas e dos inserts, por baixo da
        legenda e da marca -- o texto continua limpo.
      */}
      {grao && grao.intensidade > 0 && <GraoDeFilme grao={grao} />}

      {fontsReady && captions.length > 0 && (
        // Sai de cena enquanto um motion ou um cartao esta no ar (2.24).
        <AbsoluteFill style={{ opacity: legendaNaTela(frame, sobreposicoes) }}>
        <Captions
          blocks={captions}
          color={captionColor}
          y={captionY}
          font={captionFont}
          sintese={captionFontSintese ?? SEM_SINTESE}
          animation={captionAnimation}
          animationFrames={captionAnimationFrames}
          animationCurve={captionAnimationCurve}
          mark={captionMark}
          pontuacao={captionPontuacao}
          shadow={captionShadow}
          stroke={captionStroke}
          scale={captionScale}
          desce={descidaDaEmenda(frame, rosto ?? null, sobreposicoes, width > height)}
        />
        </AbsoluteFill>
      )}
      {fontsReady && cards.length > 0 && <Cards cards={cards} />}
      {/*
        A MARCA D'AGUA do canal: o PNG do tamanho do video, por cima de TUDO
        (legenda inclusive), misturado pelo modo dele -- o Overlay que ele
        pediu clareia e escurece o que esta embaixo em vez de tampar.
      */}
      {marcaDagua && (
        <AbsoluteFill style={{ mixBlendMode: marcaDagua.modo, opacity: marcaDagua.opacidade, pointerEvents: 'none' }}>
          <Img src={marcaDagua.url} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

/** Com a tela dividida, a legenda mora na emenda: quando um motion mexe a cena, ela vai junto. */
function descidaDaEmenda(
  frame: number,
  rosto: RenderProps['rosto'] | null,
  sobreposicoes: RenderProps['sobreposicoes'],
  deitado: boolean,
): (from: number) => number {
  const mexem = rosto ? sobreposicoes.filter((o) => o.motion && ehClean(o.motion.modelo) && frame >= o.from && frame < o.from + o.durationInFrames) : []
  return (from) => {
    const lugar = mexem.length > 0 ? rosto!.trechos.find((t) => from < t.ate)?.lugar : undefined
    if (lugar !== 'cima' && lugar !== 'baixo') return 0
    const emenda = lugar === 'cima' ? rosto!.divisao : 1 - rosto!.divisao
    let y = emenda
    for (const o of mexem) {
      const m = o.motion!
      if (ehClean(m.modelo)) y = alturaNaCena(cenaDoClean({ ...m, modelo: m.modelo }, (frame - o.from) / VIDEO_FPS, o.durationInFrames / VIDEO_FPS, deitado, o.x, o.y), y)
    }
    return y - emenda
  }
}

/** A cena na parte da tela que e dela. Sem rosto no projeto, a tela toda, como sempre. */
function NaArea({ rosto, scene, from, children }: { rosto: NonNullable<RenderProps['rosto']> | null; scene: RenderProps['scenes'][number]; from: number; children: React.ReactNode }) {
  if (!rosto || scene.soRosto === 'aqui') return <>{children}</>
  return (
    <AreaDoAnime rosto={rosto} from={from} lugar={scene.lugar}>
      {children}
    </AreaDoAnime>
  )
}

/** Que fracao da tela a cena ocupa quando o rosto divide com ela: o borrao da transicao e a camera contam por ai. */
function areaDaTransicao(scene: RenderProps['scenes'][number], rosto: NonNullable<RenderProps['rosto']> | null): { w: number; h: number } {
  if (!rosto || !ehDividido(scene.lugar)) return TELA_TODA
  const p = 1 - rosto.divisao
  return scene.lugar === 'cima' || scene.lugar === 'baixo' ? { w: 1, h: p } : { w: p, h: 1 }
}
const TELA_TODA = { w: 1, h: 1 }

/**
 * A transicao de ENTRADA de uma cena, pronta para desenhar. Props sem o campo
 * resolvido (de antes da v1.61) caem no padrao do tipo.
 */
function pontaDe(scene: RenderProps['scenes'][number], borda: boolean): Ponta | null {
  if (scene.transitionInFrames <= 0 || scene.transitionIn === 'cut') return null
  const resolvida = scene.entrada ?? resolverTransicao(scene.transitionIn, undefined, scene.transitionInFrames)
  return { ...resolvida, frames: scene.transitionInFrames, borda }
}

/**
 * A miniatura do bloco atual, viva o video inteiro, so trocando de src.
 *
 * Existe para o preview e mais nada: no render o frame vem pronto do
 * compositor, e nao ha instante nenhum em que o quadro esteja vazio.
 *
 * Qual bloco esta no ar se descobre somando as duracoes e descontando as
 * transicoes -- numa TransitionSeries a emenda SOBREPOE os dois vizinhos, e
 * ignorar isso faria a cama atrasar um pouco mais a cada transicao do video.
 * O desconto mantem a conta alinhada do primeiro ao ultimo bloco.
 */
function CamaDoPreview({ scenes }: { scenes: RenderProps['scenes'] }) {
  const frame = useCurrentFrame()

  if (getRemotionEnvironment().isRendering) return null

  let inicio = 0
  let atual: RenderProps['scenes'][number] | undefined
  for (const [index, scene] of scenes.entries()) {
    // A entrada do primeiro bloco nao sobrepoe nada (e a entrada do video).
    if (index > 0) inicio -= scene.transitionInFrames
    if (frame < inicio + scene.durationInFrames) {
      atual = scene
      break
    }
    inicio += scene.durationInFrames
  }

  const thumb = atual?.thumbnail
  if (!thumb) return null

  /*
   * <img> cru, e nao o <Img> do Remotion: o que se quer aqui e justamente o
   * comportamento nativo de segurar o quadro antigo enquanto o novo carrega.
   * O <Img> do Remotion existe para GARANTIR que a imagem esteja pronta antes
   * de desenhar, que e o oposto -- e no player ele nao espera de qualquer
   * forma.
   */
  return (
    <img
      src={thumb}
      alt=""
      draggable={false}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
      }}
    />
  )
}

/**
 * As sobreposicoes da faixa de video. A faixa de numero maior fica por cima,
 * como nos editores.
 *
 * O arquivo cobre o quadro com `contain` -- um .mov exportado no tamanho do
 * video cai exatamente no lugar em que foi desenhado -- e depois anda e
 * escala pelos controles da faixa. `transparent` faz o render extrair o quadro
 * com o canal alfa: sem ele o fundo vazado viraria preto.
 */
/**
 * A FAIXA DE VIDEO por cima das cenas, por baixo das legendas -- a seta aponta
 * para a cena, e a legenda continua legivel por cima de tudo.
 *
 * Montada como PILHA, da faixa de baixo para a de cima: cada clipe comum entra
 * por cima do que ja ha, e cada CAMADA DE AJUSTE embrulha tudo o que ja ha --
 * por isso ela corrige as cenas e as faixas de baixo, e nao as de cima.
 */
function Pilha({ itens, children }: { itens: RenderProps['sobreposicoes']; children: React.ReactNode }) {
  const ordenadas = [...itens].sort((a, b) => a.faixa - b.faixa)
  let pilha: React.ReactNode = children
  for (const [i, o] of ordenadas.entries()) {
    pilha =
      o.tipo === 'ajuste' ? (
        <CamadaDeAjuste
          key={`ajuste-${i}`}
          from={o.from}
          durationInFrames={o.durationInFrames}
          fadeInFrames={o.fadeInFrames}
          fadeOutFrames={o.fadeOutFrames}
          cor={o.cor}
          transform={o}
          chaves={o.chaves}
          curvaDasChaves={o.curvaDasChaves}
          pontosDasChaves={o.pontosDasChaves}
          efeitos={o.efeitos}
          acabamento={o.acabamento}
          rastro={o.rastro}
        >
          {pilha}
        </CamadaDeAjuste>
      ) : (
        <Fragment key={`camada-${i}`}>
          {o.cartao ? (
            <AtrasDoCartao cartao={o.cartao} from={o.from} duracao={o.durationInFrames}>
              {pilha}
            </AtrasDoCartao>
          ) : o.motion && ehClean(o.motion.modelo) ? (
            <AtrasDoClean motion={{ ...o.motion, modelo: o.motion.modelo }} from={o.from} duracao={o.durationInFrames} x={o.x} y={o.y}>
              {pilha}
            </AtrasDoClean>
          ) : o.motion?.modelo === 'spoiler' ? (
            <AtrasDoSpoiler from={o.from} duracao={o.durationInFrames}>{pilha}</AtrasDoSpoiler>
          ) : (
            pilha
          )}
          <Sequence from={o.from} durationInFrames={o.durationInFrames} layout="none">
            {/* O clipe entra e sai com a transicao dele, por cima do que houver embaixo. */}
            <Transicionada
              entrada={o.entrada ? { ...o.entrada, borda: true } : null}
              saida={o.saida ? { ...o.saida, borda: true } : null}
              duracao={o.durationInFrames}
              semEspelho
            >
              <Sobreposicao o={o} />
            </Transicionada>
          </Sequence>
        </Fragment>
      )
  }
  return <>{pilha}</>
}

/**
 * Um clipe da faixa de video: posicao, escala, GIRO e opacidade fixos, e por
 * dentro deles o MESMO movimento dos blocos (zoom e pan, no ritmo escolhido).
 * O quadro conta a partir do comeco do clipe, entao o movimento atravessa o
 * clipe inteiro, como num bloco.
 */
function Sobreposicao({ o }: { o: RenderProps['sobreposicoes'][number] }) {
  const frame = useCurrentFrame()
  const t = interpolate(frame, [0, Math.max(o.durationInFrames - 1, 1)], [0, 1], {
    easing: easingFor(o.curva, o.pontosDaCurva),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const m = o.efeito === 'nenhum' ? { scale: 1, x: 0, y: 0 } : motionFor(o.efeito, o.intensidade, t)
  // Inteiro na tela (contain) ou cobrindo o quadro todo (cover, "preencher").
  /*
   * PREENCHER A TELA = AUMENTAR ATE COBRIR, sem recortar. Era `object-fit:
   * cover`, que corta o arquivo no tamanho do quadro: movendo depois, a parte
   * cortada nao voltava -- "ele simplesmente corta a imagem e o resto eu nao
   * posso usar". Agora o arquivo entra inteiro (contain) e cresce ate cobrir; o
   * que passa da tela continua la, e aparece se ele mover.
   */
  const { width: W, height: H } = useVideoConfig()
  const quadro = W / H
  const cobrir = o.preencher && !o.cartao ? (o.aspecto > quadro ? o.aspecto / quadro : quadro / o.aspecto) : 1
  const cobre = { width: '100%', height: '100%', objectFit: 'contain' as const }
  const fade = rampaDoFade(frame, o.durationInFrames, o.fadeInFrames, o.fadeOutFrames)
  // Fixo, ou animado pelos quadros-chave (o tempo da chave e desde o inicio do clipe).
  const noTempo = (q: number) => transformNoTempo(o, o.chaves, q / VIDEO_FPS, o.curvaDasChaves, o.pontosDasChaves)
  const v = noTempo(frame)
  // (2.24) O rastro: quanto o clipe anda neste quadro, pela animacao das chaves.
  const anda = o.rastro > 0 && o.chaves !== null && o.chaves.length > 1
  const antes = anda ? noTempo(frame - 0.5) : v
  const depois = anda ? noTempo(frame + 0.5) : v
  return (
    <>
      {/* (2.24) O que fica atras do motion: do tamanho do quadro, parado. */}
      {o.tipo === 'motion' && o.motion && (
        <AbsoluteFill style={{ opacity: o.opacidade * fade }}>
          <FundoDoMotion motion={ehClean(o.motion.modelo) ? { ...o.motion, tamanho: o.motion.tamanho * v.escala } : o.motion} quadro={o.quadro} pagina={o.pagina} duracao={o.durationInFrames} x={v.x} y={v.y} />
        </AbsoluteFill>
      )}
      {/* (2.31) A cena apagada atras do texto. */}
      {o.tipo === 'texto' && o.texto && o.texto.tela > 0 && (
        <AbsoluteFill style={{ opacity: o.opacidade * fade }}>
          <FundoDoTexto texto={o.texto} />
        </AbsoluteFill>
      )}
      <Rastro vx={((depois.x - antes.x) / 100) * W * o.rastro} vy={((depois.y - antes.y) / 100) * H * o.rastro}>
        <AbsoluteFill
          style={{
            transform: `translate(${v.x}%, ${v.y}%) rotate(${v.rotacao}deg) scale(${v.escala})${o.espelhar ? ' scaleX(-1)' : ''}`,
            transformOrigin: o.pivo ? `${o.pivo.x * 100}% ${o.pivo.y * 100}%` : 'center center',
            opacity: o.opacidade * fade,
          }}
        >
          <EmCartao cartao={o.cartao} duracao={o.durationInFrames} aspecto={o.aspecto}>
            {/* Os efeitos andam com o clipe: a area e do quadro dele, antes de mover e escalar. */}
            <ComEfeitos efeitos={o.efeitos} opaco={false}>
              <AbsoluteFill
                style={{ transform: `translate(${m.x}%, ${m.y}%) scale(${m.scale * cobrir})`, transformOrigin: 'center center' }}
              >
                {o.tipo === 'motion' && o.motion ? (
                  <MotionNoVideo id={o.id} motion={o.motion} fala={o.fala} duracao={o.durationInFrames} fonte={o.fonteDoTexto} negritoSintetico={o.negritoSintetico} italicoSintetico={o.italicoSintetico} />
                ) : o.tipo === 'texto' && o.texto ? (
                  <TextoNoVideo id={o.id} texto={o.texto} fala={o.fala?.titulo} duracao={o.durationInFrames} fonte={o.fonteDoTexto} negritoSintetico={o.negritoSintetico} italicoSintetico={o.italicoSintetico} />
                ) : o.tipo === 'video' ? (
                  <ClipeDeVideo
                    src={o.url}
                    transparent
                    esperarNoPlayer={false}
                    trimBefore={o.inicioFrames > 0 ? o.inicioFrames : undefined}
                    velocidade={o.velocidade ?? 1}
                    style={cobre}
                  />
                ) : (
                  <Img src={o.url} style={cobre} />
                )}
              </AbsoluteFill>
            </ComEfeitos>
          </EmCartao>
        </AbsoluteFill>
      </Rastro>
    </>
  )
}

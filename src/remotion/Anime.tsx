import { cabeDosLados } from '@shared/lugar-do-personagem'
import { useId, useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { Cartaz, Muro, Olhar, Perfil, Retrato } from './AnimeCartazes'
import { desenhoEm, ehCartaz, emLinhas, entreLinhas, melhorQuebra, misturar, pose, quebradas, type ImagemDoAnime, type ModeloDeAnime } from '@shared/anime'
import { sorteio } from '@shared/estilo-do-motion'
import { caminho, emKatakana, porEmLinha } from '@shared/letra-do-anime'
import {
  caminhoDe,
  Degrade,
  Faixa,
  Folha,
  Impacto,
  larguraDe,
  Letreiro,
  Linhas,
  Personagem,
  poligono,
  porNaTela,
  Quadro,
  rostoNaTela,
  telaToda,
  Tintas,
  Tiras,
  type Cena,
  type P,
  type PropsDoAnime,
} from './AnimePecas'

/**
 * (2.25) AS CENAS DE ANIME, uma por modelo. As pecas e as regras da casa estao
 * em AnimePecas.tsx; o que e cada coisa, em shared/anime.ts.
 *
 * `c.d` e o DESENHO em que a cena esta (12 por segundo): as entradas sao
 * escritas em desenhos, como numa folha de animacao.
 */

/** O texto quebrado para encher o espaco, e a altura da letra que cabe. */
function encher(texto: string, largura: number, altura: number): { linhas: string[]; corpo: number; entre: number } {
  const entre = entreLinhas(texto, 1.2)
  const linhas = melhorQuebra(texto, largura, altura, larguraDe, entre)
  const corpo = Math.min(...linhas.map((l) => (largura / larguraDe(l)) * 100), altura / (Math.max(1, linhas.length) * entre))
  return { linhas, entre, corpo: Number.isFinite(corpo) ? corpo : 1 }
}

/** A ENTRADA DO PERSONAGEM: a cor chapada, o nome em japones gigante atras, ele na frente. */
function Entrada({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const p = img?.recorte ? porNaTela(c, img, c.deitado ? { x: W * 0.4, y: H * 0.04, w: W * 0.58, h: H * 0.98 } : { x: 0, y: H * 0.1, w: W, h: H * 0.74 }, 1, false, c.deitado ? 0.4 : 0.46) : null
  const yNome = c.deitado ? H * 0.68 : H * 0.7
  const xNome = c.deitado ? W * 0.33 : W / 2
  const alto = Math.min((c.deitado ? 0.22 : 0.135) * H, (((c.deitado ? 0.56 : 0.94) * W) / larguraDe(c.titulo)) * 100)
  const altoKana = Math.min((H * 1.02) / Math.max([...c.jp].length, 1), W * (c.deitado ? 0.34 : 0.72))
  const cai = Math.tan((7 * Math.PI) / 180)
  return (
    <AbsoluteFill style={{ backgroundColor: c.cor }}>
      <Folha c={c}>
        <Letreiro c={c} texto={c.jp} x={c.deitado ? W * 0.05 : W * 0.5 - altoKana * 0.5} y={-c.d * 1.6 * k} altura={altoKana} cor={misturar(c.cor, c.tinta, 0.18)} emPe cada={0} entrada="aparece" />
      </Folha>
      <Degrade c={c} cor={c.tinta} de={[W * 0.1, H * 1.02]} ate={[W * 0.55, H * 0.42]} />
      {!p && img && (
        <Quadro c={c} img={img} forma={[[W * 0.06, H * 0.12], [W * 0.97, H * 0.05], [W * 0.92, H * 0.78], [W * 0.02, H * 0.84]]} borda={14 * k} corDaBorda={c.papel} zoom={1.05 + c.d * 0.002} />
      )}
      {p && img && <Personagem c={c} img={img} p={p} desde={1} de={[W * 0.3, 0]} contorno={c.tinta} sombra={{ x: -30 * k, y: 24 * k, cor: misturar(c.cor, c.tinta, 0.55) }} />}
      <Folha c={c}>
        <Faixa c={c} y={yNome + alto * 0.62} h={alto * 0.86} cor={c.tinta} desde={3} />
        <Faixa c={c} y={yNome + alto * 1.14} h={alto * 0.07} cor={c.papel} desde={5} lado={-1} />
        <Letreiro
          c={c} texto={c.titulo} x={xNome} y={yNome + (W / 2 - xNome) * cai} altura={alto} cor={c.papel} ancora="meio" torto={-7} desde={5} cada={0.6} contorno={0.05}
          sombra={{ x: 9 * k, y: 10 * k, cor: c.cor }} corte={9 + Math.ceil(c.titulo.length * 0.6)}
        />
        {/* O nome em japones em pe, na beirada, como no alto da pagina do manga. */}
        <Letreiro c={c} texto={c.jp} x={W * 0.955} y={H * 0.035} altura={Math.min((c.deitado ? 100 : 170) * k, (H * 0.5) / Math.max(1, [...c.jp].length))} cor={c.papel} emPe ancora="fim" desde={8} contorno={0.1} torto={2} />
        {c.apoio && <Tiras c={c} texto={c.apoio} x={W * 0.07} y={c.deitado ? yNome - 120 * k + W * 0.43 * cai : yNome + alto * 1.42 + W * 0.43 * cai} altura={(c.deitado ? 34 : 40) * k} cor={c.tinta} fundo={c.papel} desde={9 + Math.min(6, c.titulo.length)} />}
      </Folha>
      <Impacto c={c} p={p} img={img} />
    </AbsoluteFill>
  )
}

/** O GOLPE: a lamina parte a tela em duas, e o nome aparece no corte. */
function Golpe({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const torto = c.deitado ? -11 : -19
  const t = Math.tan((torto * Math.PI) / 180)
  const { linhas, corpo, entre } = encher(c.titulo, W * 0.86, H * (c.deitado ? 0.4 : 0.27))
  const abre = pose(c.d - 4, [0.25, 1.12, 0.97, 1]) ?? 0
  const v = ((corpo * entre * linhas.length + 70 * k) / 2) * abre + Math.max(0, c.d - 7) * 0.5 * k
  const cy = H * 0.5
  const em = (x: number, s: number): number => cy + (x - W / 2) * t + s
  const longe = W + 200
  const meia = (s: -1 | 1): P[] =>
    s < 0 ? [[-200, -H], [longe, -H], [longe, em(longe, -v)], [-200, em(-200, -v)]] : [[-200, em(-200, v)], [longe, em(longe, v)], [longe, H * 2], [-200, H * 2]]
  const corre = pose(c.d, [0.5, 1]) ?? 1
  const fio = (c.d === 1 ? 26 : 10) * k
  return (
    <AbsoluteFill style={{ backgroundColor: c.cor }}>
      <Linhas c={c} cor={misturar(c.cor, c.tinta, 0.2)} alvo={[W * 0.5, cy]} vazio={0.02} quantas={60} />
      <Folha c={c}>
        {linhas.map((l, i) => (
          <Letreiro
            key={i} c={c} texto={l} x={W / 2} y={cy - (linhas.length * corpo * entre) / 2 + i * corpo * entre + corpo * 0.1} altura={corpo} cor={c.papel} ancora="meio" torto={torto}
            desde={6 + Math.floor(linhas.slice(0, i).join(' ').length / 2)} cada={0.5} contorno={0.06} sombra={{ x: 10 * k, y: 12 * k, cor: c.tinta }}
          />
        ))}
      </Folha>
      {img &&
        ([-1, 1] as const).map((s) => {
          const anda = s * abre * 46 * k
          return (
            <AbsoluteFill key={s} style={{ transform: `translate(${anda.toFixed(1)}px, ${(anda * t).toFixed(1)}px)` }}>
              <AbsoluteFill style={{ clipPath: poligono(meia(s)) }}>
                <AbsoluteFill style={{ transform: 'scale(1.12)' }}>
                  <Quadro c={c} img={img} forma={telaToda(c)} zoom={1.02} filtro={c.d < 4 ? 'cel' : 'duo'} desloca={[0, s * v * 0.35]} />
                </AbsoluteFill>
              </AbsoluteFill>
              {abre > 0 && (
                <Folha c={c}>
                  <path d={caminhoDe([[-200, em(-200, s * v)], [longe, em(longe, s * v)], [longe, em(longe, s * (v + 13 * k))], [-200, em(-200, s * (v + 13 * k))]], c.linha + s, 2 * k)} fill={c.tinta} />
                </Folha>
              )}
            </AbsoluteFill>
          )
        })}
      {c.jp && abre > 0.9 && (
        <Folha c={c}>
          <Letreiro c={c} texto={c.jp} x={W * 0.95} y={em(W * 0.72, -v) - 150 * k} altura={78 * k} cor={c.papel} ancora="fim" torto={torto} desde={10} contorno={0.08} />
        </Folha>
      )}
      {/* A lamina: um fio de luz que atravessa a tela antes de o corte abrir. */}
      {c.d < 4 && (
        <>
          {c.d === 2 && <AbsoluteFill style={{ backgroundColor: '#ffffff', mixBlendMode: 'difference' }} />}
          <Folha c={c}>
            <path d={`M-60 ${em(-60, 0)}L${W * corre * 0.6} ${em(W * corre * 0.6, -fio)}L${(W + 60) * corre} ${em((W + 60) * corre, 0)}L${W * corre * 0.6} ${em(W * corre * 0.6, fio)}Z`} fill={c.d === 2 ? c.tinta : c.papel} />
          </Folha>
        </>
      )}
    </AbsoluteFill>
  )
}

/** A PAGINA DE MANGA: os quadros batem um a um, e o personagem sai do ultimo. */
function Manga({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const outra = c.b ?? c.a
  if (!img || !outra) return <AbsoluteFill style={{ backgroundColor: c.papel }} />
  const m = 34 * k
  const g = 13 * k
  // O corte entre os quadros e sempre torto, como na pagina de luta.
  const q: { forma: P[]; img: ImagemDoAnime; foco: { x: number; y: number }; zoom: number }[] = c.deitado
    ? [
        { forma: [[m, m], [W * 0.36 - g, m], [W * 0.31 - g, H * 0.56 - g], [m, H * 0.5 - g]], img, foco: img.rosto, zoom: 2.1 },
        { forma: [[m, H * 0.5 + g], [W * 0.31 - g, H * 0.56 + g], [W * 0.27 - g, H - m], [m, H - m]], img: outra, foco: c.b ? outra.rosto : { x: outra.rosto.x, y: outra.rosto.y + 0.22 }, zoom: c.b ? 1.4 : 2.6 },
        { forma: [[W * 0.36 + g, m], [W - m, m], [W - m, H - m], [W * 0.27 + g, H - m]], img, foco: img.rosto, zoom: 1 },
      ]
    : [
        { forma: [[m, m], [W - m, m], [W - m, H * 0.19], [m, H * 0.245]], img, foco: img.rosto, zoom: 1.7 },
        { forma: [[m, H * 0.245 + 2 * g], [W * 0.43 - g, H * 0.222 + 2 * g], [W * 0.35 - g, H * 0.5], [m, H * 0.475]], img: outra, foco: { x: outra.rosto.x - 0.2, y: outra.rosto.y + 0.12 }, zoom: c.b ? 1.25 : 1.9 },
        { forma: [[W * 0.43 + g, H * 0.222 + 2 * g], [W - m, H * 0.19 + 2 * g], [W - m, H * 0.545], [W * 0.35 + g, H * 0.5]], img: outra, foco: outra.rosto, zoom: c.b ? 1.4 : 1.1 },
        { forma: [[m, H * 0.475 + 2 * g], [W - m, H * 0.545 + 2 * g], [W - m, H - m], [m, H - m]], img, foco: img.rosto, zoom: 1 },
      ]
  const ultimo = q.length - 1
  const u = q[ultimo]!.forma
  const topo = Math.min(...u.map((x) => x[1]))
  const esq = Math.min(...u.map((x) => x[0]))
  const dir = Math.max(...u.map((x) => x[0]))
  const passa = c.deitado ? 0 : H * 0.08
  const solto = img.recorte ? porNaTela(c, img, { x: esq, y: topo - passa, w: dir - esq, h: H - topo + passa }, 1, false, 1, { janela: { x: esq, y: 0, w: dir - esq, h: H - m } }) : null
  // Mais largo que o quadro, ele nao sai por cima: os lados cortariam o cabelo em linha reta.
  const livre = solto !== null && cabeDosLados(solto, esq, dir, 0.12)
  const noQuadro = { x: esq, y: topo, w: dir - esq, h: H - m - topo }
  const p = livre ? solto : img.recorte ? porNaTela(c, img, noQuadro, 1, false, 1, { janela: noQuadro }) : null
  const fim = ultimo * 2 + 1
  const linhas = quebradas(c.titulo, c.deitado ? 20 : 17, 4)
  const largo = Math.max(...linhas.map(larguraDe), 1)
  const corpo = Math.min(60 * k, ((W * (c.deitado ? 0.4 : 0.72)) / largo) * 100)
  const caixa = { w: (largo * corpo) / 100 + 60 * k, h: linhas.length * corpo * 1.5 + 44 * k, x: c.deitado ? W * 0.33 : m + 30 * k }
  const yCaixa = H - m - caixa.h - 46 * k
  return (
    <AbsoluteFill style={{ backgroundColor: c.papel }}>
      {q.map((x, i) => {
        const d = c.d - (i === ultimo ? fim : i * 2)
        const s = pose(d, [1.1, 0.985, 1])
        if (s === null) return null
        const vivo = i === ultimo
        return (
          <AbsoluteFill key={i} style={{ transform: s !== 1 ? `scale(${s})` : undefined, transformOrigin: `${x.forma[0]![0]}px ${x.forma[0]![1]}px` }}>
            {vivo && p ? (
              <>
                <AbsoluteFill style={{ clipPath: poligono(x.forma), backgroundColor: c.cor }}>
                  <Linhas c={c} cor={c.tinta} alvo={[p.x + p.w * 0.5, p.y + p.h * 0.35]} vazio={0.2} quantas={80} />
                </AbsoluteFill>
                <Folha c={c}>
                  <path d={caminhoDe(x.forma, c.linha, 2 * k)} fill="none" stroke={c.tinta} strokeWidth={9 * k} />
                </Folha>
              </>
            ) : (
              <Quadro c={c} img={x.img} forma={x.forma} foco={x.foco} zoom={x.zoom + d * 0.004} reticula={!vivo} borda={9 * k} />
            )}
            {d === 0 && <AbsoluteFill style={{ clipPath: poligono(x.forma), backgroundColor: c.tinta }} />}
          </AbsoluteFill>
        )
      })}
      {p && c.d > fim && (
        // Ele sai do quadro por cima, e fica preso embaixo e dos lados.
        <AbsoluteFill style={{ clipPath: poligono(livre ? [[esq, -50], [dir, -50], [dir, H - m], [esq, H - m]] : u) }}>
          <Personagem c={c} img={img} p={p} desde={fim + 1} de={[0, 80 * k]} sombra={{ x: 16 * k, y: 12 * k, cor: c.tinta }} />
        </AbsoluteFill>
      )}
      <Folha c={c}>
        {p && !livre && c.d > fim && <path d={caminhoDe(u, c.linha, 2 * k)} fill="none" stroke={c.tinta} strokeWidth={9 * k} />}
        {c.jp && <Letreiro c={c} texto={c.jp} x={c.deitado ? W * 0.95 : W * 0.92} y={c.deitado ? H * 0.07 : H * 0.575} altura={Math.min((c.deitado ? 108 : 116) * k, (H * 0.36) / Math.max(1, c.jp.length))} cor={c.papel} emPe ancora="fim" desde={fim + 3} contorno={0.09} torto={5} />}
        {c.d >= fim + 4 && (
          <>
            <path d={caminhoDe([[caixa.x, yCaixa], [caixa.x + caixa.w, yCaixa - 8 * k], [caixa.x + caixa.w + 6 * k, yCaixa + caixa.h], [caixa.x - 6 * k, yCaixa + caixa.h + 5 * k]], c.linha, 2 * k)} fill={c.papel} stroke={c.tinta} strokeWidth={7 * k} />
            {linhas.map((l, i) => (
              <Letreiro key={i} c={c} texto={l} x={caixa.x + 26 * k} y={yCaixa + 34 * k + i * corpo * 1.5} altura={corpo} cor={c.tinta} entrada="aparece" desde={fim + 5 + i * 3} cada={0.34} />
            ))}
          </>
        )}
      </Folha>
    </AbsoluteFill>
  )
}

/** A PALAVRA QUE ENCHE A TELA: cada linha do tamanho da largura, a cena em reticula atras. */
function Palavra({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const util = W * 0.93
  const altoUtil = H * (c.deitado ? 0.8 : 0.62)
  const entre = entreLinhas(c.titulo, 1.27)
  const linhas = melhorQuebra(c.titulo, util, altoUtil, larguraDe, entre)
  const cheias = linhas.map((l) => (util / larguraDe(l)) * 100)
  const cabe = Math.min(1, altoUtil / cheias.reduce((s, a) => s + a * entre, 0))
  const total = cheias.reduce((s, a) => s + a * cabe * entre, 0)
  const destaques = new Set([...c.titulo.matchAll(/\*([^*]+)\*/g)].flatMap((m) => m[1]!.split(/\s+/)))
  const marcada = linhas.findIndex((l) => l.split(' ').some((x) => destaques.has(x)))
  const destaque = useMemo(() => ({ palavras: new Set([...c.titulo.matchAll(/\*([^*]+)\*/g)].flatMap((m) => m[1]!.split(/\s+/))), cor: c.cor }), [c.titulo, c.cor])
  let y = (H - total) / 2
  let palavra = 0
  const horas = linhas.map((l, i) => {
    const dita = c.fala?.[palavra]
    palavra += l.split(' ').length
    return dita !== undefined ? Math.max(1, Math.round(dita * 12)) : 2 + i * 4
  })
  const ultima = horas.reduce((m, h, i) => (c.d >= h && (m < 0 || h >= horas[m]!) ? i : m), -1)
  // Cada linha que bate empurra a tela toda.
  const desde = ultima >= 0 ? c.d - horas[ultima]! : 9
  const tranco = pose(desde, [26, -14, 7, -3, 0]) ?? 0
  // So na primeira e na ultima palavra: piscar a cada batida cansa e pode fazer mal a quem e sensivel a luz.
  const pisca = desde === 0 && (ultima === 0 || ultima === horas.length - 1)
  return (
    <AbsoluteFill style={{ backgroundColor: pisca ? c.papel : c.cor }}>
      <AbsoluteFill style={{ backgroundColor: pisca ? c.papel : c.cor, transform: `translateY(${(tranco * k).toFixed(1)}px) scale(${1 + (pose(desde, [0.07, 0.04, 0.022, 0.01, 0]) ?? 0)})` }}>
        {img && (
          <AbsoluteFill style={{ mixBlendMode: 'multiply', filter: pisca ? 'invert(1)' : undefined }}>
            <Quadro c={c} img={img} forma={telaToda(c)} zoom={1.1 + c.d * 0.004} reticula />
          </AbsoluteFill>
        )}
        <Linhas c={c} cor={c.tinta} alvo={[W / 2, H / 2]} vazio={0.42} quantas={90} />
        <Folha c={c}>
          {linhas.map((l, i) => {
            const alto = cheias[i]! * cabe
            const onde = y
            y += alto * entre
            const s = pose(c.d - horas[i]!, [1.5, 0.95, 1.02, 1])
            if (s === null) return null
            return (
              <g key={i} transform={`translate(${W / 2} ${onde + alto / 2}) scale(${s}) translate(${-W / 2} ${-onde - alto / 2})`}>
                <Letreiro
                  c={c} texto={l} x={W / 2} y={onde} altura={alto} cor={c.papel} destaque={destaque} ancora="meio" entrada="aparece" cada={0} contorno={0.075}
                  sombra={{ x: 14 * k, y: 16 * k, cor: c.tinta }} torto={(i % 2 ? 1 : -1) * 2.2} corte={i === marcada ? horas[i]! + 5 : null}
                />
              </g>
            )
          })}
          {c.jp && <Letreiro c={c} texto={c.jp} x={W * 0.95} y={H * (c.deitado ? 0.05 : 0.07)} altura={Math.min((c.deitado ? 90 : 120) * k, (W * 90) / larguraDe(c.jp))} cor={c.papel} ancora="fim" torto={-6} desde={Math.max(...horas) + 3} contorno={0.08} />}
        </Folha>
      </AbsoluteFill>
      {c.d === 0 && <AbsoluteFill style={{ backgroundColor: c.papel }} />}
    </AbsoluteFill>
  )
}

/** O DUELO: a tela rasgada na diagonal, um de cada lado, e o raio no meio. */
function Duelo({ c }: { c: Cena }) {
  const { W, H, k } = c
  const [a, b]: [P, P] = c.deitado ? [[W * 0.58, 0], [W * 0.42, H]] : [[0, H * 0.56], [W, H * 0.44]]
  const junta = pose(c.d - 1, [0.35, 0.06, -0.02, 0]) ?? 1
  const lado = (img: ImagemDoAnime | null, s: -1 | 1): React.ReactNode => {
    const forma: P[] = c.deitado ? (s < 0 ? [[0, 0], a, b, [0, H]] : [a, [W, 0], [W, H], b]) : s < 0 ? [[0, 0], [W, 0], b, a] : [a, b, [W, H], [0, H]]
    const area = c.deitado ? { x: s < 0 ? 0 : W * 0.46, y: H * 0.04, w: W * 0.54, h: H * 0.96 } : { x: 0, y: s < 0 ? H * 0.02 : H * 0.42, w: W, h: H * (s < 0 ? 0.54 : 0.58) }
    const cor = s < 0 ? c.cor : c.cor2
    // A metade dele, ate onde a diagonal chega mais longe: o corte some atras dela.
    const metade = c.deitado ? { x: s < 0 ? 0 : W * 0.42, y: 0, w: W * 0.58, h: H } : { x: 0, y: s < 0 ? 0 : H * 0.44, w: W, h: H * 0.56 }
    const p = img?.recorte ? porNaTela(c, img, area, 1.02, s > 0, 1, { janela: metade }) : null
    const anda = junta * (c.deitado ? W : H) * 0.5 * s
    return (
      <AbsoluteFill
        style={
          junta < 0
            ? // O encontrao: a metade cresce para o meio, presa na borda. Andando, abria uma fresta atras dela.
              { transform: c.deitado ? `scaleX(${1 - junta})` : `scaleY(${1 - junta})`, transformOrigin: c.deitado ? (s < 0 ? '0 50%' : '100% 50%') : s < 0 ? '50% 0' : '50% 100%' }
            : { transform: c.deitado ? `translateX(${anda.toFixed(1)}px)` : `translateY(${anda.toFixed(1)}px)` }
        }
      >
        <AbsoluteFill style={{ clipPath: poligono(forma), backgroundColor: cor }}>
          {p && img ? (
            <>
              <Linhas c={{ ...c, linha: c.linha + (s > 0 ? 50 : 0) }} cor={misturar(cor, c.tinta, 0.3)} alvo={[area.x + area.w / 2, area.y + area.h * 0.4]} vazio={0.16} quantas={60} />
              <Personagem c={c} img={img} p={p} desde={1} de={[s * W * 0.2, 0]} sombra={{ x: -s * 26 * k, y: 20 * k, cor: c.tinta }} />
            </>
          ) : (
            img && <Quadro c={c} img={img} forma={forma} />
          )}
        </AbsoluteFill>
      </AbsoluteFill>
    )
  }
  const nome = (t: string, s: -1 | 1): React.ReactNode => {
    const alto = Math.min((c.deitado ? 0.15 : 0.085) * H, ((W * (c.deitado ? 0.4 : 0.8)) / larguraDe(t)) * 100)
    const y = c.deitado ? H * 0.8 : s < 0 ? H * 0.06 : H * 0.93 - alto
    const x = s < 0 ? W * 0.05 : W * 0.95
    return <Letreiro c={c} texto={t} x={x} y={y} altura={alto} cor={c.papel} ancora={s < 0 ? 'inicio' : 'fim'} torto={-4} desde={s < 0 ? 8 : 11} contorno={0.08} sombra={{ x: 9 * k, y: 10 * k, cor: c.tinta }} />
  }
  // O raio: quebra em outro lugar a cada dois desenhos.
  const raio = (grosso: number): P[] => {
    const r = sorteio(c.linha + 3, 15)
    const ida: P[] = []
    const volta: P[] = []
    const [nx, ny] = c.deitado ? [1, 0.15] : [0.1, 1]
    for (let i = 0; i <= 9; i++) {
      const u = (i / 9) * 1.1 - 0.05
      const px = a[0] + (b[0] - a[0]) * u
      const py = a[1] + (b[1] - a[1]) * u
      const z = (r() - 0.5) * 110 * k
      const g = grosso * (0.5 + r())
      ida.push([px + nx * (z + g), py + ny * (z + g)])
      volta.unshift([px + nx * (z - g), py + ny * (z - g)])
    }
    return [...ida, ...volta]
  }
  const vs = pose(c.d - 5, [2.6, 0.86, 1.06, 1])
  const tamanho = (c.deitado ? 230 : 250) * k
  return (
    <AbsoluteFill style={{ backgroundColor: c.tinta }}>
      {lado(c.a, -1)}
      {lado(c.b ?? c.a, 1)}
      {c.d >= 3 && (
        <Folha c={c}>
          <path d={caminhoDe(raio(26 * k))} fill={c.tinta} />
          <path d={caminhoDe(raio(11 * k))} fill={c.papel} />
          {vs !== null && (
            <g transform={`translate(${W / 2} ${H / 2}) scale(${vs}) translate(${-W / 2} ${-H / 2})`}>
              <Letreiro c={c} texto="VS" x={W / 2} y={H / 2 - tamanho / 2} altura={tamanho} cor={c.papel} ancora="meio" entrada="aparece" cada={0} torto={-6} contorno={0.1} sombra={{ x: 14 * k, y: 16 * k, cor: c.tinta }} corte={9} />
            </g>
          )}
          {nome(c.titulo, -1)}
          {nome(c.apoio, 1)}
        </Folha>
      )}
      {(c.d === 0 || c.d === 5) && <AbsoluteFill style={{ backgroundColor: c.d === 0 ? c.tinta : c.papel }} />}
    </AbsoluteFill>
  )
}

/** A POSICAO: o numero do tamanho da tela, com a cena dentro dele, e o personagem saindo. */
function PostoDaLista({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const n = c.extra || '1'
  const alto = Math.min(H * (c.deitado ? 0.92 : 0.6), ((W * (c.deitado ? 0.5 : 0.9)) / larguraDe(n)) * 100)
  const e = alto / 100
  const { letras, largura } = porEmLinha(n, 6)
  const x0 = c.deitado ? W * 0.05 : (W - largura * e) / 2
  const y0 = c.deitado ? H * 0.04 : H * 0.07
  const s = pose(c.d - 1, [1.5, 0.94, 1.02, 1])
  const p = img?.recorte ? porNaTela(c, img, c.deitado ? { x: W * 0.36, y: H * 0.08, w: W * 0.62, h: H * 0.94 } : { x: 0, y: H * 0.24, w: W, h: H * 0.58 }) : null
  const d = letras.map((l) => caminho(l.formas.map((f) => f.map(([x, y]) => [x0 + (x + l.x - y * 0.16 + 8) * e, y0 + y * e] as const)), c.linha, 1.2 * k)).join('')
  const util = W * (c.deitado ? 0.6 : 0.92)
  const { linhas, corpo, entre } = encher(c.titulo, util, H * (c.deitado ? 0.24 : 0.15))
  const pilha = linhas.length * corpo * entre
  const yNome = H * (c.deitado ? 0.66 : 0.75)
  return (
    <AbsoluteFill style={{ backgroundColor: c.tinta }}>
      <Linhas c={c} cor={misturar(c.tinta, c.cor, 0.34)} alvo={[W / 2, H * 0.4]} vazio={0.2} quantas={70} />
      {s !== null && (
        <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: `${x0 + (largura * e) / 2}px ${y0 + alto / 2}px` }}>
          <Folha c={c}>
            <path d={d} fill={c.cor} transform={`translate(${-18 * k} ${18 * k})`} />
            <path d={d} fill={c.papel} stroke={c.papel} strokeWidth={20 * k} />
          </Folha>
          {img && (
            <AbsoluteFill style={{ clipPath: `path('${d}')` }}>
              <Quadro c={c} img={img} forma={[[x0 - 12 * e, y0], [x0 + (largura + 12) * e, y0], [x0 + (largura + 12) * e, y0 + alto], [x0 - 12 * e, y0 + alto]]} filtro="duo" zoom={1.5 + c.d * 0.004} />
            </AbsoluteFill>
          )}
        </AbsoluteFill>
      )}
      {p && img && <Personagem c={c} img={img} p={p} desde={4} de={[W * 0.35, 0]} sombra={{ x: -24 * k, y: 20 * k, cor: c.tinta }} />}
      <Folha c={c}>
        <Faixa c={c} y={yNome + pilha / 2} h={pilha + 40 * k} cor={c.cor} desde={6} torto={-4} />
        {linhas.map((l, i) => (
          <Letreiro key={i} c={c} texto={l} x={c.deitado ? W * 0.36 : W / 2} y={yNome + i * corpo * entre + corpo * 0.1} altura={corpo} cor={c.papel} ancora="meio" torto={-4} desde={8 + i * 3} cada={0.5} contorno={0.07} />
        ))}
        {c.apoio && <Tiras c={c} texto={c.apoio} x={W * 0.06} y={yNome + pilha + (c.deitado ? 80 : 90) * k} altura={(c.deitado ? 32 : 38) * k} cor={c.tinta} fundo={c.papel} desde={14} torto={-4} />}
      </Folha>
      <Impacto c={c} p={p} img={img} />
    </AbsoluteFill>
  )
}

/** O CARTAO DE EPISODIO: o sol chapado, o personagem em tres tintas, e o titulo. Quieto. */
function Episodio({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const raio = (c.deitado ? 0.4 : 0.4) * Math.min(W, H)
  const cx = c.deitado ? W * 0.7 : W * 0.5
  const cy = c.deitado ? H * 0.52 : H * 0.36
  const s = pose(c.d, [0.2, 0.9, 1.04, 1]) ?? 1
  const solto = img?.recorte ? porNaTela(c, img, { x: cx - raio, y: cy - raio * 1.25, w: raio * 2, h: raio * 2.25 }, 1, false, 1, { janela: { x: cx - raio, y: 0, w: raio * 2, h: cy + raio } }) : null
  // So passa do sol quem cabe entre os lados dele; o resto fica dentro, inteiro na roda.
  const passaDoSol = solto !== null && cabeDosLados(solto, cx - raio, cx + raio, 0.14)
  const noSol = { x: cx - raio, y: cy - raio, w: raio * 2, h: raio * 2 }
  const p = passaDoSol ? solto : img?.recorte ? porNaTela(c, img, noSol, 1, false, 1, { janela: noSol }) : null
  const util = W * (c.deitado ? 0.41 : 0.88)
  const { linhas, corpo: livre, entre } = encher(c.titulo, util, H * (c.deitado ? 0.5 : 0.25))
  const corpo = Math.min(livre, 230 * k)
  const xT = W * (c.deitado ? 0.05 : 0.06)
  const yT = c.deitado ? H * 0.52 - (linhas.length * corpo * entre) / 2 : H * 0.67
  // Muitos lados, e nao um circulo perfeito: o sol tambem e desenhado a mao.
  const r = sorteio(c.semente, 33)
  const sol: P[] = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2
    const q = raio * s * (1 + (r() - 0.5) * 0.01)
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]
  })
  return (
    <AbsoluteFill style={{ backgroundColor: c.papel }}>
      <Folha c={c}>
        <path d={caminhoDe(sol, c.linha, 1.6 * k)} fill={c.cor} />
      </Folha>
      <Degrade c={c} cor={c.cor} de={[W * 0.95, H * 1.1]} ate={[W * 0.6, H * 0.66]} />
      {p && img ? (
        // Preso no sol por baixo, livre por cima: a cabeca passa da borda.
        <AbsoluteFill style={{ clipPath: passaDoSol ? `path('M${cx - raio} ${cy}V-200H${cx + raio}V${cy}A${raio} ${raio} 0 0 1 ${cx - raio} ${cy}Z')` : poligono(sol) }}>
          <Personagem c={c} img={img} p={p} desde={3} de={[0, 120 * k]} filtro="cel" contorno={c.tinta} vida={1.4} />
        </AbsoluteFill>
      ) : (
        img && (
          <AbsoluteFill style={{ clipPath: `circle(${(raio * s * 0.94).toFixed(1)}px at ${cx}px ${cy}px)` }}>
            <Quadro c={c} img={img} forma={[[cx - raio, cy - raio], [cx + raio, cy - raio], [cx + raio, cy + raio], [cx - raio, cy + raio]]} filtro="tinta" zoom={1.1 + c.d * 0.003} />
          </AbsoluteFill>
        )
      )}
      <Folha c={c}>
        {c.apoio && <Tiras c={c} texto={c.apoio} x={xT} y={yT - 108 * k} altura={(c.deitado ? 38 : 44) * k} cor={c.papel} fundo={c.tinta} desde={6} torto={0} />}
        {linhas.map((l, i) => (
          <Letreiro key={i} c={c} texto={l} x={xT} y={yT + i * corpo * entre} altura={corpo} cor={c.tinta} desde={8 + i * 4} corte={i === linhas.length - 1 ? 13 + i * 4 + l.length : null} />
        ))}
        {c.jp && <Letreiro c={c} texto={c.jp} x={W * 0.95} y={H * 0.04} altura={Math.min((c.deitado ? 60 : 84) * k, (H * 0.5) / Math.max(1, c.jp.length))} cor={c.tinta} emPe ancora="fim" desde={10} entrada="aparece" />}
      </Folha>
    </AbsoluteFill>
  )
}

/** Um retangulo amaciado: no balao cabe mais texto assim do que num circulo. */
const amaciado = (a: number): number => (Math.abs(Math.cos(a)) ** 3.2 + Math.abs(Math.sin(a)) ** 3.2) ** (-1 / 3.2)

/** A FALA: o balao de grito, com a ponta no rosto de quem fala. */
function Fala({ c }: { c: Cena }) {
  const { W, H, k } = c
  const img = c.a
  const larg = W * (c.deitado ? 0.44 : 0.84)
  const entre = entreLinhas(c.titulo, 1.34)
  let linhas: string[] = []
  let corpo = 0
  for (let m = 8; m < 34; m++) {
    const l = emLinhas(c.titulo, m)
    const q = Math.min(((larg * 0.8) / Math.max(...l.map(larguraDe), 1)) * 100, (H * (c.deitado ? 0.5 : 0.24)) / (Math.max(1, l.length) * entre), 120 * k)
    if (q > corpo) {
      corpo = q
      linhas = l
    }
  }
  const alto = linhas.length * corpo * entre
  const cx = c.deitado ? W * 0.27 : W * 0.5
  const cy = c.deitado ? H * 0.38 : H * 0.22
  const p = img?.recorte ? porNaTela(c, img, c.deitado ? { x: W * 0.42, y: H * 0.06, w: W * 0.58, h: H * 0.94 } : { x: 0, y: H * (img.toca.c ? 0.26 : 0.36), w: W, h: H * (img.toca.c ? 0.74 : 0.64) }) : null
  const rosto: P = p && img ? rostoNaTela(img, p) : [W * 0.55, H * 0.62]
  const rx = larg / 2
  const ry = alto / 2 + 80 * k
  const r = sorteio(c.semente + Math.floor(c.linha / 2), 19)
  const pontas = 22
  const alvo = Math.atan2(rosto[1] - cy, rosto[0] - cx)
  const maisPerto = Math.round((((alvo + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * pontas) % pontas
  const balao: P[] = []
  for (let i = 0; i < pontas; i++) {
    const a = (i / pontas) * Math.PI * 2
    const fora = i === maisPerto ? 1.55 : 1.1 + r() * 0.16
    const m = a + Math.PI / pontas
    balao.push([cx + Math.cos(a) * rx * amaciado(a) * fora, cy + Math.sin(a) * ry * amaciado(a) * fora])
    balao.push([cx + Math.cos(m) * rx * amaciado(m) * 0.95, cy + Math.sin(m) * ry * amaciado(m) * 0.95])
  }
  const s = pose(c.d - 4, [0.4, 1.12, 0.97, 1])
  return (
    <AbsoluteFill style={{ backgroundColor: c.cor }}>
      {img && !p && <Quadro c={c} img={img} forma={telaToda(c)} filtro="duo" zoom={1.1 + c.d * 0.002} />}
      {p && <Degrade c={c} cor={misturar(c.cor, c.tinta, 0.55)} de={[W * 0.9, H * 1.05]} ate={[W * 0.3, H * 0.3]} />}
      <Linhas c={c} cor={c.tinta} alvo={rosto} vazio={0.36} quantas={90} />
      {p && img && <Personagem c={c} img={img} p={p} desde={1} de={[0, H * 0.12]} sombra={{ x: -26 * k, y: 18 * k, cor: c.tinta }} />}
      {s !== null && (
        <Folha c={c}>
          <g transform={`translate(${cx} ${cy}) scale(${s}) translate(${-cx} ${-cy})`}>
            <path d={caminhoDe(balao)} fill={c.tinta} transform={`translate(${12 * k} ${14 * k})`} />
            <path d={caminhoDe(balao)} fill={c.papel} stroke={c.tinta} strokeWidth={11 * k} strokeLinejoin="miter" />
          </g>
          {linhas.map((l, i) => (
            <Letreiro key={i} c={c} texto={l} x={cx} y={cy - alto / 2 + i * corpo * entre + corpo * 0.18} altura={corpo} cor={c.tinta} ancora="meio" entrada="aparece" desde={6 + Math.floor(linhas.slice(0, i).join('').length / 3)} cada={0.34} />
          ))}
          {c.apoio && <Tiras c={c} texto={c.apoio} x={W * 0.06} y={H * 0.92} altura={46 * k} cor={c.papel} fundo={c.tinta} desde={10} torto={-4} />}
        </Folha>
      )}
      <Impacto c={c} p={p} img={img} />
    </AbsoluteFill>
  )
}

/** O som escrito na tela, como no manga, quando ele nao escolhe outro. */
const SOM_DO_MODELO: Partial<Record<ModeloDeAnime, string>> = { golpe: 'ズバッ', manga: 'ドン！', impacto: 'ゴゴゴ', duelo: '', posto: '', episodio: '', fala: '' }

/** Os que escrevem o nome dele em katakana sozinhos. */
export const NOME_EM_JAPONES: ReadonlySet<string> = new Set(['entrada', 'cartaz', 'perfil', 'muro', 'olhar', 'retrato'])

const CENAS: Record<ModeloDeAnime, (p: { c: Cena }) => React.ReactNode> = { entrada: Entrada, golpe: Golpe, manga: Manga, impacto: Palavra, duelo: Duelo, posto: PostoDaLista, episodio: Episodio, fala: Fala, cartaz: Cartaz, perfil: Perfil, muro: Muro, olhar: Olhar, retrato: Retrato }

export function CenaDeAnime({ duracao, ...m }: PropsDoAnime & { duracao: number }) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const id = `an${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const k = Math.min(W, H) / 1080
  const d = desenhoEm(frame)
  const n = Math.max(1, desenhoEm(duracao - 1) + 1)
  const c: Cena = {
    ...m,
    // O asterisco de destaque so a palavra gigante le; nas outras ele sai.
    titulo: (m.modelo === 'impacto' ? m.titulo : m.titulo.replace(/\*/g, '')).trim() || ' ',
    jp: m.jp === '-' ? '' : m.jp || (ehCartaz(m.modelo) && (m.kanji || m.titulo.trim().split(/\s+/).length > 2) ? '' : NOME_EM_JAPONES.has(m.modelo) ? emKatakana(m.titulo) : (SOM_DO_MODELO[m.modelo] ?? '')),
    // Pagina escura: o papel e a tinta trocam de lugar, e a composicao continua a mesma.
    ...(m.escura ? { papel: m.tinta, tinta: m.papel } : {}),
    W, H, k, d, n, linha: Math.floor(d / 2), deitado: W > H, id,
  }
  const Cena = CENAS[m.modelo]
  if (ehCartaz(m.modelo)) {
    // A SAIDA CALMA: a pagina sobe e mostra o video que continuava embaixo dela.
    const sobe = m.sair && n - 1 - d < 5 ? [1, 0.9, 0.62, 0.28, 0.07][n - 1 - d]! : 0
    return (
      <AbsoluteFill style={{ overflow: 'hidden' }}>
        <Tintas c={c} />
        <AbsoluteFill style={{ transform: sobe ? `translateY(${(-sobe * H * 1.02).toFixed(1)}px)` : undefined, boxShadow: sobe ? `0 0 ${60 * k}px rgba(0,0,0,.45)` : undefined, overflow: 'hidden' }}>
          <Cena c={c} />
        </AbsoluteFill>
      </AbsoluteFill>
    )
  }
  // A SAIDA: a tela e rasgada na diagonal e a cena de verdade aparece, em quatro desenhos.
  const falta = n - 1 - d
  const abre = m.sair && falta < 4 ? [1.12, 0.8, 0.42, 0.1][falta]! : 0
  const inclina = W * 0.45
  const corte = (folga: number): P[] => {
    const x = (W + inclina) * (1 - abre) + folga
    return [[-300, -50], [x, -50], [x - inclina, H + 50], [-300, H + 50]]
  }
  return (
    <AbsoluteFill style={{ overflow: 'hidden' }}>
      <Tintas c={c} />
      {abre > 0 && <AbsoluteFill style={{ clipPath: poligono(corte(60 * k)), backgroundColor: c.tinta }} />}
      <AbsoluteFill style={{ clipPath: abre > 0 ? poligono(corte(0)) : undefined }}>
        <Cena c={c} />
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

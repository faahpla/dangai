import { ImagePlus, ScanFace } from 'lucide-react'
import { useProject } from '@/store/project'
import { caixaDoAnime, CANTOS_DA_JANELA, ehCapaDoRosto, ehDividido, lugarDoBloco, type CantoDaJanela, type LugarDoRosto, type RostoDoProjeto } from '@shared/rosto'
import { EscolhaDoLugar } from './LugaresDoRosto'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'

const NOMES_DOS_CANTOS: Record<CantoDaJanela, string> = {
  'cima-esquerda': '↖',
  'cima-direita': '↗',
  'baixo-esquerda': '↙',
  'baixo-direita': '↘',
}

const porCento = (v: number): string => `${Math.round(v * 100)}%`

/** O lugar do rosto no bloco escolhido, ou null sem rosto no projeto. */
export function useLugarDoBloco(indice: number | null): LugarDoRosto | null {
  return useProject((s) => {
    const cena = indice === null ? undefined : s.plan?.scenes[indice]
    return cena && s.rosto ? lugarDoBloco(cena, s.images[cena.imageIndex]?.path, s.rosto) : null
  })
}

/** A largura sobre a altura do pedaco do anime neste bloco, em fracao da tela (1 = tela toda). */
export function useParteDoAnime(indice: number | null): number {
  const lugar = useLugarDoBloco(indice)
  return useProject((s) => {
    if (!s.rosto || lugar === null || !ehDividido(lugar)) return 1
    const c = caixaDoAnime(lugar, lugar, s.rosto)
    return c.w / c.h
  })
}

/**
 * VOCE NESTE BLOCO (15/12): onde o rosto dele fica (tela inteira, dividida,
 * janelinha ou fora) e o ajuste daquele jeito. O lugar e do bloco; o
 * enquadramento e do JEITO -- mexer no zoom do "eu embaixo" acerta todos os
 * blocos divididos de uma vez, porque a camera dele nao mudou entre um e outro.
 *
 * (17/12) Em tres pedacos: quem aparece (com a divisao ou a janelinha), o
 * enquadramento dele, e o que vale no video todo -- este mora na aba Video.
 */
export function RostoEdit({ indice, alvos }: { indice: number; alvos: readonly number[] }) {
  const rosto = useProject((s) => s.rosto)
  const deitado = useProject((s) => s.formato) === 'long'
  const lugar = useLugarDoBloco(indice)
  const definir = useProject((s) => s.definirLugarDoRosto)
  const mudar = useProject((s) => s.mudarRosto)
  const trocarCena = useProject((s) => s.openLibraryToReplace)
  const soCapa = useProject((s) => {
    const c = s.plan?.scenes[indice]
    return !!c && ehCapaDoRosto(s.images[c.imageIndex]?.path, s.rosto)
  })
  const misturado = useProject((s) => {
    const doBloco = (i: number): LugarDoRosto | null => {
      const c = s.plan?.scenes[i]
      return c && s.rosto ? lugarDoBloco(c, s.images[c.imageIndex]?.path, s.rosto) : null
    }
    return alvos.length > 1 && new Set(alvos.map(doBloco)).size > 1
  })
  if (!rosto || lugar === null) return null

  return (
      <Coluna>
        <Grupo
          titulo={alvos.length > 1 ? `Quem aparece nos ${alvos.length} blocos` : 'Quem aparece'}
          dica="Onde você aparece enquanto este bloco toca. A sua voz continua em todos. Selecione vários blocos (Ctrl+clique) para mudar juntos."
        >
          <EscolhaDoLugar valor={misturado ? null : lugar} onEscolher={(l) => definir(alvos, l)} />
          {soCapa && (
            <Botaozinho onClick={() => trocarCena(indice)} title="Este bloco só tem você. Com uma cena do anime, dá para dividir a tela ou cobrir você">
              <ImagePlus size={11} strokeWidth={1.5} /> Pôr uma cena do anime aqui
            </Botaozinho>
          )}
        </Grupo>
        {ehDividido(lugar) && (
          <Grupo titulo="A divisão" dica="Vale para todos os blocos divididos.">
            <Linha label="Seu espaço" title="Quanto da tela é seu. Duplo clique volta para a metade.">
              <Deslizante valor={rosto.divisao} min={0.3} max={0.7} step={0.01} padrao={0.5} texto={porCento(rosto.divisao)} onChange={(v) => mudar({ divisao: v })} />
            </Linha>
            <Linha label="Linha" title="Uma linha entre você e o anime. Zero tira.">
              <Deslizante valor={rosto.linha} min={0} max={24} step={1} padrao={0} texto={rosto.linha === 0 ? 'sem' : `${rosto.linha} px`} onChange={(v) => mudar({ linha: v })} />
              {rosto.linha > 0 && (
                <input
                  type="color"
                  value={rosto.corDaLinha}
                  onChange={(x) => mudar({ corDaLinha: x.target.value })}
                  aria-label="Cor da linha"
                  className="h-6 w-8 shrink-0 cursor-pointer rounded-sm border border-line bg-elevated"
                />
              )}
            </Linha>
          </Grupo>
        )}
        {lugar === 'janela' && (
          <Grupo titulo="A janelinha" dica="Vale para todos os blocos com janelinha.">
            <Linha label="Canto">
              <Segmentos
                opcoes={CANTOS_DA_JANELA.map((c) => ({ valor: c, rotulo: NOMES_DOS_CANTOS[c], title: c.replace('-', ', à ').replace('cima', 'Em cima').replace('baixo', 'Embaixo') }))}
                ativo={(c) => rosto.janela.canto === c}
                onChange={(canto) => mudar({ janela: { ...rosto.janela, canto } })}
              />
            </Linha>
            <Linha label="Tamanho">
              <Deslizante
                valor={rosto.janela.tamanho}
                min={0.15}
                max={0.6}
                step={0.01}
                padrao={deitado ? 0.22 : 0.36}
                texto={porCento(rosto.janela.tamanho)}
                onChange={(tamanho) => mudar({ janela: { ...rosto.janela, tamanho } })}
              />
            </Linha>
            <Linha label="Forma">
              <Segmentos
                opcoes={[
                  { valor: false, rotulo: 'Retrato' },
                  { valor: true, rotulo: 'Redonda' },
                ]}
                ativo={(v) => rosto.janela.redonda === v}
                onChange={(redonda) => mudar({ janela: { ...rosto.janela, redonda } })}
              />
            </Linha>
          </Grupo>
        )}
      </Coluna>
  )
}

/** O ENQUADRAMENTO DELE no jeito de tela deste bloco. Nada quando ele nao aparece. */
export function EnquadramentoDoRosto({ indice }: { indice: number }) {
  const rosto = useProject((s) => s.rosto)
  const lugar = useLugarDoBloco(indice)
  const mudar = useProject((s) => s.mudarRosto)
  const enquadrar = useProject((s) => s.enquadrarRostoSozinho)
  if (!rosto || lugar === null || lugar === 'nenhum') return null

  const modo: keyof RostoDoProjeto['enquadramento'] = lugar === 'janela' ? 'janela' : ehDividido(lugar) ? 'dividido' : 'cheio'
  const e = rosto.enquadramento[modo]
  const mudarEnquadramento = (m: Partial<typeof e>): void => mudar({ enquadramento: { ...rosto.enquadramento, [modo]: { ...e, ...m } } })

  return (
        <Coluna>
          <Grupo
            titulo={modo === 'cheio' ? 'Você na tela inteira' : modo === 'dividido' ? 'Você na tela dividida' : 'Você na janelinha'}
            dica="O seu enquadramento neste jeito de tela. Vale para todos os blocos com o mesmo jeito."
            acao={
              <Botaozinho onClick={() => void enquadrar()} title="Acha o seu rosto no vídeo e centraliza em todos os jeitos de tela">
                <ScanFace size={11} strokeWidth={1.5} /> Enquadrar sozinho
              </Botaozinho>
            }
          >
            <Linha label="Zoom">
              <Deslizante valor={e.zoom} min={1} max={4} step={0.02} padrao={1} texto={porCento(e.zoom)} onChange={(zoom) => mudarEnquadramento({ zoom })} />
            </Linha>
            <Linha label="Lado" title="Para a esquerda ou para a direita. Só anda quando sobra imagem: aproxime com o zoom.">
              <Deslizante valor={e.x} min={0} max={1} step={0.01} padrao={0.5} texto={porCento(e.x)} onChange={(x) => mudarEnquadramento({ x })} />
            </Linha>
            <Linha label="Altura" title="Para cima ou para baixo. Só anda quando sobra imagem: aproxime com o zoom.">
              <Deslizante valor={e.y} min={0} max={1} step={0.01} padrao={0.5} texto={porCento(e.y)} onChange={(y) => mudarEnquadramento({ y })} />
            </Linha>
          </Grupo>
        </Coluna>
  )
}

/** O que vale para ele no video inteiro: o zoom nos cortes, a troca de tela, o espelho e a legenda. */
export function RostoNoVideoTodo() {
  const rosto = useProject((s) => s.rosto)
  const mudar = useProject((s) => s.mudarRosto)
  if (!rosto) return null
  return (
          <Grupo titulo="Você no vídeo todo">
            <Linha label="Nos cortes" title="Nos cortes da sua fala a câmera aproxima um pouco, sim e não: disfarça o pulo da imagem. Zero deixa o corte seco.">
              <Deslizante
                valor={rosto.zoomNosCortes}
                min={0}
                max={0.3}
                step={0.01}
                padrao={0.1}
                texto={rosto.zoomNosCortes === 0 ? 'sem zoom' : `+${porCento(rosto.zoomNosCortes)}`}
                onChange={(v) => mudar({ zoomNosCortes: v })}
              />
            </Linha>
            <Linha label="A troca" title="Como um jeito de tela vira o outro quando há divisão ou janelinha">
              <Segmentos
                opcoes={[
                  { valor: 'desliza' as const, rotulo: 'Desliza', title: 'Os quadros correm para o lugar' },
                  { valor: 'corte' as const, rotulo: 'Corte seco' },
                ]}
                ativo={(v) => rosto.troca === v}
                onChange={(troca) => mudar({ troca })}
              />
            </Linha>
            <div className="flex flex-wrap gap-1.5">
              <Botaozinho active={rosto.espelhar} onClick={() => mudar({ espelhar: !rosto.espelhar })} title="Vira a sua imagem, como num espelho">
                Espelhar
              </Botaozinho>
              <Botaozinho
                active={rosto.legendaDesvia}
                onClick={() => mudar({ legendaDesvia: !rosto.legendaDesvia })}
                title="A legenda sai de cima do seu rosto: desce quando só você aparece e vai para a emenda quando a tela divide"
              >
                Legenda desvia de você
              </Botaozinho>
            </div>
          </Grupo>
  )
}

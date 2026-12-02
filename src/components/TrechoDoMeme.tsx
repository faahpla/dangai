import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { MENOR_PAUSA_SEC } from '@shared/pausa'
import { Janela } from './RevisarCena'

/**
 * O TRECHO DO MEME (02/12): "eu tenho controle sobre o tamanho do meme? se
 * ele for grande, posso cortar e so deixar a parte que eu quero?". Antes de
 * a pausa entrar, escolhe o comeco e o fim do meme -- e a pausa nasce desse
 * tamanho, com a imagem e o som cortados igual. Da para ouvir o trecho antes.
 * Imagem nao tem trecho: escolhe quanto tempo ela fica.
 */
export interface TrechoEscolhido {
  inicioSec: number
  duracaoSec: number
}

export function TrechoDoMeme({
  nome,
  url,
  tipo,
  duracaoSec,
  aoConfirmar,
  aoFechar,
}: {
  nome: string
  url: string
  tipo: 'video' | 'image'
  duracaoSec: number
  aoConfirmar: (t: TrechoEscolhido) => void
  aoFechar: () => void
}) {
  const video = useRef<HTMLVideoElement | null>(null)
  const imagem = tipo === 'image'
  const total = imagem ? 10 : Math.max(duracaoSec, MENOR_PAUSA_SEC)
  const [inicio, setInicio] = useState(0)
  const [fim, setFim] = useState(imagem ? 3 : total)
  const [tocando, setTocando] = useState(false)
  const [agora, setAgora] = useState(0)
  const duracao = Math.max(fim - inicio, 0)
  const curto = duracao < MENOR_PAUSA_SEC

  // Tocando o trecho: para sozinho no fim dele.
  useEffect(() => {
    const v = video.current
    if (!v) return
    const passo = (): void => {
      setAgora(v.currentTime)
      if (v.currentTime >= fim - 0.02) {
        v.pause()
        setTocando(false)
      }
    }
    v.addEventListener('timeupdate', passo)
    return () => v.removeEventListener('timeupdate', passo)
  }, [fim])

  const ir = (t: number): void => {
    const v = video.current
    if (!v) return
    v.pause()
    setTocando(false)
    v.currentTime = t
    setAgora(t)
  }

  const tocar = (): void => {
    const v = video.current
    if (!v) return
    if (tocando) {
      v.pause()
      setTocando(false)
      return
    }
    if (v.currentTime < inicio || v.currentTime >= fim - 0.05) v.currentTime = inicio
    void v.play().then(() => setTocando(true)).catch(() => setTocando(false))
  }

  const seg = (x: number): string => `${x.toFixed(1).replace('.', ',')} s`
  const marca = 'dangai-range w-full'

  return (
    <Janela titulo="Trecho do meme" aoFechar={aoFechar} largura={520}>
      <div className="flex flex-col gap-3 px-4 py-4" data-pausa="trecho">
        <p className="truncate text-[12px] text-ink-3" title={nome}>{nome}</p>
        <div className="grid place-items-center overflow-hidden rounded-md bg-black" style={{ height: 260 }}>
          {imagem ? (
            <img src={url} alt="" className="h-full w-full object-contain" />
          ) : (
            <video ref={video} src={url} className="h-full w-full object-contain" preload="auto" onClick={tocar} />
          )}
        </div>

        {imagem ? (
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-[11px] text-ink-2">
              <span>Quanto tempo na tela</span>
              <span className="tnum text-ink-3">{seg(fim)}</span>
            </span>
            <input type="range" className={marca} min={MENOR_PAUSA_SEC} max={total} step={0.1} value={fim} onChange={(e) => setFim(Number(e.target.value))} aria-label="Duração da imagem" />
          </label>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={tocar}
                aria-label={tocando ? 'Pausar' : 'Ouvir o trecho'}
                className="lift grid size-8 shrink-0 place-items-center rounded-full border border-line bg-elevated text-ink"
              >
                {tocando ? <Pause size={13} strokeWidth={1.75} /> : <Play size={13} strokeWidth={1.75} />}
              </button>
              {/* A barra do meme: o trecho escolhido aceso, a agulha por cima. */}
              <div className="relative h-2 flex-1 rounded-full bg-elevated">
                <div className="absolute inset-y-0 rounded-full bg-accent/60" style={{ left: `${(inicio / total) * 100}%`, width: `${(duracao / total) * 100}%` }} />
                <div className="absolute -top-1 bottom-[-4px] w-0.5 bg-ink" style={{ left: `${(agora / total) * 100}%` }} />
              </div>
              <span className="tnum w-14 shrink-0 text-right text-[11px] text-ink-3">{seg(total)}</span>
            </div>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-[11px] text-ink-2">
                <span>Começo</span>
                <span className="tnum text-ink-3">{seg(inicio)}</span>
              </span>
              <input
                type="range"
                className={marca}
                min={0}
                max={total}
                step={0.04}
                value={inicio}
                onChange={(e) => {
                  const v = Math.min(Number(e.target.value), fim - MENOR_PAUSA_SEC)
                  setInicio(Math.max(0, v))
                  ir(Math.max(0, v))
                }}
                aria-label="Começo do trecho"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="flex justify-between text-[11px] text-ink-2">
                <span>Fim</span>
                <span className="tnum text-ink-3">{seg(fim)}</span>
              </span>
              <input
                type="range"
                className={marca}
                min={0}
                max={total}
                step={0.04}
                value={fim}
                onChange={(e) => {
                  const v = Math.max(Number(e.target.value), inicio + MENOR_PAUSA_SEC)
                  setFim(Math.min(total, v))
                  ir(Math.max(Math.min(total, v) - 1, inicio))
                }}
                aria-label="Fim do trecho"
              />
            </label>
          </>
        )}

        <div className="flex items-center gap-2 pt-1">
          <span className="flex-1 text-[12px] text-ink-2">
            A pausa vai ter <b className="tnum text-ink">{seg(duracao)}</b>.
          </span>
          <button type="button" onClick={aoFechar} className="lift rounded-sm border border-line bg-elevated px-3 py-1.5 text-[12px] text-ink-2 hover:text-ink">
            Cancelar
          </button>
          <button
            type="button"
            disabled={curto}
            onClick={() => {
              video.current?.pause()
              aoConfirmar({ inicioSec: imagem ? 0 : inicio, duracaoSec: duracao })
            }}
            className="lift rounded-sm border border-accent bg-accent-dim px-3 py-1.5 text-[12px] font-medium text-ink disabled:opacity-40"
          >
            Inserir a pausa
          </button>
        </div>
      </div>
    </Janela>
  )
}

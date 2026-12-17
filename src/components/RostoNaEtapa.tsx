import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, ScanFace, Video, X } from 'lucide-react'
import type { EdicaoDeAudio } from '@shared/edicao-de-audio'
import { videoNaAgulha, videosDaEdicao } from '@shared/rosto'
import { useProject } from '@/store/project'
import { Botaozinho } from './painel'

/** A agulha da etapa, fora do React (ver EtapaDoAudio). Em segundos a 100%. */
interface AgulhaLida {
  get: () => number
  ouvir: (o: () => void) => () => void
}

/** Longe disto do som (s), o video pula para o lugar certo. */
const FORA_DE_HORA = 0.14
/** Quanto antes do corte o proximo pedaco ja fica aberto no quadro certo. */
const ADIANTAR = 1.2

/**
 * O ROSTO DELE NA ETAPA DE AUDIO (15/12): "quero que a etapa audio funcione para
 * a decupagem". Corta no som e ve o corte na imagem.
 *
 * Quem manda no tempo e o player do som; o video so acompanha. Sao DOIS <video>:
 * enquanto um toca, o outro ja espera parado no comeco do pedaco seguinte, e no
 * corte eles trocam de lugar -- pular dentro de um so congelaria a imagem em
 * cada emenda, que e justamente o que ele precisa conferir.
 */
export function RostoNaEtapa({ edicao, agulha, tocando, fator }: { edicao: EdicaoDeAudio; agulha: AgulhaLida; tocando: boolean; fator: number }) {
  const sincronia = useProject((s) => s.ajustarSincroniaDoRosto)
  const tirar = useProject((s) => s.tirarVideoDaGravacao)
  const videos = useMemo(() => videosDaEdicao(edicao), [edicao])
  const caminhos = useMemo(() => [...new Set(Object.values(videos).map((v) => v.caminho))].sort().join('|'), [videos])

  const [urls, setUrls] = useState<Record<string, string>>({})
  const [fracao, setFracao] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [semVideo, setSemVideo] = useState(false)

  useEffect(() => {
    let vivo = true
    const parar = window.dangai.onProgressoDoRosto((p) => {
      if (vivo && caminhos.split('|').includes(p.caminho)) setFracao(p.fracao)
    })
    void (async () => {
      setErro(null)
      /*
       * (17/12) O ORIGINAL, na hora. A copia leve de uma gravacao de 7 min do
       * iPhone levava minuto e meio com a tela preta, e o Chrome toca o arquivo
       * do celular como ele e (medido: abre em 57 ms, pula em menos de 150, nenhum
       * quadro perdido a 60 por segundo). A copia fica para quando ele nao tocar.
       */
      for (const caminho of caminhos.split('|')) {
        const r = await window.dangai.originalDoRosto(caminho)
        if (!vivo) return
        if (r.ok) setUrls((u) => (u[caminho] ? u : { ...u, [caminho]: r.value }))
        else setErro(r.error)
      }
    })()
    return () => {
      vivo = false
      parar()
    }
  }, [caminhos])

  const leves = useRef(new Set<string>())
  /** O PC nao toca (ou engasga com) o arquivo do celular: faz a copia leve e troca por ela. */
  const fazerLeve = async (caminho: string): Promise<void> => {
    if (leves.current.has(caminho)) return
    leves.current.add(caminho)
    setFracao(0)
    const r = await window.dangai.copiaLeveDoRosto(caminho)
    setFracao(null)
    if (r.ok) setUrls((u) => ({ ...u, [caminho]: r.value }))
    else {
      leves.current.delete(caminho)
      setErro(r.error)
    }
  }
  /** Nao abriu, ou abriu so o som (sem imagem nenhuma). */
  const conferir = (v: HTMLVideoElement): void => {
    if (!v.error && v.videoWidth > 0) return
    const caminho = Object.keys(urls).find((c) => urls[c] === v.dataset.url)
    if (!caminho) return
    setNaoToca(true)
    void fazerLeve(caminho).then(() => setNaoToca(false))
  }
  const [naoToca, setNaoToca] = useState(false)

  const a = useRef<HTMLVideoElement>(null)
  const b = useRef<HTMLVideoElement>(null)
  const refazer = useRef<(() => void) | null>(null)
  /** O que o laco precisa, sem refaze-lo a cada corte. */
  const vivo = useRef({ edicao, videos, urls, tocando, fator })
  vivo.current = { edicao, videos, urls, tocando, fator }

  useEffect(() => {
    let naFrente = a.current!
    let atras = b.current!
    let esperando: { url: string; t: number } | null = null
    let sem = false

    const abrir = (v: HTMLVideoElement, url: string, t: number): void => {
      if (v.dataset.url !== url) {
        v.dataset.url = url
        v.src = url
      }
      if (Math.abs(v.currentTime - t) > 0.02) v.currentTime = t
    }
    const mostrar = (v: HTMLVideoElement): void => {
      const outro = v === a.current ? b.current! : a.current!
      v.style.visibility = 'visible'
      outro.style.visibility = 'hidden'
    }

    const acertar = (): void => {
      const { edicao: e, videos: vs, urls: us, tocando: toca, fator: f } = vivo.current
      const t = agulha.get()
      const alvo = videoNaAgulha(e, vs, t)
      const url = alvo ? us[vs[alvo.fonte]!.caminho] : undefined
      if ((alvo === null) !== sem) {
        sem = alvo === null
        setSemVideo(sem)
      }
      if (!alvo || !url) {
        if (!naFrente.paused) naFrente.pause()
        return
      }
      const longe = naFrente.dataset.url !== url || Math.abs(naFrente.currentTime - alvo.t) > (toca ? FORA_DE_HORA * Math.max(1, f) : 0.02)
      // No corte: o que esperava ja esta no quadro certo, so troca de lugar.
      if (longe && toca && esperando?.url === url && Math.abs(esperando.t - alvo.t) < 0.3 && atras.readyState >= 2) {
        const antigo = naFrente
        naFrente = atras
        atras = antigo
        antigo.pause()
        mostrar(naFrente)
        esperando = null
      } else if (longe) abrir(naFrente, url, alvo.t)

      if (toca) {
        naFrente.playbackRate = f
        if (naFrente.paused) void naFrente.play().catch(() => {})
        if (!esperando && alvo.resta < ADIANTAR) {
          const depois = videoNaAgulha(e, vs, t + alvo.resta + 0.01)
          const uDepois = depois ? us[vs[depois.fonte]!.caminho] : undefined
          if (depois && uDepois && (uDepois !== url || Math.abs(depois.t - (alvo.t + alvo.resta)) > 0.05)) {
            esperando = { url: uDepois, t: depois.t }
            abrir(atras, uDepois, depois.t)
          }
        }
      } else {
        if (!naFrente.paused) naFrente.pause()
        esperando = null
      }
    }

    mostrar(naFrente)
    let quadro = 0
    const andar = (): void => {
      if (vivo.current.tocando) acertar()
      quadro = requestAnimationFrame(andar)
    }
    quadro = requestAnimationFrame(andar)
    // Parado, so quando a agulha anda: arrastar mostra o quadro de cada ponto.
    const largar = agulha.ouvir(() => {
      if (!vivo.current.tocando) acertar()
    })
    refazer.current = acertar
    return () => {
      cancelAnimationFrame(quadro)
      largar()
      refazer.current = null
    }
  }, [agulha])
  // Cortou, desfez, deu play, a copia ficou pronta: confere o quadro de novo.
  useEffect(() => refazer.current?.(), [edicao, urls, tocando, fator])

  const principal = edicao.video
  const separado = principal != null && principal.caminho !== edicao.bruto
  const pronto = Object.keys(urls).length > 0 && !naoToca
  return (
    <section data-audio="rosto" className="flex shrink-0 gap-3">
      <div className="relative h-[42vh] min-h-[180px] min-w-0 flex-1 overflow-hidden rounded-md bg-black">
        <video ref={a} muted playsInline preload="auto" onError={(e) => conferir(e.currentTarget)} onLoadedMetadata={(e) => conferir(e.currentTarget)} className="absolute inset-0 h-full w-full object-contain" />
        <video ref={b} muted playsInline preload="auto" onError={(e) => conferir(e.currentTarget)} onLoadedMetadata={(e) => conferir(e.currentTarget)} className="absolute inset-0 h-full w-full object-contain" />
        {!pronto && (
          <p className="absolute inset-0 grid place-items-center text-[12px] text-ink-2">
            {erro ? (
              <span className="text-danger">{erro}</span>
            ) : (
              <span className="flex items-center gap-2">
                <Loader2 size={13} className="animate-spin text-accent" />
                Preparando o seu vídeo{fracao !== null ? ` · ${Math.round(fracao * 100)}%` : '...'} Já dá para cortar o som.
              </span>
            )}
          </p>
        )}
        {pronto && semVideo && (
          <p className="absolute inset-x-0 bottom-0 bg-black/70 px-3 py-1.5 text-center text-[11px] text-ink-2">
            Aqui não há vídeo do seu rosto: no vídeo final ele fica parado. Dá para cobrir com uma cena do anime.
          </p>
        )}
      </div>
      <div className="flex w-[190px] shrink-0 flex-col gap-2 text-[11px] text-ink-3">
        <span className="flex items-center gap-1.5 text-[12px] font-medium text-ink">
          <ScanFace size={14} strokeWidth={1.5} className="text-accent" /> O seu rosto
        </span>
        <p className="leading-relaxed">Os cortes valem para o som e para a imagem. Depois, nas Cenas, você escolhe onde aparece você e onde aparece o anime.</p>
        {separado && (
          <>
            <span className="truncate" title={principal.caminho}>
              {principal.caminho.split(/[\\/]/).pop()}
            </span>
            <span title="Se a boca estiver fora da voz, ande o vídeo um pouco">Boca e voz</span>
            <div className="flex gap-1">
              <Botaozinho onClick={() => sincronia(-1 / 24)} title="A boca mexe antes da voz: atrasa o vídeo 1 quadro">
                Atrasar
              </Botaozinho>
              <Botaozinho onClick={() => sincronia(1 / 24)} title="A boca mexe depois da voz: adianta o vídeo 1 quadro">
                Adiantar
              </Botaozinho>
            </div>
          </>
        )}
        <span className="flex-1" />
        {pronto && fracao !== null ? (
          <span className="flex items-center gap-1.5">
            <Loader2 size={11} className="animate-spin text-accent" /> Deixando mais leve · {Math.round(fracao * 100)}%
          </span>
        ) : (
          pronto &&
          Object.keys(urls).some((c) => !leves.current.has(c)) && (
            <button
              type="button"
              onClick={() => void Promise.all(Object.keys(urls).map(fazerLeve))}
              className="self-start text-left hover:text-ink"
              title="Faz uma cópia menor só para esta tela. O vídeo final continua saindo da sua gravação"
            >
              A imagem está travando?
            </button>
          )
        )}
        <button type="button" onClick={tirar} className="flex items-center gap-1 self-start text-ink-3 hover:text-danger" title="Deixa só o áudio: o seu rosto não entra no vídeo (Ctrl+Z desfaz)">
          <X size={11} strokeWidth={1.5} /> Tirar o vídeo
        </button>
      </div>
    </section>
  )
}

/** Sem video ainda: o convite para trazer o que foi filmado junto com esta gravacao. */
export function TrazerVideoDoRosto() {
  const juntar = useProject((s) => s.juntarVideoDaGravacao)
  const escolher = async (): Promise<void> => {
    const r = await window.dangai.escolherVideo()
    if (r.ok && r.value) await juntar(r.value.video)
  }
  return (
    <Botaozinho onClick={() => void escolher()} title="Você se filmou falando esta narração? Escolha o vídeo: o Dangai casa com o som sozinho, e os cortes valem para os dois">
      <Video size={12} strokeWidth={1.5} /> Juntar meu vídeo
    </Botaozinho>
  )
}

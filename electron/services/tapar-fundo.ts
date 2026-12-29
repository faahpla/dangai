/**
 * (2.33) O FUNDO SEM O PERSONAGEM: tapa o buraco que o recorte deixa na cena
 * parada, copiando pedacos do PROPRIO desenho (PatchMatch, do grosso para o
 * fino). Nada e baixado, e o sorteio tem semente: a mesma imagem da sempre o
 * mesmo fundo.
 *
 * So conta, em cima de pixels; quem le e grava os arquivos e pecas.ts.
 */

/** O lado maior em que a procura trabalha; o resultado final copia da imagem inteira. */
const LADO = 440
/** Meio pedaco: 3 = pedacos de 7x7. */
const R = 3

interface Nivel {
  w: number
  h: number
  rgb: Float32Array
  /** 1 = buraco. */
  buraco: Uint8Array
}

function sorteio(semente: number): () => number {
  let s = semente >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Metade do tamanho; o buraco nao se mistura com o que vale. */
function metade(n: Nivel): Nivel {
  const w = Math.max(1, n.w >> 1)
  const h = Math.max(1, n.h >> 1)
  const rgb = new Float32Array(w * h * 3)
  const buraco = new Uint8Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let q = 0
      const p = y * w + x
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const o = Math.min(n.h - 1, y * 2 + dy) * n.w + Math.min(n.w - 1, x * 2 + dx)
          if (n.buraco[o]) continue
          q++
          for (let c = 0; c < 3; c++) rgb[p * 3 + c]! += n.rgb[o * 3 + c]!
        }
      if (q === 0) buraco[p] = 1
      else for (let c = 0; c < 3; c++) rgb[p * 3 + c]! /= q
    }
  return { w, h, rgb, buraco }
}

/** O primeiro palpite: a cor da beirada escorre para dentro, sem emenda. */
export function escorrer(n: Nivel): void {
  let tem = false
  let falta = false
  for (const b of n.buraco) {
    if (b) falta = true
    else tem = true
  }
  if (!falta || !tem) return
  const menor = metade(n)
  if (menor.w > 1 || menor.h > 1) escorrer(menor)
  for (let y = 0; y < n.h; y++)
    for (let x = 0; x < n.w; x++) {
      const p = y * n.w + x
      if (!n.buraco[p]) continue
      const fx = Math.max(0, Math.min(menor.w - 1, (x - 0.5) / 2))
      const fy = Math.max(0, Math.min(menor.h - 1, (y - 0.5) / 2))
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const x1 = Math.min(menor.w - 1, x0 + 1)
      const y1 = Math.min(menor.h - 1, y0 + 1)
      const ax = fx - x0
      const ay = fy - y0
      for (let c = 0; c < 3; c++) {
        const v = (xx: number, yy: number): number => menor.rgb[(yy * menor.w + xx) * 3 + c]!
        n.rgb[p * 3 + c] = (v(x0, y0) * (1 - ax) + v(x1, y0) * ax) * (1 - ay) + (v(x0, y1) * (1 - ax) + v(x1, y1) * ax) * ay
      }
    }
  // Serve de base para quem pergunta de cima: ja nao ha buraco nesta altura.
}

/** Quanto o buraco passa da mancha do personagem, em pixels. */
export const folgaDoBuraco = (W: number, H: number): number => Math.max(3, Math.round(Math.max(W, H) / 190))

/** O buraco um pouco maior: a beirada do personagem suja o fundo de cor. */
export function engordar(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const passe = (de: Uint8Array, dx: number, dy: number): Uint8Array => {
    const para = new Uint8Array(de.length)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = 0
        for (let k = -r; k <= r && !v; k++) {
          const xx = x + dx * k
          const yy = y + dy * k
          if (xx >= 0 && yy >= 0 && xx < w && yy < h) v = de[yy * w + xx]!
        }
        para[y * w + x] = v
      }
    return para
  }
  return passe(passe(m, 1, 0), 0, 1)
}

/** O quanto dois pedacos diferem; para de contar quando ja perdeu. */
function diferenca(a: Float32Array, w: number, h: number, x: number, y: number, sx: number, sy: number, teto: number): number {
  let soma = 0
  for (let dy = -R; dy <= R; dy++) {
    const ya = Math.max(0, Math.min(h - 1, y + dy))
    let ps = ((sy + dy) * w + sx - R) * 3
    for (let dx = -R; dx <= R; dx++, ps += 3) {
      const pa = (ya * w + Math.max(0, Math.min(w - 1, x + dx))) * 3
      const d0 = a[pa]! - a[ps]!
      const d1 = a[pa + 1]! - a[ps + 1]!
      const d2 = a[pa + 2]! - a[ps + 2]!
      soma += d0 * d0 + d1 * d1 + d2 * d2
    }
    if (soma >= teto) return soma
  }
  return soma
}

/** Da a vez ao resto do app: a conta inteira passa de um segundo. */
const respirar = (): Promise<void> => new Promise((r) => setImmediate(r))

/**
 * @param rgb  a cena parada, 3 bytes por pixel
 * @param alfa a mancha do personagem (0 a 255), do mesmo tamanho
 */
export async function taparFundo(rgb: Uint8Array, alfa: Uint8Array, W: number, H: number): Promise<Uint8Array> {
  const saida = Uint8Array.from(rgb)
  const cru = new Uint8Array(W * H)
  for (let i = 0; i < cru.length; i++) cru[i] = alfa[i]! > 10 ? 1 : 0
  const cheio = engordar(cru, W, H, folgaDoBuraco(W, H))
  const total = cheio.reduce((a, b) => a + b, 0)
  if (total === 0) return saida

  // ---- a imagem pequena em que a procura anda
  const e = Math.min(1, LADO / Math.max(W, H))
  const w0 = Math.max(2 * R + 2, Math.round(W * e))
  const h0 = Math.max(2 * R + 2, Math.round(H * e))
  const base: Nivel = { w: w0, h: h0, rgb: new Float32Array(w0 * h0 * 3), buraco: new Uint8Array(w0 * h0) }
  for (let y = 0; y < h0; y++)
    for (let x = 0; x < w0; x++) {
      const xa = Math.floor((x * W) / w0)
      const xb = Math.max(xa + 1, Math.floor(((x + 1) * W) / w0))
      const ya = Math.floor((y * H) / h0)
      const yb = Math.max(ya + 1, Math.floor(((y + 1) * H) / h0))
      const p = y * w0 + x
      let q = 0
      for (let yy = ya; yy < yb; yy++)
        for (let xx = xa; xx < xb; xx++) {
          const o = yy * W + xx
          if (cheio[o]) base.buraco[p] = 1
          q++
          for (let c = 0; c < 3; c++) base.rgb[p * 3 + c]! += rgb[o * 3 + c]!
        }
      for (let c = 0; c < 3; c++) base.rgb[p * 3 + c]! /= q
    }
  escorrer(base)

  const niveis: Nivel[] = [base]
  while (Math.min(niveis[0]!.w, niveis[0]!.h) > 48) {
    const n = niveis[0]!
    // A cor do buraco ja veio do palpite: agora ela entra na media.
    const cheia = metade({ ...n, buraco: new Uint8Array(n.w * n.h) })
    const b = new Uint8Array(cheia.w * cheia.h)
    for (let y = 0; y < cheia.h; y++) for (let x = 0; x < cheia.w; x++) for (let k = 0; k < 4; k++) if (n.buraco[Math.min(n.h - 1, y * 2 + (k >> 1)) * n.w + Math.min(n.w - 1, x * 2 + (k & 1))]) b[y * cheia.w + x] = 1
    niveis.unshift({ ...cheia, buraco: b })
  }

  const rnd = sorteio(20331229)
  let mapa: Int32Array | null = null
  let anterior: Nivel | null = null
  let custo = new Float32Array(0)
  for (const [k, n] of niveis.entries()) {
    const { w, h } = n
    // Os pedacos que servem de fonte: inteiros, sem encostar no buraco.
    const suja = engordar(n.buraco, w, h, R)
    const fontes: number[] = []
    const serve = new Uint8Array(w * h)
    for (let y = R; y < h - R; y++)
      for (let x = R; x < w - R; x++)
        if (!suja[y * w + x]) {
          serve[y * w + x] = 1
          fontes.push(y * w + x)
        }
    // Personagem que ocupa tudo: nao ha de onde copiar, fica o palpite liso.
    if (fontes.length < 60) {
      if (n === base) break
      continue
    }
    const alvos: number[] = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (suja[y * w + x]) alvos.push(y * w + x)
    const novo = new Int32Array(w * h).fill(-1)
    custo = new Float32Array(w * h).fill(Infinity)
    if (mapa && anterior) {
      // A cor do nivel de cima e melhor que a do palpite.
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const p = y * w + x
          if (!n.buraco[p]) continue
          const o = Math.min(anterior.h - 1, y >> 1) * anterior.w + Math.min(anterior.w - 1, x >> 1)
          for (let c = 0; c < 3; c++) n.rgb[p * 3 + c] = anterior.rgb[o * 3 + c]!
        }
    }
    for (const p of alvos) {
      const x = p % w
      const y = (p / w) | 0
      let s = -1
      if (mapa && anterior) {
        const m = mapa[Math.min(anterior.h - 1, y >> 1) * anterior.w + Math.min(anterior.w - 1, x >> 1)]!
        if (m >= 0) {
          const sx = Math.max(R, Math.min(w - R - 1, (m % anterior.w) * 2 + (x & 1)))
          const sy = Math.max(R, Math.min(h - R - 1, ((m / anterior.w) | 0) * 2 + (y & 1)))
          if (serve[sy * w + sx]) s = sy * w + sx
        }
      }
      novo[p] = s >= 0 ? s : fontes[(rnd() * fontes.length) | 0]!
    }
    const voltas = k === 0 ? 8 : k === niveis.length - 1 ? 2 : 4
    for (let volta = 0; volta < voltas; volta++) {
      for (const p of alvos) custo[p] = diferenca(n.rgb, w, h, p % w, (p / w) | 0, novo[p]! % w, (novo[p]! / w) | 0, Infinity)
      for (let passe = 0; passe < 3; passe++) {
        const ida = passe % 2 === 0
        const d = ida ? -1 : 1
        for (let i = 0; i < alvos.length; i++) {
          if (i % 6000 === 0) await respirar()
          const p = alvos[ida ? i : alvos.length - 1 - i]!
          const x = p % w
          const y = (p / w) | 0
          const tentar = (sx: number, sy: number): void => {
            if (sx < R || sy < R || sx >= w - R || sy >= h - R) return
            const s = sy * w + sx
            if (!serve[s] || s === novo[p]) return
            const c = diferenca(n.rgb, w, h, x, y, sx, sy, custo[p]!)
            if (c < custo[p]!) {
              custo[p] = c
              novo[p] = s
            }
          }
          if (x + d >= 0 && x + d < w && novo[p + d]! >= 0) tentar((novo[p + d]! % w) - d, (novo[p + d]! / w) | 0)
          if (y + d >= 0 && y + d < h && novo[p + d * w]! >= 0) tentar(novo[p + d * w]! % w, ((novo[p + d * w]! / w) | 0) - d)
          for (let raio = Math.max(w, h); raio >= 1; raio >>= 1) {
            const sx = (novo[p]! % w) + Math.round((rnd() * 2 - 1) * raio)
            const sy = ((novo[p]! / w) | 0) + Math.round((rnd() * 2 - 1) * raio)
            tentar(sx, sy)
          }
        }
      }
      // Cada pixel do buraco e a media do que os pedacos em volta dizem dele.
      const soma = new Float32Array(w * h * 3)
      const peso = new Float32Array(w * h)
      for (const p of alvos) {
        const x = p % w
        const y = (p / w) | 0
        const s = novo[p]!
        const g = 1 / (custo[p]! + 40)
        for (let dy = -R; dy <= R; dy++)
          for (let dx = -R; dx <= R; dx++) {
            const xx = x + dx
            const yy = y + dy
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
            const o = yy * w + xx
            if (!n.buraco[o]) continue
            const q = s + dy * w + dx
            peso[o]! += g
            for (let c = 0; c < 3; c++) soma[o * 3 + c]! += n.rgb[q * 3 + c]! * g
          }
      }
      for (let o = 0; o < peso.length; o++) if (peso[o]! > 0) for (let c = 0; c < 3; c++) n.rgb[o * 3 + c] = soma[o * 3 + c]! / peso[o]!
    }
    mapa = novo
    anterior = n
  }

  // ---- a imagem inteira: cada pixel copia o ORIGINAL do lugar que a procura achou
  const g = anterior === base ? mapa : null
  const kx = W / w0
  const ky = H / h0
  const somar = new Float32Array(3)
  // Os votos de cada pixel: [r, g, b, peso] de ate 9 vizinhos.
  const votos = new Float32Array(9 * 4)
  for (let y = 0; y < H; y++) {
    if (y % 60 === 0) await respirar()
    for (let x = 0; x < W; x++) {
      const p = y * W + x
      if (!cheio[p]) continue
      const lx = Math.min(w0 - 1, x / kx)
      const ly = Math.min(h0 - 1, y / ky)
      const cx = lx | 0
      const cy = ly | 0
      somar.fill(0)
      let q = 0
      let n = 0
      if (g) {
        // Os pedacos vizinhos opinam: a emenda entre dois lugares copiados some.
        for (let dy = -2; dy <= 2; dy += 2)
          for (let dx = -2; dx <= 2; dx += 2) {
            const nx = cx + dx
            const ny = cy + dy
            if (nx < 0 || ny < 0 || nx >= w0 || ny >= h0) continue
            const o = ny * w0 + nx
            const s = g[o]!
            if (s < 0) continue
            const X = Math.round(x + ((s % w0) - nx) * kx)
            const Y = Math.round(y + (((s / w0) | 0) - ny) * ky)
            if (X < 0 || Y < 0 || X >= W || Y >= H || cheio[Y * W + X]) continue
            const peso = (dx === 0 && dy === 0 ? 3 : 1) / (custo[o]! + 40)
            q += peso
            for (let c = 0; c < 3; c++) {
              votos[n * 4 + c] = rgb[(Y * W + X) * 3 + c]!
              somar[c]! += votos[n * 4 + c]! * peso
            }
            votos[n++ * 4 + 3] = peso
          }
      }
      if (q === 0) {
        for (let c = 0; c < 3; c++) saida[p * 3 + c] = base.rgb[(cy * w0 + cx) * 3 + c]!
        continue
      }
      for (let c = 0; c < 3; c++) somar[c]! /= q
      /*
       * Onde os votos discordam muito (o traco e a reticula do manga), a media de
       * preto com branco e um cinza que nao existe no desenho: vale o voto mais
       * perto da media, que e um pixel de verdade.
       */
      let longe = 0
      let melhor = 0
      let menor = Infinity
      for (let k = 0; k < n; k++) {
        let d = 0
        for (let c = 0; c < 3; c++) d += (votos[k * 4 + c]! - somar[c]!) ** 2
        longe += (d * votos[k * 4 + 3]!) / q
        if (d < menor) {
          menor = d
          melhor = k
        }
      }
      const seco = Math.max(0, Math.min(1, (Math.sqrt(longe / 3) - 14) / 22))
      for (let c = 0; c < 3; c++) saida[p * 3 + c] = somar[c]! * (1 - seco) + votos[melhor * 4 + c]! * seco
    }
  }
  if (!ehPretoEBranco(rgb)) acertarACor(saida, cheio, W, H, base)
  return saida
}

/** Manga: ali a cor nao se acerta, senao o papel branco viraria cinza. */
function ehPretoEBranco(rgb: Uint8Array): boolean {
  let cor = 0
  let n = 0
  for (let i = 0; i + 2 < rgb.length; i += 3 * 97, n++) if (Math.max(rgb[i]!, rgb[i + 1]!, rgb[i + 2]!) - Math.min(rgb[i]!, rgb[i + 1]!, rgb[i + 2]!) > 18) cor++
  return cor < n * 0.02
}

/**
 * A COR DA BEIRADA MANDA. O pedaco copiado de longe pode ser mais escuro ou de outro
 * tom, e a diferenca virava uma faixa em volta do personagem. Mede quanto falta na
 * beirada e espalha esse acerto para dentro, sem emenda.
 */
function acertarACor(saida: Uint8Array, cheio: Uint8Array, W: number, H: number, { w, h, buraco }: Nivel): void {
  const media = new Float32Array(w * h * 3)
  const quantos = new Float32Array(w * h)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = Math.min(h - 1, ((y * h) / H) | 0) * w + Math.min(w - 1, ((x * w) / W) | 0)
      const p = y * W + x
      // Na celula da beirada, so o lado de dentro: e a cor dele que se acerta.
      if (buraco[o] && !cheio[p]) continue
      quantos[o]!++
      for (let c = 0; c < 3; c++) media[o * 3 + c]! += saida[p * 3 + c]!
    }
  for (let o = 0; o < quantos.length; o++) if (quantos[o]) for (let c = 0; c < 3; c++) media[o * 3 + c]! /= quantos[o]!
  const falta: Nivel = { w, h, rgb: new Float32Array(w * h * 3), buraco: new Uint8Array(w * h).fill(1) }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w + x
      if (!buraco[p]) continue
      const fora = [0, 0, 0]
      const dentro = [0, 0, 0]
      let nf = 0
      let nd = 0
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const o = yy * w + xx
          if (!quantos[o]) continue
          const [soma, longe] = buraco[o] ? [dentro, false] : [fora, true]
          if (longe) nf++
          else nd++
          for (let c = 0; c < 3; c++) soma[c]! += media[o * 3 + c]!
        }
      if (nf < 3 || nd === 0) continue
      falta.buraco[p] = 0
      for (let c = 0; c < 3; c++) falta.rgb[p * 3 + c] = fora[c]! / nf - dentro[c]! / nd
    }
  escorrer(falta)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x
      if (!cheio[p]) continue
      const fx = Math.max(0, Math.min(w - 1, ((x + 0.5) * w) / W - 0.5))
      const fy = Math.max(0, Math.min(h - 1, ((y + 0.5) * h) / H - 0.5))
      const [x0, y0] = [fx | 0, fy | 0]
      const [x1, y1] = [Math.min(w - 1, x0 + 1), Math.min(h - 1, y0 + 1)]
      const [ax, ay] = [fx - x0, fy - y0]
      for (let c = 0; c < 3; c++) {
        const v = (xx: number, yy: number): number => falta.rgb[(yy * w + xx) * 3 + c]!
        const d = (v(x0, y0) * (1 - ax) + v(x1, y0) * ax) * (1 - ay) + (v(x0, y1) * (1 - ax) + v(x1, y1) * ax) * ay
        saida[p * 3 + c] = Math.max(0, Math.min(255, saida[p * 3 + c]! + d))
      }
    }
}

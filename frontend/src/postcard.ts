import { t as word } from './locale'
// Rasterize the self-contained garden only. Task and account details stay off the card.
export async function downloadPostcard(svg: SVGSVGElement, name: string, total: number) {
  const art = svg.cloneNode(true) as SVGSVGElement
  art.setAttribute('width', '1200')
  art.setAttribute('height', '496')
  const image = new Image()
  const uri = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(art)], { type: 'image/svg+xml' }),
  )
  try {
    image.src = uri
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 720
    const pen = canvas.getContext('2d')
    if (!pen) throw new Error('Canvas unavailable')
    pen.fillStyle = '#fffaf0'
    pen.fillRect(0, 0, 1200, 720)
    pen.drawImage(image, 0, 0, 1200, 496)
    pen.fillStyle = '#153d35'
    pen.font = 'bold 54px "Be Vietnam Pro", sans-serif'
    pen.fillText(word('Vườn của', 'Garden of') + ' ' + name, 56, 596, 1080)
    pen.font = '32px "Be Vietnam Pro", sans-serif'
    pen.fillStyle = '#27664f'
    pen.fillText(
      total + ' ' + word('bông hoa · Cấp', 'flowers · Level') + ' ' + level(total),
      56,
      658,
    )
    pen.textAlign = 'right'
    pen.font = 'bold 34px "Be Vietnam Pro", sans-serif'
    pen.fillText('Daylist', 1144, 658)
    const link = document.createElement('a')
    link.download = 'daylist-garden.png'
    link.href = canvas.toDataURL('image/png')
    link.click()
  } finally {
    URL.revokeObjectURL(uri)
  }
}
export const level = (total: number) => 1 + Math.floor(total / 5)

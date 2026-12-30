import * as T from 'three'

// 高德公开栅格瓦片。style=7 为道路底图，style=6 为卫星影像。
// 只在用户打开高德底图时请求，失败时调用方可以继续使用程序化底图。
const TILE_HOST = 'https://wprd01.is.autonavi.com/appmaptile'
const EARTH = 40075016.68557849

export function tileXY(lon, lat, zoom) {
  const n = 2 ** zoom
  const x = (lon + 180) / 360 * n
  const sin = Math.sin(lat * Math.PI / 180)
  const y = (1 - Math.log((1 + sin) / (1 - sin)) / (2 * Math.PI)) / 2 * n
  return { x, y }
}

export function tileUrl(x, y, zoom, style = 7) {
  const shard = ((Math.abs(x) + Math.abs(y)) % 4) + 1
  const host = `https://wprd0${shard}.is.autonavi.com/appmaptile`
  return `${host}?x=${x}&y=${y}&z=${zoom}&lang=zh_cn&size=1&scl=1&style=${style}`
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`高德瓦片加载失败：${url}`))
    image.src = url
  })
}

function inverseTileY(y, zoom) {
  const n = 2 ** zoom
  const mercator = Math.PI * (1 - (2 * y) / n)
  return Math.atan(Math.sinh(mercator)) * 180 / Math.PI
}

/**
 * 拼接以中心点为中心的高德瓦片，并返回可直接贴到 Three.js PlaneGeometry 的纹理。
 * 返回的宽高单位是米，适合当前南昌场景的米制局部坐标。
 */
export async function loadAmapTexture({ lon, lat, zoom = 12, grid = 3, style = 7 } = {}) {
  const tileSize = 256
  const center = tileXY(lon, lat, zoom)
  const centerTileX = Math.floor(center.x)
  const centerTileY = Math.floor(center.y)
  const half = Math.floor(grid / 2)
  const canvas = document.createElement('canvas')
  canvas.width = tileSize * grid
  canvas.height = tileSize * grid
  const context = canvas.getContext('2d')
  context.fillStyle = '#dce7dc'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const jobs = []
  for (let row = 0; row < grid; row++) {
    for (let col = 0; col < grid; col++) {
      const x = centerTileX + col - half
      const y = centerTileY + row - half
      jobs.push(loadImage(tileUrl(x, y, zoom, style)).then(image => {
        context.drawImage(image, col * tileSize, row * tileSize, tileSize, tileSize)
      }))
    }
  }
  await Promise.all(jobs)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  // WebMercator 的像素分辨率要同时除以瓦片边长，纬度方向按当前纬度换算。
  const metersPerPixel = EARTH / (2 ** zoom * tileSize)
  const width = canvas.width * metersPerPixel
  const height = canvas.height * metersPerPixel / Math.cos(lat * Math.PI / 180)
  const n = 2 ** zoom
  const centerLon = ((centerTileX + .5) / n) * 360 - 180
  const centerLat = inverseTileY(centerTileY + .5, zoom)
  const west = ((centerTileX - half) / n) * 360 - 180
  const east = ((centerTileX + half + 1) / n) * 360 - 180
  // 纬度边界必须从 WebMercator 反解，直接按经纬度等距计算会让北部瓦片错位。
  const north = inverseTileY(centerTileY - half, zoom)
  const south = inverseTileY(centerTileY + half + 1, zoom)
  return { texture, width, height, zoom, style, centerLon, centerLat, west, east, north, south }
}

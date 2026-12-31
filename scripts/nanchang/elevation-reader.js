// Remove isolated Terrarium artefacts before sampling, matching the offline
// surface compiler's two median passes. Most cells skip the median calculation.
export function cleanNanchangElevation(source, width, height) {
  if (source.length !== width * height || width < 1 || height < 1) throw new Error('南昌高程栅格长度不匹配')
  let values = new Int16Array(source)
  const neighbours = new Int16Array(9)
  for (let pass = 0; pass < 2; pass++) {
    const filtered = new Int16Array(values)
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      const i = y * width + x, h = values[i]
      if (h >= -50 && h <= 1000 && Math.abs(h - values[i - 1]) <= 120 && Math.abs(h - values[i + 1]) <= 120
        && Math.abs(h - values[i - width]) <= 120 && Math.abs(h - values[i + width]) <= 120) continue
      let n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) neighbours[n++] = values[i + dy * width + dx]
      neighbours.sort()
      const median = neighbours[4]
      if (Math.abs(h - median) > 120 || h < -50 || h > 1000) filtered[i] = median
    }
    values = filtered
  }
  return values
}

// Browser-side reader for public/nanchang/elevation.bin.
// The grid is WGS84, north-to-south and west-to-east, in Int16 metres.
export async function loadNanchangElevation(base = '/nanchang/') {
  const root = base.endsWith('/') ? base : `${base}/`
  const [metadata, response] = await Promise.all([
    fetch(`${root}elevation.json`).then(result => {
      if (!result.ok) throw new Error(`elevation metadata ${result.status}`)
      return result.json()
    }),
    fetch(`${root}elevation.bin`).then(result => {
      if (!result.ok) throw new Error(`elevation grid ${result.status}`)
      return result.arrayBuffer()
    })
  ])
  const values = cleanNanchangElevation(new Int16Array(response), metadata.width, metadata.height)
  const sample = (lon, lat) => {
    const x = Math.max(0, Math.min(metadata.width - 1, (lon - metadata.west) / (metadata.east - metadata.west) * (metadata.width - 1)))
    const y = Math.max(0, Math.min(metadata.height - 1, (metadata.north - lat) / (metadata.north - metadata.south) * (metadata.height - 1)))
    const x0 = Math.floor(x), y0 = Math.floor(y)
    const x1 = Math.min(metadata.width - 1, x0 + 1), y1 = Math.min(metadata.height - 1, y0 + 1)
    const xf = x - x0, yf = y - y0
    const at = (ix, iy) => values[iy * metadata.width + ix]
    return (at(x0, y0) * (1 - xf) + at(x1, y0) * xf) * (1 - yf) + (at(x0, y1) * (1 - xf) + at(x1, y1) * xf) * yf
  }
  return { metadata, values, sample }
}

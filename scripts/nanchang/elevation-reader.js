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
  const values = new Int16Array(response)
  if (values.length !== metadata.width * metadata.height) throw new Error('南昌高程栅格长度不匹配')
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

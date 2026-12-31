import { prepareParkLayout } from './park-layout.js'

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ placements: prepareParkLayout(data) })
  } catch (error) {
    self.postMessage({ error: String(error?.message || error) })
  }
}

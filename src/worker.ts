import { detect } from './detect'

self.onmessage = ({ data }) => {
  try {
    self.postMessage(detect(data))
  } catch {
    self.postMessage(null)
  }
}

import Detector from './worker?worker&inline'
import samplePhoto from '../assets/sample.webp'
import { useEffect, useRef, useState } from 'react'
import type { Scan, Tile } from './detect'

export type Pair = [number, number]
export interface Reading {
  tile?: Tile
  values: Pair
  colors?: [string, string]
  edited?: boolean
}
export type Crop = { x: number; y: number; w: number; h: number }
export const whole: Crop = { x: 0, y: 0, w: 1, h: 1 }
type Source = 'sample' | 'photo' | 'camera' | 'live'
type Picture = HTMLCanvasElement
interface Result {
  readings: Reading[]
  warning: boolean
  source: Source
  width: number
  height: number
  picture?: Picture
  stable?: boolean
}
const empty: Result = { readings: [], warning: false, source: 'sample', width: 4, height: 3 }
export const sum = ([a, b]: Pair) => a + b
export const total = (pairs: Pair[]) => pairs.reduce((v, p) => v + sum(p), 0)

function signature(scan: Scan) {
  return scan.tiles
    .map((t) =>
      t.sides
        .map((s) => s.length)
        .sort()
        .join('-'),
    )
    .sort()
    .join(',')
}

function format(scan: Scan) {
  const tiles = scan.tiles
  // Read from the top row down and orient each face like its photo.
  for (const tile of tiles) {
    const {
      along: { x, y },
    } = tile
    if ((Math.abs(x) > Math.abs(y) ? x : y) < 0) {
      tile.sides.reverse()
      tile.along = { x: -x, y: -y }
      tile.across = { x: -tile.across.x, y: -tile.across.y }
    }
  }
  const waiting = [...tiles].sort((a, b) => a.y - b.y)
  const list: Reading[] = []
  while (waiting.length) {
    const first = waiting[0]
    const edge = first.y + Math.hypot(first.across.x, first.across.y) * 0.55
    const row = waiting.splice(0, waiting.filter((t) => t.y < edge).length).sort((a, b) => a.x - b.x)
    for (const tile of row)
      list.push({
        tile,
        values: tile.sides.map((s) => s.length) as Pair,
        colors: tile.sides.map((s) => s[0]?.color || '#194839') as [string, string],
      })
  }
  return list
}

export function draw(source: HTMLVideoElement | HTMLImageElement | Picture, maxEdge: number, crop = whole) {
  const w =
    'videoWidth' in source ? source.videoWidth : 'naturalWidth' in source ? source.naturalWidth : source.width
  const h =
    'videoHeight' in source
      ? source.videoHeight
      : 'naturalHeight' in source
        ? source.naturalHeight
        : source.height
  if (!w || !h) throw Error('No image')
  const canvas = document.createElement('canvas')
  const ratio = Math.min(1, maxEdge / Math.max(w * crop.w, h * crop.h))
  canvas.width = Math.max(1, Math.round(w * crop.w * ratio))
  canvas.height = Math.max(1, Math.round(h * crop.h * ratio))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, w * crop.x, h * crop.y, w * crop.w, h * crop.h, 0, 0, canvas.width, canvas.height)
  return canvas
}

const retry = 'Try uploading a clear photo or opening the camera again.'
export function useScanner(onCapture?: (tiles: Pair[]) => void) {
  const [result, setResult] = useState(empty)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(!onCapture)
  const [opening, setOpening] = useState(false)
  const [canFlip, setCanFlip] = useState(false)
  const [crop, setCrop] = useState(whole)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const original = useRef<Picture | null>(null)
  const facing = useRef('environment')
  const worker = useRef<Worker | null>(null)
  const generation = useRef(0)
  const recent = useRef<string[]>([])
  const previous = useRef(empty)
  const live = result.source === 'live'

  function stop() {
    generation.current++
    worker.current?.terminate()
    worker.current = null
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
    return generation.current
  }

  function analyze(canvas: Picture) {
    return new Promise<Scan>((resolve, reject) => {
      const thread = (worker.current ??= new Detector())
      thread.onmessage = ({ data }) => (data ? resolve(data) : reject())
      thread.onerror = () => reject()
      const { width, height } = canvas
      const frame = canvas.getContext('2d')!.getImageData(0, 0, width, height)
      thread.postMessage(frame, [frame.data.buffer])
    })
  }

  async function still(
    image: Picture,
    source: Exclude<Source, 'live'>,
    area = whole,
    history: string[] = [],
    fresh = false,
  ) {
    const id = stop()
    setBusy(true)
    setError('')
    setOpening(false)
    try {
      let picture = draw(image, 1800, area)
      let scan = await analyze(picture)
      if (id !== generation.current) return
      // Compare two pixel scales on user captures. A disagreement requires review.
      let mismatch = false
      if (source !== 'sample') {
        const reduced = draw(picture, Math.round(Math.max(picture.width, picture.height) * 0.77))
        const other = await analyze(reduced)
        if (id !== generation.current) return
        mismatch = signature(scan) !== signature(other)
        if (
          (!scan.tiles.length && other.tiles.length) ||
          (scan.warning && !other.warning && other.tiles.length >= scan.tiles.length)
        ) {
          picture = reduced
          scan = other
        }
        if (history.length >= 3 && !history.includes(signature(scan))) mismatch = true
      }
      original.current = image
      setCrop(area)
      const next = {
        picture,
        width: picture.width,
        height: picture.height,
        source,
        readings: format(scan),
        warning: scan.warning || mismatch,
      }
      previous.current = next
      setResult(next)
      if (
        fresh &&
        onCapture &&
        next.readings.length &&
        !next.warning &&
        !next.readings.some((r) => r.tile?.uncertain || sum(r.values) === 0)
      ) {
        onCapture(next.readings.map((r) => r.values))
      }
    } catch {
      if (id === generation.current) {
        setError('Could not scan this image. ' + retry)
        setResult(previous.current)
      }
    } finally {
      if (id === generation.current) setBusy(false)
    }
  }

  async function loadPhoto(file?: File) {
    const id = stop()
    setOpening(false)
    setBusy(true)
    setError('')
    const url = file ? URL.createObjectURL(file) : samplePhoto
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (id === generation.current)
        await still(draw(img, 3600), file ? 'photo' : 'sample', whole, [], !!file)
    } catch {
      if (id !== generation.current) return
      setResult(previous.current)
      setError('This image could not be opened. Try a JPEG, PNG or WebP photo.')
      setBusy(false)
    } finally {
      if (file) URL.revokeObjectURL(url)
    }
  }

  function close() {
    stop()
    setResult(previous.current)
    setOpening(false)
    setBusy(false)
  }
  async function startCamera(flip = false) {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live camera needs HTTPS or localhost. You can still upload a photo here.')
      return
    }
    if (!live) previous.current = result
    const id = stop()
    setOpening(true)
    setError('')
    setBusy(false)
    if (flip) facing.current = facing.current === 'environment' ? 'user' : 'environment'
    recent.current = []
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facing.current },
          width: { ideal: 1920 },
          height: { ideal: 1440 },
        },
      })
      if (id !== generation.current) {
        feed.getTracks().forEach((t) => t.stop())
        return
      }
      stream.current = feed
      feed.getVideoTracks()[0].onended = () => {
        if (id === generation.current) {
          close()
          setError('Camera disconnected. ' + retry)
        }
      }
      const player = video.current!
      player.srcObject = feed
      await player.play()
      if (id !== generation.current) return
      setOpening(false)
      navigator.mediaDevices
        .enumerateDevices?.()
        .then((devices) => {
          if (id === generation.current) setCanFlip(devices.filter((d) => d.kind === 'videoinput').length > 1)
        })
        .catch(() => {})
      setResult({ ...empty, source: 'live', width: player.videoWidth, height: player.videoHeight })
      while (id === generation.current) {
        if (player.readyState >= 2) {
          const frame = draw(player, 1024)
          const scan = await analyze(frame)
          if (id !== generation.current) break
          const key = signature(scan)
          recent.current = [...recent.current.slice(-2), key]
          const stable = !!key && recent.current.length === 3 && recent.current.every((s) => s === key)
          setResult({
            width: frame.width,
            height: frame.height,
            source: 'live',
            readings: format(scan),
            warning: scan.warning,
            stable,
          })
        }
        await new Promise((r) => setTimeout(r, 140))
      }
    } catch (err) {
      if (id !== generation.current) return
      close()
      setError(
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission is off. Allow camera access in site settings or upload a photo.'
          : 'Could not start the camera. Close other apps using it or upload a photo.',
      )
    }
  }

  useEffect(() => {
    if (onCapture) void startCamera()
    else void loadPhoto()
    function release() {
      if (stream.current) close()
    }
    const visibility = () => {
      if (document.hidden) release()
    }
    window.addEventListener('pagehide', release)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      window.removeEventListener('pagehide', release)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])

  function capture() {
    if (video.current?.readyState && video.current.videoWidth)
      void still(draw(video.current, 3000), 'camera', whole, recent.current, true)
  }

  function update(readings: Reading[]) {
    const next = { ...result, readings }
    previous.current = next
    setResult(next)
  }
  return {
    result,
    live,
    video,
    error,
    busy,
    opening,
    canFlip,
    original,
    crop,
    loadPhoto,
    startCamera,
    close,
    capture,
    update,
    clearError: () => setError(''),
    applyCrop: (area: Crop) => {
      if (original.current && !live)
        void still(original.current, result.source as Exclude<Source, 'live'>, area)
    },
  }
}

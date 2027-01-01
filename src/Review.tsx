import { useEffect, useRef, useState, type ReactNode, type PointerEvent } from 'react'
import { Check, Minus, Plus, Trash2, X, RotateCcw } from 'lucide-react'
import { faces, patterns } from './patterns'
import { tilePoints } from './game'
import { whole, sum, type Reading, type Pair, type Crop } from './scanner'

export function Domino({ reading, large = false }: { reading: Reading; large?: boolean }) {
  return (
    <svg className={large ? 'domino large' : 'domino'} viewBox="0 0 60 30" aria-hidden="true">
      <rect
        x=".75"
        y=".75"
        width="58.5"
        height="28.5"
        rx="5"
        fill="#fffefa"
        stroke="#ccd3cc"
        strokeWidth="1.3"
      />
      <path d="M30 4v22" stroke="#717d77" strokeWidth="1.7" />
      {reading.values.flatMap((n, i) => {
        const spots = faces[n] || patterns.find((s) => s.length === n) || []
        return spots.map(([x, y], k) => (
          <circle
            key={i + '-' + k}
            cx={15 + i * 30 + x * 26}
            cy={15 + y * 26}
            r={n >= 10 ? 1.96 : 2.54}
            fill={reading.colors?.[i] || '#205344'}
          />
        ))
      })}
    </svg>
  )
}

export function HandGrid({
  readings,
  blank,
  select,
}: {
  readings: Reading[]
  blank: number
  select: (i: number) => void
}) {
  return (
    <div className="hand-grid">
      {readings.map((r, i) => (
        <button key={i} aria-label={'Edit tile ' + (i + 1)} type="button" onClick={() => select(i)}>
          <Domino reading={r} />
          {tilePoints(r.values, blank)}
        </button>
      ))}
    </div>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
      aria-labelledby="dialog-title"
    >
      <section>
        <div className="dialog-head">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

export function Editor({
  reading,
  commit,
  remove,
  close,
}: {
  reading?: Reading
  commit: (r: Reading) => void
  remove: () => void
  close: () => void
}) {
  const [values, setValues] = useState<Pair>(reading?.values ?? [0, 0])
  const changed: Reading = { ...reading, values, edited: true }
  function step(i: number, d: number) {
    const next: Pair = [...values]
    next[i] = Math.max(0, Math.min(15, next[i] + d))
    setValues(next)
  }
  return (
    <Modal title={reading ? 'Edit tile' : 'Add a tile'} close={close}>
      <div className="edit-preview">
        <Domino large reading={changed} />
        <strong>{sum(values)} pips</strong>
      </div>
      <div className="halves">
        {values.map((n, i) => (
          <div key={i}>
            <span>Side {i + 1}</span>
            <div className="stepper">
              <button aria-label={'Decrease side ' + (i + 1)} disabled={!n} onClick={() => step(i, -1)}>
                <Minus />
              </button>
              <strong>{n}</strong>
              <button aria-label={'Increase side ' + (i + 1)} disabled={n >= 15} onClick={() => step(i, 1)}>
                <Plus />
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="actions">
        {reading && (
          <button className="plain danger" onClick={remove}>
            <Trash2 />
            Remove
          </button>
        )}
        <button className="primary" onClick={() => commit(changed)}>
          <Check />
          {reading ? 'Apply changes' : 'Add tile'}
        </button>
      </div>
    </Modal>
  )
}

export function CanvasImage({ picture }: { picture: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.width = picture.width
    el.height = picture.height
    el.getContext('2d')!.drawImage(picture, 0, 0)
  }, [picture])
  return <canvas ref={ref} aria-label="Domino scan" />
}

export function CropDialog({
  picture,
  initial,
  apply,
  close,
}: {
  picture: HTMLCanvasElement
  initial: Crop
  apply: (area: Crop) => void
  close: () => void
}) {
  const [area, setArea] = useState(initial)
  const drag = useRef<{ x: number; y: number } | null>(null)
  function position(e: PointerEvent) {
    const box = e.currentTarget.getBoundingClientRect()
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    return { x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) }
  }
  function begin(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const handle = (e.target as HTMLElement).dataset.handle
    drag.current = handle
      ? { x: area.x + (handle.includes('l') ? area.w : 0), y: area.y + (handle.includes('t') ? area.h : 0) }
      : position(e)
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const p = drag.current
    if (!p) return
    const q = position(e)
    setArea({ x: Math.min(q.x, p.x), y: Math.min(q.y, p.y), w: Math.abs(p.x - q.x), h: Math.abs(p.y - q.y) })
  }
  return (
    <Modal wide title="Scan area" close={close}>
      <p>Drag around the tiles you want to count. Keep both ends in view.</p>
      <div
        className="cropper"
        style={{
          aspectRatio: picture.width / picture.height,
          maxWidth: 'min(100%, ' + (picture.width / picture.height) * 57 + 'dvh)',
        }}
        onPointerDown={begin}
        onPointerMove={move}
        onLostPointerCapture={() => {
          drag.current = null
        }}
      >
        <CanvasImage picture={picture} />
        <div
          className="selection"
          style={{
            left: area.x * 100 + '%',
            top: area.y * 100 + '%',
            width: area.w * 100 + '%',
            height: area.h * 100 + '%',
          }}
        >
          {['tl', 'tr', 'bl', 'br'].map((c) => (
            <i key={c} data-handle={c} className={c} />
          ))}
        </div>
      </div>
      <div className="actions">
        <button className="secondary" onClick={() => setArea(whole)}>
          <RotateCcw />
          Reset
        </button>
        <button className="primary" disabled={area.w < 0.04 || area.h < 0.04} onClick={() => apply(area)}>
          Scan area
        </button>
      </div>
    </Modal>
  )
}

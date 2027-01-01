import { useEffect, useRef, useState } from 'react'
import { doubles, points, tilePoints, type Game } from './game'
import {
  ArrowLeft,
  ArrowRight,
  Pencil,
  Bookmark,
  Camera,
  Check,
  ChevronRight,
  CircleHelp,
  Crop,
  Eye,
  EyeOff,
  History,
  Image as ImageIcon,
  Layers,
  LoaderCircle,
  LockKeyhole,
  Maximize,
  Plus,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react'
import { useScanner, sum, total, type Reading, type Pair } from './scanner'
import { CanvasImage, CropDialog, Domino, Editor, HandGrid, Modal } from './Review'

const key = 'pipcount.scans.v1'
type Saved = { id: number; pairs: Pair[] }
function getHistory(): Saved[] {
  try {
    const items = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(items)
      ? items.filter(
          (s) =>
            Number.isFinite(s?.id) &&
            Array.isArray(s.pairs) &&
            s.pairs.every((p: Pair) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger)),
        )
      : []
  } catch {
    return []
  }
}

function Marks({
  blank = 0,
  readings,
  width,
  height,
  active,
  setActive,
  onClick,
  live,
}: {
  blank?: number
  readings: Reading[]
  width: number
  height: number
  active: number
  setActive: (i: number) => void
  onClick: (i: number) => void
  live: boolean
}) {
  const pips = live ? [] : readings.flatMap((r) => r.tile?.sides.flat() ?? [])
  const badges: { x: number; y: number }[] = []
  // If a label would cover a pip, try the other end of the divider.
  function crowded(x: number, y: number) {
    const radius = width * 0.035
    return (
      x < 0 ||
      x > width ||
      y < 0 ||
      y > height ||
      badges.some((p) => Math.hypot(p.x - x, p.y - y) < 2 * radius) ||
      pips.some((p) => Math.hypot(p.x - x, p.y - y) < p.radius + radius)
    )
  }
  return (
    <div className="marks">
      {readings.map(({ tile, values, edited }, i) => {
        if (!tile) return null
        const { along, across, x, y } = tile
        const angle = Math.atan2(along.y, along.x)
        const a = Math.hypot(along.x, along.y) * 1.085,
          b = Math.hypot(across.x, across.y) * 0.59
        const dx = Math.sin(angle) * b
        const dy = -Math.cos(angle) * b
        const side = !live && crowded(x + dx, y + dy) ? (crowded(x - dx, y - dy) ? 0 : -1) : 1
        const tagX = x + side * dx
        const tagY = y + side * dy
        badges.push({ x: tagX, y: tagY })
        return (
          <button
            key={i}
            disabled={live}
            className={
              'mark' + (active === i ? ' selected' : '') + (tile.uncertain && !edited ? ' flagged' : '')
            }
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(-1)}
            aria-label={'Edit tile ' + (i + 1) + ', ' + sum(values) + ' pips'}
            onClick={() => onClick(i)}
            style={{
              left: ((x - a) / width) * 100 + '%',
              top: ((y - b) / height) * 100 + '%',
              width: ((a * 2) / width) * 100 + '%',
              height: ((b * 2) / height) * 100 + '%',
            }}
          >
            <span className="outline" style={{ transform: 'rotate(' + angle + 'rad)' }} />
            <span
              className="tag"
              style={{
                left: ((tagX - x + a) / (2 * a)) * 100 + '%',
                top: ((tagY - y + b) / (2 * b)) * 100 + '%',
              }}
            >
              {tilePoints(values, blank)}
            </span>
          </button>
        )
      })}
    </div>
  )
}

type Target = {
  player: string
  engine: number
  blank: number
  replace: boolean
  apply: (tiles: Pair[]) => void
  manual: () => void
}
export function Scanner({
  target,
  back,
  game,
  assign,
}: {
  target?: Target
  back: () => void
  game?: Game
  assign?: (player: number, tiles: Pair[]) => void
}) {
  const scanner = useScanner(!!target)
  const { result, live, opening, busy, error } = scanner
  const { width, height, source, readings, picture, warning } = result
  const reviewing = !!target && !!picture && !live && !opening
  const [dialog, setDialog] = useState<
    'assign' | 'help' | 'history' | 'crop' | 'tiles' | 'edit' | 'zoom' | null
  >(null)
  const [edit, setEdit] = useState(-1)
  const [active, setActive] = useState(-1)
  const [marks, setMarks] = useState(true)
  const [saved, setSaved] = useState<Saved[]>(getHistory)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [storageError, setStorageError] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const nativePhoto = target && error && navigator.maxTouchPoints > 0
  function pickPhoto(take = false) {
    const el = input.current
    if (!el) return
    if (take) el.setAttribute('capture', 'environment')
    else el.removeAttribute('capture')
    el.click()
  }
  const pairs = readings.map((r) => r.values)
  const score = target ? points(pairs, target.blank) : total(pairs)
  const hasBlank = target && target.blank !== 0 && pairs.some((p) => sum(p) === 0)
  const sample = source === 'sample'
  const hasSaved = saved.some((s) => s.id === savedId)
  const close = () => {
    setDialog(null)
    setActive(-1)
  }
  function beginEdit(i: number) {
    if (live || busy) return
    setEdit(i)
    setDialog('edit')
  }
  function change(next: Reading[]) {
    scanner.update(next)
    setMarks(true)
    setSavedId(null)
    close()
  }
  function store(items: Saved[]) {
    try {
      localStorage.setItem(key, JSON.stringify(items))
      setSaved(items)
      setStorageError(false)
      return true
    } catch {
      setStorageError(true)
      return false
    }
  }
  function save() {
    if (hasSaved) {
      setDialog('history')
      return
    }
    const id = Date.now()
    if (store([{ id, pairs }, ...saved])) setSavedId(id)
  }
  useEffect(() => {
    setSavedId(null)
    setActive(-1)
    setMarks(true)
    if (picture && target) window.scrollTo(0, 0)
    if (list.current) list.current.scrollTop = 0
  }, [picture])
  const overlay = (
    <Marks
      blank={target?.blank}
      {...{ readings, width, height, live, active, setActive }}
      onClick={beginEdit}
    />
  )
  const mode = live
    ? result.stable
      ? 'Steady'
      : 'Live'
    : sample
      ? 'Sample scan'
      : source === 'camera'
        ? 'Captured'
        : 'Photo'
  const busyLabel = opening ? 'Opening camera…' : 'Counting pips…'
  const countLabel = readings.length + (readings.length === 1 ? ' tile' : ' tiles')
  return (
    <>
      <header>
        <nav className="container">
          <button className="plain back-board" onClick={back}>
            <ArrowLeft />
            Scorecard
          </button>
          <div className="nav-actions">
            {target ? (
              <button className="plain" onClick={target.manual}>
                <Pencil />
                Enter score
              </button>
            ) : (
              <button className="plain" onClick={() => setDialog('history')}>
                <History />
                History
              </button>
            )}
            <button className="plain" onClick={() => setDialog('help')} aria-label="How to scan">
              <CircleHelp />
              <span>How to scan</span>
            </button>
          </div>
        </nav>
      </header>
      <main className={'container' + (target ? ' player-scan' : '') + (reviewing ? ' reviewing' : '')}>
        <div className="intro">
          {target ? (
            <>
              <h1>
                {target.player} <span>· Double {target.engine}</span>
              </h1>
              <p>
                {reviewing
                  ? !pairs.length
                    ? 'Check that the whole hand is in the photo.'
                    : target.replace
                      ? 'Check the labels. Confirming will replace the previous score.'
                      : 'Check each label. Tap a tile to correct it.'
                  : 'Capture this player’s tiles, then review the score.'}
              </p>
            </>
          ) : (
            <>
              <h1>Domino scanner</h1>
              <p>Lay your tiles face up, then use your camera or upload a photo.</p>
            </>
          )}
        </div>
        <div className="workspace">
          <section className="scanner" aria-label="Scanner">
            <div className={'stage' + (live ? ' live' : '')}>
              <div
                className={'media' + (height > width ? ' portrait' : '')}
                style={
                  {
                    '--frame': width / height,
                    width: width / height < 4 / 3 ? (width / height) * 75 + '%' : '100%',
                    aspectRatio: width / height,
                  } as React.CSSProperties
                }
              >
                <video ref={scanner.video} muted playsInline autoPlay hidden={!live} />
                {picture && !live && <CanvasImage picture={picture} />}
                {marks && !busy && !opening && overlay}
              </div>
              {target && !picture && !live && !opening && !busy && (
                <div className="offline">
                  <Camera />
                  <strong>Camera paused</strong>
                  <span>Open the camera or upload a photo.</span>
                </div>
              )}
              <div className="topbar">
                <span className="mode">
                  {reviewing ? <Layers /> : live ? <i /> : sample ? <ScanLine /> : <ImageIcon />}
                  {reviewing ? countLabel : target && sample ? 'Score scan' : mode}
                </span>
                <div>
                  {live && scanner.canFlip && (
                    <button className="glass" title="Switch camera" onClick={() => scanner.startCamera(true)}>
                      <SwitchCamera />
                    </button>
                  )}
                  {reviewing && (
                    <button
                      className="glass"
                      title={source === 'camera' ? 'Upload photo' : 'Open camera'}
                      disabled={busy}
                      onClick={() => (source === 'camera' ? pickPhoto() : scanner.startCamera())}
                    >
                      {source === 'camera' ? <Upload /> : <Camera />}
                    </button>
                  )}
                  {!live && picture && (
                    <button
                      className="glass"
                      title="Crop scan area"
                      aria-label="Crop scan area"
                      disabled={busy || opening}
                      onClick={() => setDialog('crop')}
                    >
                      <Crop />
                    </button>
                  )}
                  <button
                    className="glass"
                    title={marks ? 'Hide detections' : 'Show detections'}
                    onClick={() => setMarks((v) => !v)}
                  >
                    {marks ? <Eye /> : <EyeOff />}
                  </button>
                  {!live && picture && (
                    <button
                      className="glass"
                      title="Enlarge scan"
                      disabled={busy || opening}
                      onClick={() => setDialog('zoom')}
                    >
                      <Maximize />
                    </button>
                  )}
                </div>
              </div>
              {(busy || opening) && (
                <div className="busy" role="status">
                  <LoaderCircle className="spin" />
                  {busyLabel}
                </div>
              )}
              {live && !busy && (
                <div className="live-hint">
                  {!readings.length
                    ? 'Point the camera at your tiles'
                    : !result.stable
                      ? 'Hold steady'
                      : score + (target ? ' pts · ' : ' pips · ') + (warning ? 'Check tiles' : countLabel)}
                </div>
              )}
            </div>
            <input
              ref={input}
              hidden
              type="file"
              accept="image/*"
              aria-label="Choose photo"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void scanner.loadPhoto(f)
                e.target.value = ''
              }}
            />
            {reviewing ? (
              <div className="scan-commit">
                {!busy && (warning || !readings.length || hasBlank) && (
                  <div className="notice" role="status">
                    <TriangleAlert />
                    <span>
                      {!readings.length
                        ? 'No tiles found. Retry or use Edit to add a tile.'
                        : warning && 'Check for missed or unclear tiles. '}
                      {hasBlank && 'Double blank counts as ' + target.blank + ' points.'}
                    </span>
                  </div>
                )}
                <div className="review-actions">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      source === 'photo'
                        ? pickPhoto(input.current?.hasAttribute('capture'))
                        : scanner.startCamera()
                    }
                  >
                    <RefreshCw />
                    Retry
                  </button>
                  <button className="secondary" disabled={busy} onClick={() => setDialog('tiles')}>
                    <Pencil />
                    Edit
                  </button>
                  <button
                    className="primary confirm"
                    disabled={busy || !pairs.length}
                    onClick={() => target.apply(pairs)}
                  >
                    <Check />
                    Confirm{pairs.length > 0 && ' ' + score + (score === 1 ? ' pt' : ' pts')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="capture-actions">
                {live ? (
                  <button className="primary" onClick={scanner.capture} disabled={busy || opening}>
                    <Camera />
                    {target ? 'Capture score' : 'Capture scan'}
                  </button>
                ) : (
                  !opening && (
                    <button
                      className="primary"
                      onClick={() => (nativePhoto ? pickPhoto(true) : scanner.startCamera())}
                      disabled={busy}
                    >
                      <Camera />
                      {nativePhoto ? 'Take photo' : source === 'camera' ? 'Scan again' : 'Open camera'}
                    </button>
                  )
                )}
                {target && live && (
                  <button
                    className="secondary pick"
                    title="Upload photo"
                    aria-label="Upload photo"
                    disabled={busy}
                    onClick={() => pickPhoto()}
                  >
                    <Upload />
                  </button>
                )}
                {live || opening ? (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={target && !scanner.original.current ? back : scanner.close}
                  >
                    <X />
                    Cancel
                  </button>
                ) : (
                  <button className="secondary" disabled={busy} onClick={() => pickPhoto()}>
                    <Upload />
                    Upload photo
                  </button>
                )}
              </div>
            )}
            {error && (
              <div role="alert" className="notice">
                <TriangleAlert />
                <span>{error}</span>
                <button className="icon" onClick={scanner.clearError} aria-label="Dismiss">
                  <X />
                </button>
              </div>
            )}
            <div className="private">
              <LockKeyhole />
              Photos stay on your device
            </div>
          </section>
          <section className="summary" aria-label="Scan result">
            <div className="score">
              <div>
                <h2>{target ? 'Round score' : 'Total pips'}</h2>
                <strong aria-live={live ? 'off' : 'polite'}>{busy ? '–' : score}</strong>
              </div>
              <span className="count">
                <Layers />
                {busy ? 'Scanning' : countLabel}
              </span>
            </div>
            {warning && !busy && !live && !reviewing && !!readings.length && (
              <div className="notice">
                <TriangleAlert />
                <span>Check the count. Some tiles may be cut off, covered or unclear.</span>
              </div>
            )}
            {hasBlank && !reviewing && (
              <div className="notice">Double blank counts as {target.blank} points.</div>
            )}
            <div className="breakdown">
              <div className="list-title">
                <h2>Tile breakdown</h2>
                {!live && (
                  <button className="add plain" onClick={() => beginEdit(-1)} disabled={busy}>
                    <Plus />
                    Add tile
                  </button>
                )}
              </div>
              <div ref={list} className="rows">
                {!busy &&
                  readings.map((r, i) => (
                    <button
                      key={i}
                      disabled={live}
                      className={'tile-row' + (active === i ? ' selected' : '')}
                      onMouseEnter={() => setActive(i)}
                      onMouseLeave={() => setActive(-1)}
                      onClick={() => beginEdit(i)}
                      aria-label={
                        'Tile ' + (i + 1) + ', ' + r.values.join(' plus ') + ', ' + sum(r.values) + ' pips'
                      }
                    >
                      <Domino reading={r} />
                      <span className="equation">
                        {target && target.blank !== 0 && sum(r.values) === 0 ? (
                          'Double blank'
                        ) : (
                          <>
                            {r.values[0]} <span>+</span> {r.values[1]}
                          </>
                        )}
                      </span>
                      {r.tile?.uncertain && !r.edited && <TriangleAlert className="warn" />}
                      {r.edited && <small>Edited</small>}
                      <strong>{target ? tilePoints(r.values, target.blank) : sum(r.values)}</strong>
                      {!live && <ChevronRight />}
                    </button>
                  ))}
                {!readings.length && !busy && (
                  <div className="empty">
                    <ScanLine />
                    <strong>{live ? 'Looking for tiles…' : 'No tiles found'}</strong>
                    <span>Fit each whole tile in the frame with the center line visible.</span>
                  </div>
                )}
              </div>
            </div>
            {!target && (
              <div className="save">
                {game && !live && !sample && !!pairs.length && (
                  <button
                    className="primary assign-score"
                    disabled={busy || opening}
                    onClick={() => setDialog('assign')}
                  >
                    <Plus />
                    Add to scorecard
                  </button>
                )}
                {live ? (
                  <button className="secondary" onClick={scanner.capture} disabled={busy || opening}>
                    <ScanLine />
                    Capture to review
                  </button>
                ) : (
                  <button
                    className={'save-btn' + (hasSaved ? ' saved' : '')}
                    disabled={busy || !readings.length}
                    onClick={save}
                  >
                    {hasSaved ? (
                      <>
                        <Check />
                        Saved to history
                        <ArrowRight />
                      </>
                    ) : (
                      <>
                        <Bookmark />
                        Save scan
                      </>
                    )}
                  </button>
                )}
                {storageError && (
                  <small role="alert">Device storage unavailable. This change could not be saved.</small>
                )}
              </div>
            )}
          </section>
        </div>
        {!target && !live && !sample && (
          <button className="plain reset" disabled={busy} onClick={() => scanner.loadPhoto()}>
            <RefreshCw />
            Back to sample
          </button>
        )}
      </main>
      {dialog === 'assign' && game && (
        <Modal title="Add to scorecard" close={close}>
          <p>
            Double {doubles(game)[game.round]} · {points(pairs, game.blank)} points for this hand
            {game.blank && pairs.some((p) => sum(p) === 0)
              ? ' including ' + game.blank + ' for double blank'
              : ''}
            .
          </p>
          {game.names.map((name, i) =>
            game.rows[game.round][i] === null ? (
              <button key={i} className="choose-player" onClick={() => assign?.(i, pairs)}>
                {name}
                <ChevronRight />
              </button>
            ) : null,
          )}
        </Modal>
      )}
      {dialog === 'help' && (
        <Modal title="How to scan" close={close}>
          <div className="tips">
            <div>
              <Layers />
              <div>
                <strong>Spread tiles face up</strong>
                <p>
                  Use a plain surface and leave space between tiles. Keep the dark dividers and every pip
                  visible.
                </p>
              </div>
            </div>
            <div>
              <Camera />
              <div>
                <strong>Hold the camera overhead</strong>
                <p>
                  Fill the frame with the whole group in even light. Wait for “Steady” and capture the scan.
                  You can also upload a photo.
                </p>
              </div>
            </div>
            <div>
              <ScanLine />
              <div>
                <strong>Check the total</strong>
                <p>
                  Each badge shows one tile’s value. Tap a tile to edit or remove it. Use Add tile for a miss
                  or crop out other objects.
                </p>
              </div>
            </div>
          </div>
          <p>
            Designed for white dominoes with colored pips, including double-twelve sets. The sample is a
            generated test image.
          </p>
          <button className="primary" onClick={close}>
            Got it
          </button>
        </Modal>
      )}
      {dialog === 'history' && (
        <Modal title="Scan history" close={close}>
          {!saved.length ? (
            <div className="empty">
              <History />
              <strong>No saved scans yet</strong>
              <span>Save a scan to keep the total and tile values on this device.</span>
            </div>
          ) : (
            <>
              <p>Only totals and tile values are saved on this device.</p>
              {saved.map((s) => (
                <div key={s.id} className="saved-row">
                  <details>
                    <summary>
                      <strong>{total(s.pairs)} pips</strong>
                      <span>
                        {s.pairs.length} {s.pairs.length === 1 ? 'tile' : 'tiles'}
                      </span>
                      <time>
                        {new Date(s.id).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </summary>
                    <div>
                      {s.pairs.map((p, i) => (
                        <Domino key={i} reading={{ values: p }} />
                      ))}
                    </div>
                  </details>
                  <button
                    className="icon danger"
                    aria-label={'Delete scan with ' + total(s.pairs) + ' pips'}
                    onClick={() => store(saved.filter((x) => x !== s))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          )}
          {storageError && <small role="alert">Unable to update history.</small>}
        </Modal>
      )}
      {dialog === 'tiles' && target && (
        <Modal title="Edit tiles" close={close}>
          {!!readings.length && (
            <>
              <p>Choose a tile to change its pips or remove it.</p>
              <HandGrid readings={readings} blank={target.blank} select={beginEdit} />
            </>
          )}
          <div className="actions">
            <button className="secondary" onClick={() => beginEdit(-1)}>
              <Plus />
              Add tile
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'edit' && (
        <Editor
          reading={readings[edit]}
          close={close}
          remove={() => change(readings.filter((_, i) => i !== edit))}
          commit={(r) => {
            change(edit < 0 ? [...readings, r] : readings.map((v, i) => (i === edit ? r : v)))
            if (edit < 0) requestAnimationFrame(() => list.current?.scrollTo(0, list.current.scrollHeight))
          }}
        />
      )}
      {dialog === 'crop' && scanner.original.current && (
        <CropDialog
          picture={scanner.original.current}
          initial={scanner.crop}
          close={close}
          apply={(a) => {
            close()
            scanner.applyCrop(a)
          }}
        />
      )}
      {dialog === 'zoom' && picture && (
        <Modal wide title={'Scan · ' + score + (target ? ' points' : ' pips')} close={close}>
          <div
            className="zoom"
            style={{ aspectRatio: width / height, maxWidth: 'min(100%, ' + (width / height) * 72 + 'dvh)' }}
          >
            <CanvasImage picture={picture} />
            {marks && overlay}
          </div>
        </Modal>
      )}
    </>
  )
}

import { useState } from 'react'
import {
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  History,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
} from 'lucide-react'
import { Domino, Modal, Editor } from './Review'
import {
  blanks,
  defaults,
  doubles,
  sets,
  leading,
  points,
  hasScores,
  tilePoints,
  type Cell,
  type Entry,
  type Game,
  type Settings,
} from './game'

export const palette = [
  '#087455',
  '#c85336',
  '#346bbb',
  '#955bad',
  '#c67714',
  '#217b8c',
  '#c44174',
  '#566545',
]
export function Seat({ i }: { i: number }) {
  return (
    <span className="seat" aria-hidden="true" style={{ color: palette[i] }}>
      <svg viewBox="0 0 32 28" fill="currentColor">
        <path
          d="M2 19h28v2H2zM4 12q0-2 2-2h12v8H4zm1-8h7l-1 5H6zm11-2h13v3H16zm2 4h10v12H18zm2 2v5h5V8Z"
          fillRule="evenodd"
        />
        <circle cx="7" cy="23" r="3" />
        <circle cx="15" cy="23" r="3" />
        <circle cx="24" cy="23" r="3" />
      </svg>
    </span>
  )
}

export function Setup({
  game,
  fresh,
  close,
  save,
}: {
  game: Game
  fresh: boolean
  close: () => void
  save: (settings: Settings, slots: (number | null)[]) => void
}) {
  const [players, setPlayers] = useState(
    game.names.map((name, index): { name: string; slot: number | null } => ({ name, slot: index })),
  )
  const [start, setStart] = useState(game.start)
  const [blank, setBlank] = useState(fresh ? defaults.blank : game.blank)
  const underway = !fresh && hasScores(game)
  const rosterLocked = !fresh && (game.round > 0 || game.finished)
  const names = players.map(({ name }, i) => name.trim() || 'Player ' + (i + 1))
  const duplicate = new Set(names.map((n) => n.toLowerCase())).size !== names.length
  const [attempted, setAttempted] = useState(false)
  return (
    <Modal title={fresh ? 'New game' : 'Game settings'} close={close}>
      <form
        className="game-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (duplicate) {
            setAttempted(true)
            return
          }
          save(
            { names, start, blank },
            players.map((p) => p.slot),
          )
        }}
      >
        {fresh && hasScores(game) && <p>This game will stay in your game history.</p>}
        <div className="form-label">
          <span>Players</span>
          <small>{players.length} of 8</small>
        </div>
        <div className="names">
          {players.map(({ name, slot }, i) => (
            <div key={i}>
              <Seat i={i} />
              <input
                aria-label={'Player ' + (i + 1) + ' name'}
                value={name}
                placeholder={'Player ' + (i + 1)}
                autoComplete="off"
                maxLength={24}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) =>
                  setPlayers(players.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)))
                }
              />
              {!rosterLocked && (
                <button
                  type="button"
                  className="icon"
                  disabled={players.length <= 2 || (underway && slot !== null && game.rows[0][slot] !== null)}
                  aria-label={'Remove player ' + (i + 1)}
                  onClick={() => setPlayers(players.filter((_, j) => i !== j))}
                >
                  <Minus />
                </button>
              )}
            </div>
          ))}
        </div>
        {!rosterLocked && players.length < 8 && (
          <button
            type="button"
            className="plain link"
            onClick={() => setPlayers([...players, { slot: null, name: '' }])}
          >
            <Plus />
            Add player
          </button>
        )}
        {attempted && duplicate && (
          <p className="form-error" role="alert">
            Give each player a different name.
          </p>
        )}
        {!underway && (
          <fieldset>
            <legend>Starting double</legend>
            <div className="options">
              {sets.map((n) => (
                <button type="button" key={n} aria-pressed={start === n} onClick={() => setStart(n)}>
                  Double {n}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset>
          <legend>Double-blank score</legend>
          <div className="options">
            {blanks.map((n) => (
              <button type="button" key={n} aria-pressed={blank === n} onClick={() => setBlank(n)}>
                {n} pts
              </button>
            ))}
          </div>
        </fieldset>
        <p className="helper">
          {underway
            ? 'Applies to all scanned hands in this game. Manual scores stay as entered.'
            : 'Play up to ' + (start + 1) + ' rounds. You can skip unavailable doubles.'}
        </p>
        <button className="primary">
          {fresh ? (
            <>
              <ArrowRight />
              Start game
            </>
          ) : (
            <>
              <Check />
              Save changes
            </>
          )}
        </button>
      </form>
    </Modal>
  )
}

export function ScoreEditor({
  game,
  cell,
  close,
  save,
  scan,
}: {
  game: Game
  cell: Cell
  close: () => void
  save: (v: Entry) => void
  scan: () => void
}) {
  const entry = game.rows[cell.round][cell.player]
  const [tiles, setTiles] = useState(Array.isArray(entry) ? entry : [])
  const [input, setInput] = useState(entry === null ? '' : String(points(entry, game.blank)))
  const [manual, setManual] = useState(!Array.isArray(entry))
  const [edit, setEdit] = useState<number | null>(null)
  const canClear = entry !== null && !game.finished && cell.round === game.round
  function change(next: typeof tiles) {
    setTiles(next)
    setInput(next.length ? String(points(next, game.blank)) : '')
    setManual(!next.length)
    setEdit(null)
  }
  if (edit !== null)
    return (
      <Editor
        reading={tiles[edit] ? { values: tiles[edit] } : undefined}
        close={() => setEdit(null)}
        commit={(r) =>
          change(
            edit === tiles.length ? [...tiles, r.values] : tiles.map((t, i) => (i === edit ? r.values : t)),
          )
        }
        remove={() => change(tiles.filter((_, i) => i !== edit))}
      />
    )
  return (
    <Modal title={game.names[cell.player]} close={close}>
      <form
        className="game-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (/^\d{1,4}$/.test(input)) save(manual ? Number(input) : tiles)
        }}
      >
        <label className="score-field">
          Round {cell.round + 1} · Double {doubles(game)[cell.round]}
          <input
            type="text"
            autoFocus={entry === null}
            inputMode="numeric"
            maxLength={4}
            aria-label="Round score"
            placeholder="0"
            onFocus={(e) => e.currentTarget.select()}
            value={input}
            onChange={(e) => {
              if (/^\d{0,4}$/.test(e.target.value)) {
                setManual(true)
                setInput(e.target.value)
              }
            }}
          />
        </label>
        {tiles.length > 0 && (
          <div className="hand">
            <div className="form-label">
              <span>
                {tiles.length} {tiles.length === 1 ? 'tile' : 'tiles'}
              </span>
              <button className="plain link" type="button" onClick={() => setEdit(tiles.length)}>
                <Plus />
                Add tile
              </button>
            </div>
            <div className="hand-grid">
              {tiles.map((pair, i) => (
                <button key={i} aria-label={'Edit tile ' + (i + 1)} type="button" onClick={() => setEdit(i)}>
                  <Domino reading={{ values: pair }} />
                  {tilePoints(pair, game.blank)}
                </button>
              ))}
            </div>
            {manual && <p className="helper">Saving a manual score replaces the tile list.</p>}
          </div>
        )}
        <div className="actions">
          <button className="secondary" type="button" onClick={scan}>
            <Camera />
            {entry !== null ? 'Rescan' : 'Scan tiles'}
          </button>
          <button className="primary" disabled={!input}>
            <Check />
            Save score
          </button>
        </div>
        {canClear && (
          <button className="plain danger clear-score" type="button" onClick={() => save(null)}>
            <RotateCcw />
            Clear score
          </button>
        )}
      </form>
    </Modal>
  )
}

export function GameHistory({
  games,
  close,
  choose,
  remove,
}: {
  games: Game[]
  close: () => void
  choose: (g: Game) => void
  remove: (id: number) => void
}) {
  const [confirm, setConfirm] = useState<number | null>(null)
  return (
    <Modal title="Game history" close={close}>
      <p>Games are saved automatically in this browser.</p>
      {games.map((g, i) => (
        <div className="history-item" key={g.id}>
          {confirm === g.id ? (
            <>
              <strong>Delete this game and its scores?</strong>
              <button className="plain" onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button
                className="plain danger"
                onClick={() => {
                  remove(g.id)
                  setConfirm(null)
                }}
              >
                Delete
              </button>
            </>
          ) : (
            <>
              <button className="choose" onClick={() => choose(g)}>
                {g.finished ? <Trophy /> : <History />}
                <span>
                  <b>{g.names.join(', ')}</b>
                  <small>
                    {i === 0 ? 'Current · ' : ''}
                    {g.finished
                      ? 'Won by ' +
                        leading(g)
                          .map((j) => g.names[j])
                          .join(' & ')
                      : 'Round ' +
                        (g.round + 1) +
                        ' of ' +
                        g.rows.length +
                        ' · Double ' +
                        doubles(g)[g.round]}
                  </small>
                  <time>
                    {new Date(g.updated).toLocaleString(undefined, {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </time>
                </span>
                <ChevronRight />
              </button>
              <button
                className="icon danger"
                aria-label={'Delete game ' + (i + 1)}
                onClick={() => setConfirm(g.id)}
              >
                <Trash2 />
              </button>
            </>
          )}
        </div>
      ))}
    </Modal>
  )
}

import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  CloudOff,
  History,
  LockKeyhole,
  Pencil,
  Plus,
  ScanLine,
  Settings2,
  SkipForward,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import logo from '../assets/icon.svg?inline'
import train from '../assets/train.svg?inline'
import { Domino, Modal } from './Review'
import { Scanner } from './ScannerView'
import { Seat, Setup, GameHistory, ScoreEditor, palette } from './GameDialogs'
import {
  bookKey,
  allDoubles,
  doubles,
  chooseDouble,
  skipRound,
  createGame,
  record,
  hasScores,
  leading,
  advance,
  configure,
  points,
  totals,
  validGame,
  type Cell,
  type Game,
  type Entry,
} from './game'

function readGames() {
  try {
    const data = JSON.parse(localStorage.getItem(bookKey) || '[]')
    if (!Array.isArray(data) || !data.every(validGame)) throw Error()
    return { games: data.length ? (data as Game[]) : [createGame()], error: false }
  } catch {
    return { games: [createGame()], error: true }
  }
}
function RoundTile({ n }: { n: number }) {
  const color = [
    '#375149',
    '#4756ac',
    '#16774d',
    '#8f3359',
    '#0478a1',
    '#cb6218',
    '#de9410',
    '#353a56',
    '#b5374b',
    '#663997',
    '#088280',
    '#3865b6',
    '#55359e',
  ][n]
  return <Domino reading={{ values: [n, n], colors: [color, color] }} />
}
function RoundPicker({
  game,
  close,
  choose,
}: {
  game: Game
  close: () => void
  choose: (value: number) => void
}) {
  const [moveTo, setMoveTo] = useState<number | null>(null)
  const order = doubles(game)
  const active = order[game.round]
  const row = game.rows[game.round]
  const complete = !row.includes(null)
  const partial = !complete && row.some((v) => v !== null)
  if (moveTo !== null) {
    return (
      <Modal title="Move scores?" close={close}>
        <p>
          Move the scores already entered for double {active} to double {moveTo}? Earlier rounds will stay as
          they are.
        </p>
        <div className="actions">
          <button className="secondary" onClick={() => setMoveTo(null)}>
            Go back
          </button>
          <button className="primary" onClick={() => choose(moveTo)}>
            Move scores
          </button>
        </div>
      </Modal>
    )
  }
  return (
    <Modal title={complete ? 'Choose next round' : 'Choose round'} close={close}>
      <p>Pick the double on the table. You can come back to skipped doubles later.</p>
      <div className="double-grid">
        {allDoubles(game.start).map((n) => {
          const index = order.indexOf(n)
          const current = n === active
          const played = index >= 0 && index < game.round
          const status = current
            ? 'Current'
            : played
              ? 'Played'
              : index < 0
                ? 'Skipped'
                : index === game.round + 1
                  ? 'Next'
                  : ''
          return (
            <button
              key={n}
              disabled={played || current}
              aria-current={current ? 'step' : undefined}
              aria-label={'Double ' + n + (status ? ', ' + status.toLowerCase() : '')}
              onClick={() => (partial ? setMoveTo(n) : choose(n))}
            >
              <RoundTile n={n} />
              <b>{n === 0 ? 'Double blank' : n}</b>
              <small>{status}</small>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function ScoreTable({ game, edit }: { game: Game; edit: (c: Cell) => void }) {
  const values = totals(game)
  const order = doubles(game)
  return (
    <section className="panel sheet">
      <div className="panel-heading">
        <h2>Scorecard</h2>
        <span className="rule">
          <Trophy />
          Lowest total wins
        </span>
      </div>
      <div className="table-wrap">
        <table
          aria-label="Scores by round"
          style={{ minWidth: game.names.length <= 4 ? '100%' : 86 + game.names.length * 78 }}
        >
          <thead>
            <tr>
              <th scope="col">Double</th>
              {game.names.map((name, i) => (
                <th scope="col" key={i} title={name}>
                  <span className="player-column">
                    <i style={{ background: palette[i] }} />
                    <span>{name}</span>
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="total-row">
              <th scope="row">Total</th>
              {values.map((v, i) => (
                <td key={i} data-testid={'total-' + i}>
                  {v}
                </td>
              ))}
            </tr>
            {allDoubles(game.start).map((n) => {
              const r = order.indexOf(n)
              const active = r === game.round && !game.finished
              return (
                <tr key={n} className={active ? 'current-round' : r < 0 ? 'skipped-round' : ''}>
                  <th scope="row" aria-label={'Double ' + n}>
                    <span className="engine">
                      <RoundTile n={n} />
                      {n}
                    </span>
                  </th>
                  {r < 0 ? (
                    <td colSpan={game.names.length}>
                      <span>
                        <SkipForward />
                        Skipped
                      </span>
                    </td>
                  ) : (
                    game.rows[r].map((v, i) => (
                      <td key={i}>
                        {r > game.round ? (
                          <span className="future">–</span>
                        ) : (
                          <button
                            className={v === null ? 'vacant' : ''}
                            aria-label={
                              game.names[i] +
                              ', double ' +
                              n +
                              ', ' +
                              (v === null ? 'enter score' : points(v, game.blank) + ' points')
                            }
                            onClick={() => edit({ round: r, player: i })}
                          >
                            {v === null ? <Plus /> : points(v, game.blank)}
                          </button>
                        )}
                      </td>
                    ))
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

type Message = { text: string; undo?: Game }
export function Scorecard() {
  const [initial] = useState(readGames)
  const [games, setGames] = useState(initial.games)
  const [storageError, setStorageError] = useState(initial.error)
  const [dialog, setDialog] = useState<'setup' | 'new' | 'games' | 'help' | 'round' | null>(null)
  const [editing, setEditing] = useState<Cell | null>(null)
  const [scanning, setScanning] = useState<Cell | null>(null)
  const [solo, setSolo] = useState(location.hash === '#scanner')
  const [message, setMessage] = useState<Message | null>(null)
  const [game, ...previous] = games
  const { round, names, rows, finished, start, blank } = game
  const values = totals(game)
  const leaders = leading(game)
  const count = rows[round].filter((v) => v !== null).length
  const complete = count === names.length
  const order = doubles(game)
  const engine = order[round]
  const final = round === order.length - 1
  const canPick = !finished && round < start
  const canSkip = count === 0 && (!final || round > 0)
  function close() {
    setDialog(null)
    setEditing(null)
  }
  function notify(text: string, undo?: Game) {
    setMessage({ text, undo })
  }
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(null), 6500)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(() => {
    const route = () => {
      setSolo(location.hash === '#scanner')
      setScanning(null)
      close()
      setMessage(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', route)
    return () => window.removeEventListener('hashchange', route)
  }, [])
  function store(items: Game[]) {
    setGames(items)
    try {
      localStorage.setItem(bookKey, JSON.stringify(items))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }
  function update(next: Game) {
    store([next, ...previous])
    close()
  }
  function changeRound(next: Game) {
    update(next)
    notify(next.finished ? 'Game complete' : 'Starting double ' + doubles(next)[next.round], game)
    window.scrollTo(0, 0)
  }
  function save(cell: Cell, entry: Entry) {
    update(record(game, cell, entry))
    setScanning(null)
    notify(
      names[cell.player] + (entry === null ? ' · Score cleared' : ' · ' + points(entry, blank) + ' points'),
      game,
    )
  }
  function scan(cell: Cell) {
    close()
    setMessage(null)
    setScanning(cell)
    window.scrollTo(0, 0)
  }
  function edit(cell: Cell) {
    setMessage(null)
    setEditing(cell)
  }
  function open(which: NonNullable<typeof dialog>) {
    setMessage(null)
    setDialog(which)
  }
  if (solo)
    return (
      <Scanner
        back={() => {
          location.hash = 'scorecard'
        }}
        game={!complete && !finished ? game : undefined}
        assign={(player, tiles) => {
          history.replaceState(null, '', '#scorecard')
          setSolo(false)
          save({ round, player }, tiles)
          window.scrollTo(0, 0)
        }}
      />
    )
  if (scanning)
    return (
      <Scanner
        back={() => setScanning(null)}
        target={{
          player: names[scanning.player],
          engine: order[scanning.round],
          blank,
          replace: rows[scanning.round][scanning.player] !== null,
          apply: (tiles) => save(scanning, tiles),
          manual: () => {
            setScanning(null)
            edit(scanning)
          },
        }}
      />
    )
  return (
    <div className="score-app">
      <header>
        <nav className="container">
          <div className="brand">
            <img alt="" src={logo} />
            PipCount
          </div>
          <div className="board-nav">
            <button
              className="plain"
              aria-label="Pip scanner"
              title="Pip scanner"
              onClick={() => {
                location.hash = 'scanner'
              }}
            >
              <ScanLine />
              <span>Pip scanner</span>
            </button>
            <button
              className="plain"
              aria-label="Game history"
              title="Game history"
              onClick={() => open('games')}
            >
              <History />
              <span>History</span>
            </button>
            <button className="primary new-game" onClick={() => open('new')}>
              <Plus />
              New game
            </button>
          </div>
        </nav>
      </header>
      <main className="container board">
        <section className="journey">
          <img src={train} alt="" className="train" />
          <div className="journey-copy">
            <div className="round-label">
              {finished ? 'Game complete' : 'Round ' + (round + 1) + ' of ' + order.length}
            </div>
            <h1>Mexican Train</h1>
            <div className="round-info">
              {finished ? (
                <>
                  <Trophy />
                  Final standings
                </>
              ) : (
                <>
                  <button
                    className="choose-round"
                    aria-haspopup="dialog"
                    aria-label={'Choose round, double ' + engine}
                    disabled={!canPick}
                    onClick={() => open('round')}
                  >
                    <RoundTile n={engine} />
                    <b>Double {engine}</b>
                    {canPick && <ChevronDown />}
                  </button>
                  <i />
                  <span className="n-scored">
                    {count} of {names.length} scored
                  </span>
                </>
              )}
            </div>
          </div>
        </section>
        {storageError && (
          <div className="notice" role="alert">
            <CloudOff />
            Device storage is unavailable. Scores may be lost when you leave.
          </div>
        )}
        <div className="panels">
          <section className="panel current">
            <div className="panel-heading">
              <h2>{finished ? 'Final scores' : 'This round'}</h2>
              <button className="plain link" onClick={() => open('setup')}>
                <Users />
                Edit players
              </button>
            </div>
            {finished && (
              <div className="winner">
                <Trophy />
                <b>
                  {leaders.map((i) => names[i]).join(' & ')} {leaders.length > 1 ? 'tie' : 'wins'} with{' '}
                  {values[leaders[0]]}!
                </b>
              </div>
            )}
            <div className="player-list">
              {names.map((name, i) => {
                const cell = { round, player: i },
                  v = rows[round][i]
                return (
                  <div key={i} className="player-line">
                    <Seat i={i} />
                    <button
                      className="identity"
                      aria-label={'Edit player ' + name}
                      onClick={() => open('setup')}
                    >
                      <strong title={name}>{name}</strong>
                      <span>
                        {values[i]} total
                        {leaders.includes(i) && leaders.length < names.length && (
                          <Trophy aria-label={finished ? 'Winner' : 'Leading completed rounds'} />
                        )}
                      </span>
                    </button>
                    {finished ? (
                      <strong className="final-value">{values[i]}</strong>
                    ) : v !== null ? (
                      <button
                        className="scored"
                        aria-label={'Edit score for ' + name + ', ' + points(v, blank) + ' points'}
                        onClick={() => edit(cell)}
                      >
                        <CheckCircle2 />
                        <b>{points(v, blank)}</b> pts <Pencil />
                      </button>
                    ) : (
                      <div className="entry-tools">
                        <button
                          className="out"
                          aria-label={'Score zero for ' + name}
                          title="Went out · 0 points"
                          onClick={() => save(cell, 0)}
                        >
                          0
                        </button>
                        <button
                          className="pen"
                          aria-label={'Enter score for ' + name}
                          title="Enter score"
                          onClick={() => edit(cell)}
                        >
                          <Pencil />
                        </button>
                        <button
                          className="scan-btn"
                          aria-label={'Scan for ' + name}
                          onClick={() => scan(cell)}
                        >
                          <Camera />
                          Scan
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="round-footer">
              {finished ? (
                <button className="primary" onClick={() => open('new')}>
                  Play again
                  <ArrowRight />
                </button>
              ) : (
                <>
                  <div className="round-actions">
                    <button
                      className="primary advance"
                      disabled={!complete}
                      onClick={() => changeRound(advance(game))}
                    >
                      {final ? 'Finish game' : 'Next round'}
                      {final ? <Trophy /> : <ArrowRight />}
                    </button>
                    {canSkip && (
                      <button className="secondary" onClick={() => changeRound(skipRound(game))}>
                        <SkipForward />
                        Skip double {engine}
                      </button>
                    )}
                    {complete && canPick && (
                      <button className="secondary" onClick={() => open('round')}>
                        Choose round
                        <ChevronDown />
                      </button>
                    )}
                  </div>
                  <p>
                    {complete
                      ? final
                        ? 'All scores are in.'
                        : 'Up next · Double ' + order[round + 1]
                      : canSkip && final
                        ? 'Skipping this last double ends the game.'
                        : 'Tap 0 for a player who went out.'}
                  </p>
                </>
              )}
            </div>
            <button className="game-settings" onClick={() => open('setup')}>
              <Settings2 />
              <span>Game settings</span>
              <small>Double blank · {blank} pts</small>
              <ChevronRight />
            </button>
          </section>
          <ScoreTable game={game} edit={edit} />
        </div>
        <div className="board-foot">
          <span>
            <LockKeyhole />
            {storageError ? 'Playing in this tab' : 'Saved on this device'}
          </span>
          <button className="plain" onClick={() => open('help')}>
            <CircleHelp />
            How to score
          </button>
        </div>
      </main>
      {message && (
        <div className="snack" role="status">
          <Check />
          <span>{message.text}</span>
          {message.undo && (
            <button
              onClick={() => {
                update(message.undo!)
                setMessage(null)
              }}
            >
              Undo
            </button>
          )}
          <button aria-label="Dismiss" onClick={() => setMessage(null)}>
            <X />
          </button>
        </div>
      )}
      {dialog === 'round' && (
        <RoundPicker game={game} close={close} choose={(value) => changeRound(chooseDouble(game, value))} />
      )}
      {(dialog === 'setup' || dialog === 'new') && (
        <Setup
          game={game}
          fresh={dialog === 'new'}
          close={close}
          save={(settings, slots) => {
            if (dialog === 'new') {
              const next = createGame(settings)
              store([next, ...(hasScores(game) ? games : previous)])
              close()
            } else update(configure(game, settings, slots))
          }}
        />
      )}
      {dialog === 'games' && (
        <GameHistory
          games={games}
          close={close}
          choose={(g) => {
            store([g, ...games.filter((item) => item.id !== g.id)])
            close()
          }}
          remove={(id) => {
            const next = games.filter((g) => g.id !== id)
            store(next.length ? next : [createGame()])
          }}
        />
      )}
      {editing && (
        <ScoreEditor
          cell={editing}
          game={game}
          close={close}
          save={(v) => save(editing, v)}
          scan={() => scan(editing)}
        />
      )}
      {dialog === 'help' && (
        <Modal title="How to score" close={close}>
          <div className="tips">
            <div>
              <Camera />
              <div>
                <strong>One hand at a time</strong>
                <p>
                  Tap Scan beside a player. Spread their leftover tiles face up, aim straight down and
                  capture. Clear readings go straight to the scorecard. Review uncertain counts before saving.
                </p>
              </div>
            </div>
            <div>
              <Pencil />
              <div>
                <strong>Check or change a score</strong>
                <p>
                  Tap 0 if a player went out. Use the pencil for manual entry. Tap any recorded score to
                  correct it, check its tiles or rescan.
                </p>
              </div>
            </div>
            <div>
              <Trophy />
              <div>
                <strong>Lowest total wins</strong>
                <p>
                  Tap the double at the top to pick a round, or use Skip before scoring if nobody has that
                  double. Skipped rounds add no points. Each pip counts once. A double blank scores {blank}{' '}
                  points in this game. The trophy tracks completed rounds.
                </p>
              </div>
            </div>
          </div>
          <button className="primary" onClick={close}>
            Got it
          </button>
        </Modal>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  CloudOff,
  History,
  LockKeyhole,
  Pencil,
  Plus,
  ScanLine,
  Settings2,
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
function ScoreTable({ game, edit }: { game: Game; edit: (c: Cell) => void }) {
  const values = totals(game)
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
            {game.rows.map((row, r) => {
              const n = game.start - r,
                active = r === game.round && !game.finished
              return (
                <tr key={r} className={active ? 'current-round' : ''}>
                  <th scope="row" aria-label={'Double ' + n}>
                    <span className="engine">
                      <RoundTile n={n} />
                      {n}
                    </span>
                  </th>
                  {row.map((v, i) => (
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
                  ))}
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
  const [dialog, setDialog] = useState<'setup' | 'new' | 'games' | 'help' | null>(null)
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
  const final = round === start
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
          engine: start - scanning.round,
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
              {finished ? 'Game complete' : 'Round ' + (round + 1) + ' of ' + (start + 1)}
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
                  <RoundTile n={start - round} />
                  <b>Double {start - round}</b>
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
                  <button
                    className="primary advance"
                    disabled={!complete}
                    onClick={() => {
                      update(advance(game))
                      notify(final ? 'Game complete' : 'Starting double ' + (start - round - 1), game)
                      window.scrollTo(0, 0)
                    }}
                  >
                    {final ? 'Finish game' : 'Next round'}
                    {final ? <Trophy /> : <ArrowRight />}
                  </button>
                  <p>
                    {complete
                      ? final
                        ? 'All scores are in.'
                        : 'Up next · Double ' + (start - round - 1)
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
                  Play from double {start} down to double blank. Each pip counts once. A double blank scores{' '}
                  {blank} points in this game. The trophy tracks completed rounds.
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

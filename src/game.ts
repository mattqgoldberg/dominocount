import type { Pair } from './scanner'

// An empty cell, a manual score (including zero), or the actual tiles in a hand.
export type Entry = number | Pair[] | null
export type Cell = { round: number; player: number }
export type Settings = { names: string[]; start: number; blank: number }
export type Game = Settings & {
  id: number
  updated: number
  round: number
  finished: boolean
  // Rows stay in playing order. Older saves always used the full descending set.
  doubles?: number[]
  rows: Entry[][]
}
export const bookKey = 'pipcount.games.v1'
export const sets = [12, 9, 6]
export const blanks = [0, 25, 50]
export const defaults: Settings = {
  names: ['Player 1', 'Player 2', 'Player 3', 'Player 4'],
  start: 12,
  blank: 50,
}

export function allDoubles(start: number) {
  return Array.from({ length: start + 1 }, (_, i) => start - i)
}
export function doubles(game: Game) {
  return game.doubles ?? allDoubles(game.start)
}
export function createGame(settings: Settings = defaults, id = Date.now()): Game {
  const { names, start, blank } = settings
  return {
    id,
    updated: id,
    names,
    start,
    blank,
    round: 0,
    finished: false,
    rows: allDoubles(start).map(() => names.map(() => null)),
  }
}
export function tilePoints([a, b]: Pair, blank: number) {
  return a === 0 && b === 0 ? blank : a + b
}
export function points(entry: Entry, blank: number) {
  return Array.isArray(entry) ? entry.reduce((n, p) => n + tilePoints(p, blank), 0) : (entry ?? 0)
}
export function totals(game: Game, through = game.round) {
  return game.names.map((_, i) =>
    game.rows.slice(0, through + 1).reduce((n, row) => n + points(row[i], game.blank), 0),
  )
}
export function leading(game: Game) {
  // Partial rounds would give unscored players an unfair lead.
  const through = game.round - Number(game.rows[game.round].includes(null))
  if (through < 0) return []
  const scores = totals(game, through)
  return scores.flatMap((v, i) => (v === Math.min(...scores) ? [i] : []))
}
export function record(game: Game, { player, round }: Cell, entry: Entry): Game {
  if (
    round < 0 ||
    round > game.round ||
    player < 0 ||
    player >= game.names.length ||
    (entry === null && (round !== game.round || game.finished))
  )
    return game
  const rows = game.rows.map((row, index) =>
    index !== round ? row : row.map((v, i) => (i === player ? entry : v)),
  )
  return { ...game, rows, updated: Date.now() }
}
export function advance(game: Game): Game {
  if (game.finished || game.rows[game.round].includes(null)) return game
  const finished = game.round === game.rows.length - 1
  return { ...game, round: finished ? game.round : game.round + 1, finished, updated: Date.now() }
}
// A completed hand stays on its double. An empty or partially entered hand
// can change its double without shifting any of the completed hands.
export function chooseDouble(game: Game, value: number): Game {
  if (game.finished || !Number.isInteger(value) || value < 0 || value > game.start) return game
  const order = doubles(game)
  const round = game.round + Number(!game.rows[game.round].includes(null))
  if (order[game.round] === value || order.slice(0, round).includes(value)) return game
  const remaining = order.slice(round).filter((n) => n < value)
  const next = [...order.slice(0, round), value, ...remaining]
  const rows = next.map((_, i) => game.rows[i] ?? game.names.map(() => null))
  return { ...game, doubles: next, rows, round, updated: Date.now() }
}
export function skipRound(game: Game): Game {
  if (game.finished || game.rows[game.round].some((v) => v !== null)) return game
  const order = doubles(game)
  const next = order[game.round + 1]
  if (next !== undefined) return chooseDouble(game, next)
  if (game.round === 0) return game
  return {
    ...game,
    doubles: order.slice(0, -1),
    rows: game.rows.slice(0, -1),
    round: game.round - 1,
    finished: true,
    updated: Date.now(),
  }
}
export function hasScores(game: Game) {
  return game.rows.some((row) => row.some((v) => v !== null))
}
export function configure(game: Game, settings: Settings, slots: (number | null)[]): Game {
  if (!hasScores(game) && settings.start !== game.start) return createGame(settings, game.id)
  // Player names can change. Their existing columns must follow them.
  const rows = game.rows.map((row) => slots.map((i) => (i === null ? null : row[i])))
  return { ...game, names: settings.names, blank: settings.blank, rows, updated: Date.now() }
}
function validEntry(e: Entry) {
  return (
    e === null ||
    (typeof e === 'number' && Number.isSafeInteger(e) && e >= 0) ||
    (Array.isArray(e) &&
      e.length > 0 &&
      e.every(
        (pair) =>
          Array.isArray(pair) &&
          pair.length === 2 &&
          pair.every((n) => Number.isInteger(n) && n >= 0 && n <= 15),
      ))
  )
}
export function validGame(g: Game) {
  return (
    g &&
    Number.isSafeInteger(g.id) &&
    Number.isSafeInteger(g.updated) &&
    Array.isArray(g.names) &&
    g.names.length >= 2 &&
    g.names.length <= 8 &&
    g.names.every((n) => typeof n === 'string' && n.trim()) &&
    sets.includes(g.start) &&
    blanks.includes(g.blank) &&
    Number.isInteger(g.round) &&
    g.round >= 0 &&
    Array.isArray(g.rows) &&
    g.round < g.rows.length &&
    typeof g.finished === 'boolean' &&
    (!g.finished || g.round === g.rows.length - 1) &&
    (g.doubles === undefined ||
      (Array.isArray(g.doubles) &&
        g.doubles.every((n) => Number.isInteger(n) && n >= 0 && n <= g.start) &&
        new Set(g.doubles).size === g.doubles.length)) &&
    g.rows.length === doubles(g).length &&
    g.rows.every(
      (row, r) =>
        Array.isArray(row) &&
        row.length === g.names.length &&
        row.every(
          (v) => validEntry(v) && (r > g.round ? v === null : r < g.round || g.finished ? v !== null : true),
        ),
    )
  )
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  chooseDouble,
  skipRound,
  doubles,
  advance,
  configure,
  createGame,
  record,
  leading,
  totals,
  validGame,
} from '../src/game'

const settings = { names: ['A', 'B'], start: 12, blank: 50 }
test('a double blank adds zero points by default and still counts as a scored hand', () => {
  let game = createGame()
  game = record(game, { round: 0, player: 0 }, [[0, 0]])
  game = record(game, { round: 0, player: 1 }, [
    [0, 0],
    [0, 7],
  ])
  assert.deepEqual(totals(game), [0, 7, 0, 0])
  assert.deepEqual(game.rows[0][0], [[0, 0]])
})
test('zero is a score, missing hands cannot advance the round', () => {
  let game = createGame(settings)
  assert.deepEqual(leading(game), [])
  game = record(game, { round: 0, player: 0 }, 0)
  assert.equal(advance(game), game)
  game = record(game, { round: 0, player: 1 }, [
    [12, 12],
    [0, 7],
    [0, 0],
  ])
  assert.deepEqual(totals(game), [0, 81])
  assert.deepEqual(leading(game), [0])
  const changed = configure(game, { ...settings, blank: 25 }, [0, 1])
  assert.deepEqual(totals(changed), [0, 56])
  assert.deepEqual(totals(game), [0, 81])
})
test('13 rounds, corrections, ties, and resuming from a persisted game', () => {
  let game = createGame(settings)
  for (let round = 0; round < 13; round++) {
    assert.equal(game.round, round)
    assert.equal(game.finished, false)
    game = record(game, { round, player: 0 }, 5)
    if (round > 0) assert.deepEqual(leading(game), [0, 1])
    game = record(game, { round, player: 1 }, [[0, 5]])
    game = advance(game)
    assert.ok(validGame(JSON.parse(JSON.stringify(game))))
  }
  assert.equal(game.finished, true)
  assert.equal(advance(game), game)
  assert.deepEqual(leading(game), [0, 1])
  assert.deepEqual(totals(game), [65, 65])
  const next = record(game, { round: 2, player: 0 }, 0)
  assert.deepEqual(leading(next), [0])
  assert.equal(record(next, { round: 2, player: 1 }, null), next)
  assert.deepEqual(totals(next), [60, 65])
})
test('roster changes preserve columns and scan data', () => {
  const game = record(createGame(), { round: 0, player: 2 }, [
    [2, 6],
    [3, 7],
  ])
  const next = configure(game, { ...settings, names: ['Eli', 'Lee', 'Pat'] }, [1, 2, null])
  assert.deepEqual(totals(next), [0, 18, 0])
  assert.ok(validGame(next))
  assert.ok(!validGame({ ...next, round: 1 }))
  assert.ok(!validGame({ ...next, rows: [] }))
})

test('choose a double in an old game and keep earlier scores, scan details and leaders', () => {
  const old = record(
    record(createGame(settings), { player: 0, round: 0 }, [[12, 5]]),
    { player: 1, round: 0 },
    0,
  )
  assert.equal(old.doubles, undefined)
  assert.ok(validGame(old))
  const game = chooseDouble(old, 9)
  assert.deepEqual(doubles(game), [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
  assert.equal(game.round, 1)
  assert.deepEqual(game.rows[0], [[[12, 5]], 0])
  assert.deepEqual(totals(game), [17, 0])
  assert.deepEqual(leading(game), [1])
  assert.ok(validGame(JSON.parse(JSON.stringify(game))))
  assert.equal(chooseDouble(game, 12), game)
  assert.equal(chooseDouble(game, 13), game)
  assert.equal(chooseDouble(game, -1), game)
  const rejoin = chooseDouble(game, 11)
  assert.deepEqual(doubles(rejoin), [12, 11, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0])
  assert.equal(rejoin.round, 1)
  assert.deepEqual(totals(rejoin), [17, 0])
  assert.ok(validGame(rejoin))
  assert.ok(!validGame({ ...game, doubles: [12, 12, ...doubles(game).slice(2)] }))
  assert.ok(!validGame({ ...game, doubles: [12, 9] }))
})

test('skipping never records zero, removes a score or resets the selected double on rename', () => {
  const game = skipRound(createGame(settings))
  assert.equal(doubles(game)[0], 11)
  assert.deepEqual(game.rows[0], [null, null])
  assert.equal(game.round, 0)
  assert.deepEqual(leading(game), [])
  const renamed = configure(game, { ...settings, names: ['Jo', 'Pat'] }, [0, 1])
  assert.equal(doubles(renamed)[0], 11)
  const partial = record(renamed, { round: 0, player: 1 }, 0)
  assert.equal(skipRound(partial), partial)
  const moved = chooseDouble(partial, 6)
  assert.deepEqual(moved.rows[0], [null, 0])
  assert.deepEqual(doubles(moved), [6, 5, 4, 3, 2, 1, 0])
  const scored = record(moved, { round: 0, player: 0 }, [[9, 8]])
  assert.equal(skipRound(scored), scored)
  assert.equal(doubles(advance(scored))[1], 5)
})

test('finish after skipped doubles, including skipping the final empty double', () => {
  const last = chooseDouble(createGame(settings), 0)
  assert.equal(skipRound(last), last)
  const complete = record(record(last, { round: 0, player: 0 }, 3), { round: 0, player: 1 }, 5)
  const finished = advance(complete)
  assert.ok(finished.finished && validGame(finished))
  assert.equal(chooseDouble(finished, 8), finished)
  assert.deepEqual(leading(finished), [0])
  const extra = chooseDouble(complete, 7)
  assert.deepEqual(doubles(extra), [0, 7])
  assert.ok(validGame(extra))
  const end = skipRound(extra)
  assert.ok(end.finished && validGame(end))
  assert.deepEqual(totals(end), [3, 5])
  assert.deepEqual(doubles(end), [0])
})

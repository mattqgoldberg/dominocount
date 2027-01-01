import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance, configure, createGame, record, leading, totals, validGame } from '../src/game'

const settings = { names: ['A', 'B'], start: 12, blank: 50 }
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

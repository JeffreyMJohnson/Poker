import assert from "node:assert/strict"
import test from "node:test"
import { create, join, deal, act, view, faces, suits } from "../lib/poker.ts"
import { decide, regulars, drawPlan } from "../lib/practice.ts"

const cards = (s) => s.split(" ").map(([f, u]) => faces.indexOf(f) + 13 * suits.indexOf(u))
const seeded = (s) => () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
function start(game, seats) {
  const r = create(game, "Human", "H")
  for (let i = 1; i < seats; i++) join(r, "Guest " + i, "token-" + i)
  r.dealer = seats - 1 // Start every position-sensitive comparison with the human on the button.
  deal(r)
  return r
}

test("each regular has a distinct range over all 1,326 opening hands in the same seat", () => {
  const r = start("holdem", 4)
  const state = view(r, r.turn)
  const frequencies = regulars.map((_, id) => {
    let played = 0,
      raised = 0
    const sizes = new Set()
    const random = seeded(42)
    for (let a = 0; a < 52; a++) {
      for (let b = a + 1; b < 52; b++) {
        state.players[state.me].hand = [a, b]
        const { move } = decide(state, id, random)
        if (move.kind !== "fold") played++
        if (move.kind === "raise") {
          raised++
          sizes.add(move.total)
          assert.ok(move.total >= 40 && move.total <= 1000)
        }
      }
    }
    assert.ok(sizes.size >= 2)
    return { played, raised }
  })
  const [juno, milo, pip] = frequencies
  assert.ok(juno.played + 100 < milo.played && milo.played + 100 < pip.played)
  assert.ok(milo.raised > juno.raised && milo.raised > pip.raised)
})

test("pocket aces and seven-deuce get different responses to an all-in", () => {
  const r = start("holdem", 2)
  act(r, r.turn, { kind: "raise", total: 1000 })
  const state = view(r, r.turn)
  for (let style = 0; style < 3; style++) {
    for (const [hand, expected] of [
      ["A♠ A♣", "call"],
      ["7♦ 2♣", "fold"],
    ]) {
      state.players[state.me].hand = cards(hand)
      assert.equal(decide(state, style, seeded(19)).move.kind, expected)
    }
  }
  state.players[state.me].hand = cards("K♣ Q♣")
  assert.equal(decide(state, 0, seeded(42)).move.kind, "fold")
})

test("Omaha favors a connected double-suited hand over a blocked low hand", () => {
  const r = start("omaha", 4)
  const state = view(r, r.turn)
  for (let style = 0; style < 3; style++) {
    state.players[state.me].hand = cards("J♠ T♠ 9♦ 8♦")
    assert.notEqual(decide(state, style, seeded(7)).move.kind, "fold")
    state.players[state.me].hand = cards("2♠ 2♦ 2♥ 7♣")
    assert.equal(decide(state, style, seeded(7)).move.kind, "fold")
  }
})

test("draws protect made hands and select strong draws regardless of order", () => {
  for (const [s, expected] of [
    ["2♠ 2♣ 5♥ 9♣ A♣", [2, 3, 4]],
    ["7♠ 7♦ Q♦ Q♣ 2♥", [4]],
    ["9♠ 9♥ 9♦ 4♣ 3♣", [3, 4]],
    ["K♣ K♥ 9♦ 9♣ K♠", []],
    ["2♣ 3♦ 4♣ 5♥ 6♣", []],
    ["2♣ 3♦ 4♣ 5♥ 9♣", [4]],
    ["9♦ 4♠ 5♦ 6♦ 7♦", [1]],
    ["4♠ 5♦ 6♦ 7♦ 9♦", [0]],
    ["9♠ T♠ J♠ Q♠ Q♣", [4]],
  ])
    assert.deepEqual(drawPlan(cards(s)).discard.sort(), expected)
})

test("a royal flush on the Hold’em board is never folded to a shove", () => {
  const r = start("holdem", 2)
  while (r.phase !== "River") act(r, r.turn, { kind: "call" })
  r.board = cards("T♠ J♠ Q♠ K♠ A♠")
  act(r, r.turn, { kind: "raise", total: 980 })
  r.players[r.turn].hand = cards("2♦ 3♣")
  for (let i = 0; i < 3; i++) assert.equal(decide(view(r, r.turn), i, seeded(86)).move.kind, "call")
})

test("Milo bluffs more often when the human tends to fold, without seeing their cards", () => {
  const r = start("holdem", 2)
  while (r.phase !== "River") act(r, r.turn, { kind: "call" })
  assert.equal(r.turn, 1)
  r.board = cards("K♠ Q♥ 9♦ 6♣ 4♠")
  r.players[1].hand = cards("2♣ 3♦")
  const state = view(r, 1)
  const bluffs = (folded) => {
    let count = 0
    for (let seed = 1; seed <= 60; seed++) {
      const { move } = decide(state, 1, seeded(seed), { faced: 8, folded })
      if (move.kind === "raise") count++
    }
    return count
  }
  assert.ok(bluffs(8) > bluffs(0))
})

test("two modest pairs don't start a pre-draw re-raise loop", () => {
  const r = start("draw", 2)
  r.players[0].hand = cards("8♥ 8♠ 3♦ 3♠ 6♦")
  r.players[1].hand = cards("9♥ 9♠ 2♦ 2♠ 5♦")
  for (let step = 0; r.phase === "First bet"; step++) {
    assert.ok(step < 4)
    const { move } = decide(view(r, r.turn), 1, () => 0.5)
    act(r, r.turn, move)
  }
  assert.equal(r.phase, "Draw")
  assert.ok(r.players.every((p) => p.stack > 0))
})

test("the same visible cards yield the same decisions when private cards and deck change", () => {
  const r = start("omaha", 4)
  while (r.phase !== "Flop") act(r, r.turn, { kind: "call" })
  const a = view(r, r.turn)
  r.deck.reverse()
  r.players[0].hand = r.deck.slice(0, 4)
  const b = view(r, r.turn)
  assert.equal("deck" in b, false)
  assert.deepEqual(b.players[0].hand, [-1, -1, -1, -1])
  assert.deepEqual(decide(a, 1, seeded(17)), decide(b, 1, seeded(17)))
  assert.throws(() => decide(view(r, -1), 0), /acting player/)
})

test("all variants finish heads-up and four-handed using legal bot decisions", () => {
  for (const game of ["holdem", "omaha", "draw"]) {
    for (const n of [2, 4]) {
      const r = start(game, n)
      const rng = seeded(100)
      for (let i = 0; r.turn >= 0; i++) {
        assert.ok(i < 80)
        const { move } = decide(view(r, r.turn), r.turn % 3, rng)
        act(r, r.turn, move)
      }
      assert.equal(
        r.players.reduce((sum, p) => sum + p.stack, 0),
        n * 1000,
      )
    }
  }
})

import test from "node:test"
import assert from "node:assert/strict"
import {
  games,
  faces,
  suits,
  score,
  ranking,
  best,
  create,
  join,
  leave,
  deal,
  view,
  act,
  options,
  timeout,
  settle,
} from "../lib/poker.ts"
const cards = (s) => s.split(" ").map(([f, u]) => faces.indexOf(f) + 13 * suits.indexOf(u))
function setup(game, count) {
  const r = create(game, "host", "secret-host")
  for (let i = 1; i < count; i++) join(r, "Guest " + i, "secret-" + i)
  deal(r)
  return r
}

test("categories, low ace and kickers", () => {
  const ordered = [
    "A♣ 2♦ 4♠ 5♠ 6♥",
    "A♣ A♦ 4♠ 5♠ 6♥",
    "A♣ A♦ 4♠ 4♥ 6♥",
    "A♣ A♦ A♠ 4♠ 6♥",
    "A♣ 2♦ 3♠ 4♠ 5♥",
    "2♣ 3♦ 4♠ 5♠ 6♥",
    "A♣ 2♣ 4♣ 5♣ 6♣",
    "5♣ 5♦ 5♠ 2♠ 2♥",
    "A♣ A♦ A♠ A♥ 6♥",
    "2♣ 3♣ 4♣ 5♣ 6♣",
    "A♣ K♣ Q♣ J♣ T♣",
  ].map((s) => score(cards(s)))
  assert.deepEqual(
    ordered,
    [...new Set(ordered)].sort((a, b) => a - b),
  )
  assert.equal(ranking(ordered.at(-1)), "Royal flush")
  assert.ok(score(cards("A♣ A♦ Q♠ J♠ T♥")) > score(cards("A♣ A♦ Q♠ J♠ 9♥")))
})
test("Omaha must use exactly two cards", () => {
  const board = cards("A♣ K♣ Q♣ J♣ T♣")
  assert.equal(ranking(best(cards("2♦ 3♦"), board)), "Royal flush")
  assert.equal(ranking(best(cards("2♦ 3♦ 2♠ 3♥"), board)), "One pair")
  assert.equal(ranking(best(cards("9♣ 8♣ 2♠ 3♥"), board)), "Straight flush")
})
test("heads up action and redaction", () => {
  const r = setup("holdem", 2)
  assert.equal(r.turn, 0)
  assert.throws(() => act(r, 1, { kind: "call" }))
  assert.throws(() => act(r, 0, { kind: "raise", total: 25 }))
  act(r, 0, { kind: "call" })
  act(r, 1, { kind: "call" })
  assert.equal(r.turn, 1)
  const v = view(r, 0)
  assert.deepEqual(v.players[1].hand, [-1, -1])
  assert.ok(!JSON.stringify(v).includes("secret") && !("deck" in v))
  act(r, 1, { kind: "fold" })
  assert.ok(!r.reveal)
  assert.equal(r.players[0].stack, 1020)
})
test("split main pot, side pot and uncalled excess", () => {
  const r = setup("holdem", 4)
  r.board = cards("2♠ 3♠ 7♣ K♥ Q♦")
  ;["A♣ A♦", "A♥ A♠", "J♣ J♥", "T♣ T♦"].forEach((hand, i) => {
    Object.assign(r.players[i], { stack: 0, hand: cards(hand), paid: [101, 101, 200, 300][i] })
  })
  settle(r)
  assert.deepEqual(
    r.players.map((p) => p.stack),
    [202, 202, 198, 100],
  )
})
test("host leaves and late arrivals wait for the next hand", () => {
  const r = setup("draw", 2)
  join(r, "late", "new")
  leave(r, 0)
  assert.equal(r.turn, -1)
  assert.equal(r.players[r.host].name, "Guest 1")
  deal(r)
  assert.equal(r.players[1].hand.length, 5)
})
test("draw remains available to all-in players", () => {
  const r = setup("draw", 2)
  act(r, 0, { kind: "raise", total: 1000 })
  act(r, 1, { kind: "call" })
  assert.equal(r.phase, "Draw")
  assert.throws(() => act(r, 1, { kind: "draw", discard: [0, 0] }))
  act(r, 1, { kind: "draw", discard: [0, 1, 2] })
  timeout(r)
  assert.equal(r.phase, "Showdown")
})
for (const game in games)
  test(game + " simulated play conserves chips, terminates and never duplicates a card", () => {
    let seed = 41
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let n = 2; n <= games[game].seats; n++) {
      const r = setup(game, n)
      for (let k = 0; k < 40; k++) {
        if (k) deal(r)
        const total = r.players.reduce((s, p) => s + p.stack + p.paid, 0)
        let turns = 0
        while (r.turn >= 0) {
          assert.ok(++turns < 250)
          const { min, max, canRaise, cost } = options(r)
          const move =
            r.phase === "Draw"
              ? { kind: "draw", discard: [0, 1, 2] }
              : canRaise && random() < 0.18
                ? { kind: "raise", total: random() < 0.35 ? max : min }
                : { kind: cost && random() < 0.25 ? "fold" : "call" }
          act(r, r.turn, move)
        }
        const all = [...r.deck, ...r.board, ...r.players.flatMap((p) => p.hand)]
        assert.equal(new Set(all).size, all.length)
        assert.equal(
          r.players.reduce((s, p) => s + p.stack, 0),
          total,
        )
        assert.ok(r.players.every((p) => p.stack >= 0))
      }
    }
  })
for (const [game,limit] of [["holdem",10],["omaha",9],["draw",6]]) {
  test(game+" seats a full table and rejects an extra player",()=>{
    const r=setup(game,limit)
    assert.throws(()=>join(r,"Extra","overflow"),/full/)
    while(r.turn>=0) act(r,r.turn,r.phase==="Draw"?{kind:"draw",discard:[0,1,2]}:{kind:"call"})
    assert.equal(r.players.length,limit)
    assert.equal(r.players.reduce((n,p)=>n+p.stack,0),limit*1000)
    assert.ok(r.reveal)
  })
}

import test from "node:test"
import assert from "node:assert/strict"
import {
  games,
  faces,
  suits,
  score,
  ranking,
  best,
  bestFive,
  create,
  join,
  leave,
  refreshSeats,
  deal,
  dealSequence,
  isDealing,
  view,
  act,
  options,
  timeout,
  settle,
} from "../lib/poker.ts"
const cards = (s) => s.split(" ").map(([f, u]) => faces.indexOf(f) + 13 * suits.indexOf(u))
function table(game, count) {
  const r = create(game, "host", "secret-host")
  for (let i = 1; i < count; i++) join(r, "Guest " + i, "secret-" + i)
  r.dealer = count - 1 // Rotate to seat zero for position-sensitive fixtures.
  return r
}
function setup(game, count) {
  const r = table(game, count)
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
test("the opening button samples every seat without modulo bias, then rotates", (t) => {
  const samples = []
  t.mock.method(crypto, "getRandomValues", (out) => {
    out[0] = samples.shift() ?? 0
    return out
  })
  for (let button = 0; button < 3; button++) {
    const r = create("holdem", "Host", "h")
    join(r, "East", "e")
    join(r, "West", "w")
    // The maximum 32-bit value would bias a three-way draw toward seat 0.
    samples.push(0xffffffff, button + 3)
    deal(r)
    assert.equal(r.dealer, button)
    assert.equal(r.turn, button)
    while (r.turn >= 0) act(r, r.turn, { kind: "fold" })
    deal(r)
    assert.equal(r.dealer, (button + 1) % 3)
  }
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
test("the surviving big blind gets the heads-up button even when seats shift", () => {
  for (const duringHand of [true, false]) {
    for (const departing of [0, 1]) {
      const r = setup("holdem", 3)
      const big = r.players[2]
      assert.equal(big.bet, 20)
      if (duringHand) leave(r, departing)
      while (r.turn >= 0) act(r, r.turn, { kind: "fold" })
      if (!duringHand) leave(r, departing)
      deal(r)
      assert.equal(r.players[r.dealer], big)
      assert.equal(r.turn, r.dealer)
      assert.equal(big.bet, 10)
      act(r, r.turn, { kind: "fold" })
      deal(r)
      assert.notEqual(r.players[r.dealer], big)
      assert.equal(big.bet, 20)
    }
  }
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
  const { dealtAt, dealSerial, deadline } = r
  join(r, "late", "new")
  assert.equal(r.dealtSeats, 2)
  assert.equal(r.dealtAt, dealtAt)
  assert.equal(r.dealSerial, dealSerial)
  assert.equal(r.deadline, deadline)
  assert.deepEqual(r.players[2].hand, [])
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
test("a disconnected host passes control between hands and keeps their stack on return", () => {
  const r = setup("holdem", 3)
  const now = Date.now()
  r.players[0].seen = now - 36000
  r.players[1].seen = now - 41000
  assert.equal(refreshSeats(r, now), false)
  assert.equal(r.host, 0)
  while (r.turn >= 0) act(r, r.turn, { kind: "call" })
  const balance = r.players[0].stack
  assert.equal(refreshSeats(r, now), true)
  assert.equal(r.host, 2)
  const shared = view(r, -1, now)
  assert.deepEqual(shared.players.map((p) => p.away), [true, true, false])
  assert.equal(join(r, "host", "secret-host"), 0)
  r.players[0].seen = now
  assert.equal(refreshSeats(r, now), false)
  assert.equal(r.players[0].stack, balance)
  assert.equal(r.host, 2)
  r.players[1].seen = now - 91000
  assert.equal(refreshSeats(r, now), true)
  assert.equal(r.players[r.host].name, "Guest 2")
  assert.equal(r.players.length, 2)
})
test("an absent player is never removed before a showdown and a short outage keeps the host", () => {
  const r = setup("omaha", 3)
  const now = Date.now()
  r.players[0].seen = now - 34000
  r.players[1].seen = now - 120000
  assert.equal(refreshSeats(r, now), false)
  while (r.turn >= 0) timeout(r)
  refreshSeats(r, now)
  assert.equal(r.host, 0)
  assert.equal(r.players.length, 2)
  assert.equal(r.players[0].name, "host")
})
test("leaving out of turn cannot force a meaningless bet against an all-in", () => {
  const r = table("holdem", 3)
  r.players[0].stack = 20
  deal(r)
  act(r, 0, { kind: "call" })
  act(r, 1, { kind: "call" })
  assert.equal(r.turn, 2)
  leave(r, 1)
  assert.equal(r.turn, -1)
  assert.equal(r.board.length, 5)
  assert.equal(r.recap.rows.length, 2)
  assert.equal(r.players.reduce((sum, p) => sum + p.stack, 0), 1040)
})
test("a departing raiser leaves only the outstanding all-in to call, with the original clock", () => {
  const r = table("holdem", 3)
  r.players[0].stack = 100
  deal(r)
  act(r, 0, { kind: "raise", total: 100 })
  act(r, 1, { kind: "raise", total: 300 })
  const { deadline, serial } = r
  leave(r, 1)
  assert.equal(r.turn, 2)
  assert.equal(options(r).cost, 80)
  assert.equal(options(r).canRaise, false)
  assert.equal(r.deadline, deadline)
  assert.ok(r.serial > serial)
  assert.throws(() => join(r, "Stale", r.players[1].token), /previous seat/)
  act(r, 2, { kind: "call" })
  assert.equal(r.turn, -1)
})
for (const game in games)
  test(game + " simulated play conserves chips, terminates and never duplicates a card", () => {
    let seed = 41
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let n = 2; n <= games[game].seats; n++) {
      const r = setup(game, n)
      for (let k = 0; k < 40; k++) {
        // A forced all-in may settle inside deal(), before the first turn.
        const total = k ? r.players.reduce((s, p) => s + (p.stack || 1000), 0) : 1000 * n
        if (k) deal(r)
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
test("a blind can complete the hand without any player action", () => {
  const r = table("holdem", 2)
  r.players[1].stack = 10
  deal(r)
  assert.equal(r.turn, -1)
  assert.equal(r.players[0].stack + r.players[1].stack, 1010)
  assert.equal(
    r.recap.rows.reduce((sum, row) => sum + row.won, 0),
    20,
  )
})
test("a shared display receives neither private cards nor folded cards in recaps", () => {
  const r = setup("holdem", 3)
  const hidden = view(r, -1)
  assert.equal(hidden.me, -1)
  assert.ok(hidden.players.every((p) => p.hand.every((c) => c === -1)))
  assert.ok(!("deck" in hidden) && !JSON.stringify(hidden).includes("secret"))
  const folded = r.players[r.turn].name
  act(r, r.turn, { kind: "fold" })
  while (r.turn >= 0) act(r, r.turn, { kind: "call" })
  const shown = view(r, -1)
  assert.ok(shown.players.find((p) => p.name === folded).hand.every((c) => c === -1))
  assert.ok(shown.recap.rows.every((p) => p.name !== folded && p.cards.length === 5))
  const old = structuredClone(shown.recap)
  deal(r, "omaha")
  assert.deepEqual(view(r, -1).recap, old)
  assert.ok(view(r, -1).players.every((p) => p.hand.length === 4 && p.hand.every((c) => c === -1)))
})
test("uncontested pots never reveal a hand and empty stacks count as refills", () => {
  const r = setup("draw", 2)
  act(r, r.turn, { kind: "fold" })
  assert.deepEqual(view(r, -1).recap.rows[0].cards, [])
  assert.equal(r.players[1].wins, 1)
  r.players[0].stack = 0
  deal(r, "holdem")
  assert.equal(r.players[0].refills, 1)
  assert.equal(r.players[0].stack + r.players[0].paid, 1000)
  assert.throws(() => deal(r, "draw"), /already running/)
})
test("a switch to a smaller game cannot displace anyone", () => {
  const r = setup("holdem", 10)
  while (r.turn >= 0) act(r, r.turn, { kind: "call" })
  assert.throws(() => deal(r, "draw"), /too few seats/)
  assert.equal(r.game, "holdem")
  assert.equal(r.players.length, 10)
})
test("review picks the exact winning five for a wheel and Omaha", () => {
  const wheel = bestFive(cards("A♠ 2♠"), cards("3♦ 4♣ 5♥ 9♣ J♣"))
  assert.deepEqual(wheel.cards, cards("5♥ 4♣ 3♦ 2♠ A♠"))
  const hand = cards("K♣ K♥ 5♠ J♦")
  const result = bestFive(hand, cards("K♠ 9♦ 3♣ 9♠ 2♥"))
  assert.equal(result.cards.filter((c) => hand.includes(c)).length, 2)
  assert.equal(ranking(result.value), "Full house")
})
for (const [game, limit] of [
  ["holdem", 10],
  ["omaha", 9],
  ["draw", 6],
]) {
  test(game + " deals clockwise in sync with the animation and protects every seat", (t) => {
    // Reject the first out-of-range sample, then swap each card with itself
    // in Fisher–Yates. The resulting deck is exactly 0 through 51.
    let sample
    t.mock.method(crypto, "getRandomValues", (out) => {
      out[0] = sample === 52 ? 0xffffffff : sample
      sample--
      return out
    })
    for (let seats = 2; seats <= limit; seats++) {
      const r = table(game, seats)
      for (let dealer = 0; dealer < seats; dealer++) {
        sample = 52
        deal(r)
        assert.equal(sample, 0)
        assert.equal(r.dealer, dealer)
        assert.equal(r.dealtSeats, seats)
        assert.equal(r.dealSerial, r.serial)
        const { cards: sequence, duration } = dealSequence(seats, dealer, game)
        assert.equal(
          r.log[1],
          `Button · ${r.players[dealer].name} / First card · ${r.players[(dealer + 1) % seats].name}`,
        )
        assert.equal(r.deadline - r.dealtAt, duration + 45000)
        assert.ok(isDealing(r, r.dealtAt + duration - 1))
        assert.ok(!isDealing(view(r, dealer), r.dealtAt + duration))
        assert.equal(sequence.length, seats * games[game].cards)
        let lastStart = -1
        for (const [i, { seat, round, start }] of sequence.entries()) {
          assert.equal(seat, (dealer + 1 + i) % seats)
          assert.equal(round, Math.floor(i / seats))
          assert.equal(r.players[seat].hand[round], i)
          assert.ok(start > lastStart && start < duration)
          lastStart = start
        }
        for (let me = -1; me < seats; me++) {
          const v = view(r, me)
          assert.ok(!("deck" in v))
          for (const [i, p] of v.players.entries()) {
            assert.ok(!("token" in p || "seen" in p))
            assert.deepEqual(p.hand, i === me ? r.players[i].hand : Array(games[game].cards).fill(-1))
          }
        }
        let next = sequence.length
        while (r.turn >= 0) {
          if (r.phase === "Draw") {
            const player = r.players[r.turn]
            act(r, r.turn, { kind: "draw", discard: [0, 1, 2] })
            assert.deepEqual(player.hand.slice(0, 3), [next, next + 1, next + 2])
            next += 3
          } else act(r, r.turn, { kind: "call" })
        }
        if (game !== "draw") assert.deepEqual(r.board, Array.from({ length: 5 }, (_, i) => next + i))
        assert.equal(r.deck[0], next + r.board.length)
      }
    }
  })
  test(game + " seats a full table and rejects an extra player", () => {
    const r = setup(game, limit)
    assert.throws(() => join(r, "Extra", "overflow"), /full/)
    while (r.turn >= 0)
      act(r, r.turn, r.phase === "Draw" ? { kind: "draw", discard: [0, 1, 2] } : { kind: "call" })
    assert.equal(r.players.length, limit)
    assert.equal(
      r.players.reduce((n, p) => n + p.stack, 0),
      limit * 1000,
    )
    assert.ok(r.reveal)
  })
}

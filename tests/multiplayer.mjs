// Exercise the HTTP boundary with separate seat credentials and no cookies.
import assert from "node:assert/strict"
import { setTimeout as pause } from "node:timers/promises"
const origin = "https://jeffreymjohnson.github.io"
const url = new URL("/api/table", process.argv[2] || "http://127.0.0.1:8790")
const tokens = Array.from({ length: 4 }, () => crypto.randomUUID())
let code
async function request(i, op, extra = {}, expected = 200) {
  const response = await fetch(url, {
    method: "POST",
    headers: { Origin: origin },
    body: JSON.stringify({ op, token: tokens[i], code, ...extra }),
  })
  const text = await response.text()
  assert.equal(response.status, expected, op + " " + text.slice(0, 150))
  assert.ok(
    [origin, "*"].includes(response.headers.get("access-control-allow-origin")),
    "Pages origin must be allowed",
  )
  assert.ok(!tokens.some((t) => text.includes(t)))
  const data = JSON.parse(text)
  if (op === "deal" && response.ok) await pause(data.room.deadline - data.now - 45000 + 50)
  return data
}
for (const game of ["holdem", "omaha", "draw"]) {
  code = undefined
  code = (await request(0, "create", { name: "Host", game })).code
  try {
    await Promise.all([request(1, "join", { name: "East" }), request(2, "join", { name: "West" })])
    await request(3, "poll", {}, 403)
    await request(1, "deal", { serial: 0 }, 403)
    let { room } = await request(0, "deal", { serial: 0 })
    const shared = await request(-1, "watch")
    assert.equal(shared.room.me, -1)
    assert.ok(shared.room.players.every((p) => p.hand.every((c) => c === -1)))
    assert.ok(!("deck" in shared.room))
    assert.equal((await request(0, "watch")).room.me, -1)
    assert.equal(room.players.length, 3)
    assert.ok(!("deck" in room))
    assert.ok(room.players[1].hand.every((x) => x === -1))
    const { room: second } = await request(1, "poll")
    assert.ok(second.players[0].hand.every((x) => x === -1))
    assert.ok(second.players[second.me].hand.every((x) => x >= 0))
    const seats = { Host: 0, East: 1, West: 2 }
    for (let n = 0; room.turn >= 0; n++) {
      assert.ok(n < 20)
      const turn = seats[room.players[room.turn].name]
      const data = { serial: room.serial, move: { kind: room.phase === "Draw" ? "draw" : "call" } }
      room = (await request(turn, "move", data)).room
      if (!n) await request(turn, "move", data, 409)
    }
    assert.ok(room.reveal && room.result)
    assert.equal((await request(-1, "watch")).room.recap.rows.length, 3)
    assert.equal(
      room.players.reduce((a, p) => a + p.stack, 0),
      3000,
    )
    const variant = game === "holdem" ? "draw" : "holdem"
    const switched = await request(0, "deal", { game: variant, serial: room.serial })
    assert.equal(switched.room.game, variant)
    assert.equal(switched.room.dealer, (room.dealer + 1) % room.players.length)
    assert.equal(switched.room.recap.game, game)
    await request(0, "leave")
    const current = (await request(1, "poll")).room
    assert.notEqual(current.players[current.host].name, "Host")
    console.log(game, "passed")
  } finally {
    await Promise.allSettled([0, 1, 2].map((i) => request(i, "leave")))
  }
}

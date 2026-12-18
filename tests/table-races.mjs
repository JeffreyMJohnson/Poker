// Run against the built Worker. Each scenario owns its table and releases every seat.
import assert from "node:assert/strict"
import { setTimeout as pause } from "node:timers/promises"

const endpoint = new URL("/api/table", process.argv[2] || "http://127.0.0.1:8790")
async function scenario(test) {
  const tokens = Array.from({ length: 11 }, () => crypto.randomUUID())
  const seated = new Set()
  let code
  async function send(n, op, params = {}) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { Origin: "https://jeffreymjohnson.github.io" },
      body: JSON.stringify({ op, code, token: tokens[n], ...params }),
      signal: AbortSignal.timeout(20000),
    })
    const body = await res.text()
    assert.ok(!tokens.some((t) => body.includes(t)))
    const data = JSON.parse(body)
    if (res.ok && (op === "join" || op === "create")) seated.add(n)
    if (res.ok && op === "leave") seated.delete(n)
    if (data.room) {
      if (op === "watch") assert.equal(data.room.me, -1)
      else assert.equal(data.room.players[data.room.me]?.name, "P" + n)
      assert.ok(!("deck" in data.room))
      data.room.players.forEach((p, i) => {
        assert.ok(!("seen" in p || "token" in p))
        if (i !== data.room.me && (!data.room.reveal || p.folded))
          assert.ok(p.hand.every((c) => c === -1))
      })
    }
    if (op === "deal" && res.ok) await pause(data.room.deadline - data.now - 45000 + 50)
    return { status: res.status, ...data }
  }
  async function ok(...args) {
    const result = await send(...args)
    assert.equal(result.status, 200, args[1] + ": " + result.error)
    return result.room
  }
  const host = await send(0, "create", { name: "P0", game: "holdem" })
  assert.equal(host.status, 200)
  code = host.code
  try {
    await test({ send, ok })
  } finally {
    for (const n of seated) {
      const result = await send(n, "leave")
      assert.ok([200, 403, 404].includes(result.status))
    }
    assert.equal((await send(-1, "watch")).status, 404)
  }
}

await scenario(async ({ send, ok }) => {
  const group = Array.from({ length: 10 }, (_, i) => i + 1)
  const joins = await Promise.all(group.map((i) => send(i, "join", { name: "P" + i })))
  assert.equal(joins.filter((j) => j.status === 200).length, 9)
  assert.match(joins.find((j) => j.status !== 200).error, /full/)
  const lobby = await ok(0, "poll")
  assert.equal(new Set(lobby.players.map((p) => p.name)).size, 10)
  const deals = await Promise.all([0, 0].map((i) => send(i, "deal", { serial: 0 })))
  assert.deepEqual(deals.map((d) => d.status).sort(), [200, 409])
  const room = deals.find((d) => d.room).room
  const id = (p) => Number(p.name.slice(1))
  const copies = await Promise.all(room.players.map((p) => ok(id(p), "join", { name: p.name })))
  const cards = copies.flatMap((r) => r.players[r.me].hand)
  assert.equal(new Set(cards).size, 20)
  assert.ok(cards.every((c) => c >= 0 && c < 52))
  const current = id(room.players[room.turn])
  const plays = await Promise.all(["call", "fold"].map((kind) =>
    send(current, "move", { serial: room.serial, move: { kind } })))
  assert.deepEqual(plays.map((p) => p.status).sort(), [200, 409])
  const shared = await ok(-1, "watch")
  assert.equal(shared.serial, room.serial + 1)
  assert.equal(shared.me, -1)
  assert.equal(shared.players.reduce((total, p) => total + p.stack + p.paid, 0), 10000)
})
console.log("PASS: 10-seat capacity race, conflicting deals and moves, private reconnections")

await scenario(async ({ send, ok }) => {
  const retry = await Promise.all([1, 1].map((i) => ok(i, "join", { name: "P1" })))
  assert.equal(retry[0].me, retry[1].me)
  await ok(2, "join", { name: "P2" })
  const hand = await ok(0, "deal", { serial: 0 })
  const late = await ok(3, "join", { name: "P3" })
  assert.deepEqual(late.players[late.me].hand, [])
  assert.equal(late.serial, hand.serial)
  await ok(0, "leave")
  const next = await ok(1, "poll")
  assert.equal(next.host, next.me)
  assert.equal(next.turn, hand.turn === 0 ? 1 : hand.turn)
  assert.equal((await send(0, "poll")).status, 403)
  await ok(next.turn, "move", { serial: next.serial, move: { kind: "fold" } })
  const end = await ok(1, "poll")
  assert.equal(end.turn, -1)
  assert.equal(end.host, end.me)
  assert.equal(end.players.length, 3)
  assert.equal(end.reveal, false)
  assert.deepEqual(end.players[end.me].hand, next.players[next.me].hand)
  assert.deepEqual(end.players.find((p) => p.name === "P2").hand, [-1, -1])
  const redealt = await ok(1, "deal", { serial: end.serial, game: "omaha" })
  assert.ok(redealt.players.every((p) => p.hand.length === 4))
  assert.equal(redealt.players[redealt.me].name, "P1")
})
console.log("PASS: duplicate joins, late seating, host exit, position changes and redeal")

if (process.argv.includes("--timers")) {
  await scenario(async ({ ok, send }) => {
    await ok(1, "join", { name: "P1" })
    await ok(2, "join", { name: "P2" })
    // Whichever seat drew the button, leave P0 facing a bet and P1 next to act.
    let start = await ok(0, "deal", { serial: 0 })
    if (start.turn === 1)
      start = await ok(1, "move", { serial: start.serial, move: { kind: "call" } })
    if (start.turn === 2)
      start = await ok(2, "move", { serial: start.serial, move: { kind: "raise", total: 40 } })
    assert.equal(start.turn, 0)
    assert.ok(start.price > start.players[0].bet)
    // Allow the deal to finish before the first 45-second clock expires.
    // Only P1 stays connected. Keep its heartbeat fresh while the others go silent.
    for (let i = 0; i < 3; i++) {
      await pause(16000)
      await ok(1, "poll")
    }
    const current = await ok(1, "poll")
    assert.equal(current.turn, current.me)
    assert.equal(current.players[0].folded, true)
    assert.equal(current.host, 0)
    await ok(1, "move", { serial: current.serial, move: { kind: "fold" } })
    const after = await ok(1, "poll")
    assert.equal(after.host, after.me)
    assert.equal(after.players.length, 3)
    const back = await ok(0, "join", { name: "P0" })
    assert.equal(back.host, 1)
    assert.equal(back.players[0].stack, after.players[0].stack)
    console.log("PASS: 45-second timeout, automatic host transfer and host reconnection")
    for (let i = 0; i < 3; i++) {
      await pause(15500)
      await ok(1, "poll")
    }
    const released = await ok(1, "poll")
    assert.equal(released.players.length, 2)
    assert.equal((await send(2, "poll")).status, 403)
    const returned = await ok(2, "join", { name: "P2" })
    assert.equal(returned.players.length, 3)
  })
  console.log("PASS: 90-second idle seat release and fresh join")
}

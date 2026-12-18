import { env } from "cloudflare:workers"
import { z } from "zod"
import {
  create,
  act,
  deal,
  isDealing,
  join,
  leave,
  refreshSeats,
  timeout,
  view,
  RuleError,
  type Room,
} from "@/lib/poker"

const allowed = "https://jeffreymjohnson.github.io"
const headers = {
  "Access-Control-Allow-Origin": allowed,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
}
export function OPTIONS() {
  return new Response(null, { status: 204, headers })
}
const reply = (body: unknown, status = 200) => Response.json(body, { headers, status })
const fail = (error: string, status = 400) => reply({ error }, status)
const base = z.object({ token: z.string().uuid(), code: z.string().regex(/^[A-Z2-9]{8}$/) })
const named = z
  .string()
  .trim()
  .min(1)
  .max(18)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
const command = z.discriminatedUnion("op", [
  base
    .omit({ code: true })
    .extend({ op: z.literal("create"), name: named, game: z.enum(["holdem", "omaha", "draw"]) }),
  base.extend({ op: z.literal("join"), name: named }),
  base.extend({ op: z.literal("poll") }),
  base.omit({ token: true }).extend({ op: z.literal("watch") }),
  base.extend({ op: z.literal("leave") }),
  base.extend({
    op: z.literal("deal"),
    serial: z.number().int(),
    game: z.enum(["holdem", "omaha", "draw"]).optional(),
  }),
  base.extend({
    op: z.literal("move"),
    serial: z.number().int(),
    move: z.object({
      kind: z.enum(["call", "fold", "draw", "raise"]),
      total: z.number().int().optional(),
      discard: z.array(z.number().int()).max(3).optional(),
    }),
  }),
])
const lifetime = 24 * 60 * 60 * 1000
export async function POST(request: Request) {
  const db = env.DB!
  const origin = request.headers.get("origin")
  if (origin && origin !== allowed && origin !== new URL(request.url).origin)
    return fail("Unknown site.", 403)
  const data = await request.text()
  if (data.length > 1024) return fail("Request too large.")
  const parsed = command.safeParse(
    await Promise.resolve()
      .then(() => JSON.parse(data))
      .catch(() => null),
  )
  if (!parsed.success) return fail("Check your name or eight-character table code.")
  const c = parsed.data
  const now = Date.now()
  if (c.op === "create") {
    const code = Array.from(
      crypto.getRandomValues(new Uint8Array(8)),
      (b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32],
    ).join("")
    const room = create(c.game, c.name, c.token)
    await db.batch([
      db.prepare("DELETE FROM rooms WHERE updated < ?").bind(now - lifetime),
      db
        .prepare("INSERT INTO rooms(code,version,state,updated) VALUES (?,1,?,?)")
        .bind(code, JSON.stringify(room), now),
    ])
    return reply({ code, room: view(room, 0), version: 1, now })
  }
  // Compare-and-swap guards simultaneous joins, timeouts and player actions.
  for (let attempt = 0; attempt < 12; attempt++) {
    const row = await db
      .prepare("SELECT state,version FROM rooms WHERE code=? AND updated>=?")
      .bind(c.code, now - lifetime)
      .first<{ state: string; version: number }>()
    if (!row) return fail("Table not found. Check the code or create a new table.", 404)
    const r: Room = JSON.parse(row.state)
    // A shared screen has no seat, sends no token, and never changes the room.
    if (c.op === "watch") return reply({ code: c.code, room: view(r, -1, now), version: row.version, now })
    let dirty = c.op !== "poll"
    if (r.turn >= 0 && now >= r.deadline) {
      timeout(r)
      dirty = true
    }
    let i = r.players.findIndex((p) => p.token === c.token && !p.left)
    if (i < 0 && c.op !== "join") return fail("Your seat is no longer active. Rejoin with the code.", 403)
    if (i >= 0 && now - r.players[i].seen > 12000) {
      r.players[i].seen = now
      dirty = true
    }
    if (refreshSeats(r, now)) {
      dirty = true
      i = r.players.findIndex((p) => p.token === c.token && !p.left)
    }
    try {
      if (c.op === "join") i = join(r, c.name, c.token)
      if (c.op === "leave") leave(r, i)
      if (c.op === "deal" || c.op === "move") {
        if (c.serial !== r.serial) return fail("The turn changed. Check the table.", 409)
        if (c.op === "deal") {
          if (r.host !== i) return fail("Only the host can deal.", 403)
          deal(r, c.game)
        } else {
          if (isDealing(r, now)) return fail("Cards are still being dealt. Try again in a moment.", 409)
          act(r, i, c.move)
        }
      }
    } catch (error) {
      if (error instanceof RuleError) return fail(error.message)
      throw error
    }
    if (dirty) {
      const changed = r.players.some((p) => !p.left)
        ? await db
            .prepare("UPDATE rooms SET state=?,updated=?,version=version+1 WHERE code=? AND version=?")
            .bind(JSON.stringify(r), now, c.code, row.version)
            .run()
        : await db.prepare("DELETE FROM rooms WHERE code=? AND version=?").bind(c.code, row.version).run()
      if (!changed.meta.changes) continue
    }
    if (c.op === "leave") return reply({ left: true })
    // Settling a hand removes departed seats. Never redact with a pre-move index.
    const me = r.players.findIndex((p) => p.token === c.token && !p.left)
    if (me < 0) return fail("Your seat is no longer active. Rejoin with the code.", 403)
    return reply({ code: c.code, room: view(r, me, now), version: row.version + Number(dirty), now })
  }
  return fail("Table busy. Please try again.", 409)
}

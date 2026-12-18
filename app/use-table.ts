import { useEffect, useEffectEvent, useRef, useState } from "react"
import {
  create,
  join,
  deal,
  turnMs,
  act,
  view,
  options,
  type Room,
  type Game,
  type View,
  type Move,
} from "../lib/poker"
import { decide, regulars, type Read } from "../lib/practice"

const api = () =>
  location.hostname === "jeffreymjohnson.github.io"
    ? "https://huddle-poker-friday-7k9.lightbolt6.chatgpt.site/api/table"
    : "/api/table"
type Snapshot = { room: View; code: string; version: number; now: number }
class ResponseError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}
async function send(body: object): Promise<Snapshot> {
  const res = await fetch(api(), {
    method: "POST",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(9500),
  })
  const data = (await res.json()) as Snapshot & { error?: string }
  if (!res.ok) {
    throw new ResponseError(data.error || "Couldn’t reach the table.", res.status)
  }
  return data
}
export type Insight = { phase: string; action: string; reason: string }
const seatKey = (code: string) => "huddle-seat-" + code
export function useTable(openGuide: () => void) {
  const [state, setState] = useState<Snapshot | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [offline, setOffline] = useState(false)
  const [invite, setInvite] = useState("")
  const [name, setName] = useState("")
  const [watch, setWatch] = useState("")
  const [ended, setEnded] = useState(false)
  const local = useRef<Room | null>(null)
  const [lineup, setLineup] = useState<number[]>([])
  const read = useRef<Read>({ faced: 0, folded: 0 })
  const [insights, setInsights] = useState<Insight[]>([])
  const session = useRef({ token: "", code: "" })
  const code = watch || state?.code
  function exit() {
    session.current = { token: "", code: "" }
    local.current = null
    setInsights([])
    setState(null)
    setOffline(false)
    history.replaceState(null, "", location.pathname)
  }
  function showLocal() {
    const room = view(local.current!, 0)
    if (room.players[0].name === "You") {
      const secondPerson = (s: string) =>
        s.replace(/\bYou (post|call|fold|check|bet|raise|win|stand|draw)s\b/g, "You $1")
      room.log = room.log.map(secondPerson)
      room.result = secondPerson(room.result)
    }
    setState({
      room,
      code: "practice",
      now: Date.now(),
      version: local.current!.serial,
    })
  }
  function practice(game: Game, opponent?: number) {
    const r = create(game, name || "You", "human")
    const seats = opponent === undefined ? regulars.map((_, i) => i) : [opponent]
    setLineup(seats)
    for (const i of seats) {
      const n = regulars[i].name
      join(r, n.toLowerCase() === name.toLowerCase() ? "Bot " + n : n, n)
    }
    read.current = { faced: 0, folded: 0 }
    local.current = r
    deal(r)
    showLocal()
  }
  function update(data: Snapshot) {
    setState((prev) => (prev && prev.code === data.code && prev.version > data.version ? prev : data))
    setOffline(false)
  }
  async function enter(player: string, game?: Game, table?: string) {
    if (busy) return
    setBusy(true)
    setMessage("")
    try {
      const token = (table && localStorage.getItem(seatKey(table))) || crypto.randomUUID()
      // The server may seat us even if the response is lost. Retrying must
      // present the same credential, including after a refresh.
      if (table && /^[A-Z2-9]{8}$/.test(table)) localStorage.setItem(seatKey(table), token)
      const data = await send({
        token,
        name: player.trim(),
        op: game ? "create" : "join",
        game,
        code: table,
      })
      const saved = data.room.players[data.room.me].name
      localStorage.setItem("huddle-name", saved)
      localStorage.setItem(seatKey(data.code), token)
      setName(saved)
      session.current = { token, code: data.code }
      history.replaceState(null, "", "?table=" + data.code)
      update(data)
      return true
    } catch (e) {
      if (table && e instanceof ResponseError && [400, 404].includes(e.status))
        localStorage.removeItem(seatKey(table))
      setMessage(
        e instanceof ResponseError
          ? e.message
          : "Table service unavailable. Check your connection and retry.",
      )
    } finally {
      setBusy(false)
    }
    return false
  }
  // Read browser-only state once on arrival. Later edits must never rejoin a seat.
  const restore = useEffectEvent(() => {
    const params = new URLSearchParams(location.search)
    const shared = params.get("watch")
    if (shared) {
      setWatch(shared.toUpperCase())
      return
    }
    const saved = localStorage.getItem("huddle-name") || ""
    setName(saved)
    const table = params.get("table")?.toUpperCase()
    if (!table) {
      if (params.has("guide")) openGuide()
      return
    }
    if (saved && localStorage.getItem(seatKey(table))) {
      enter(saved, undefined, table).then((ok) => {
        if (!ok) setInvite(table)
      })
    } else setInvite(table)
  })
  useEffect(() => {
    // A discarded mount (including React Strict Mode's first pass) must not send a join.
    let cancelled = false
    queueMicrotask(() => {
      if (!cancelled) restore()
    })
    return () => {
      cancelled = true
    }
  }, [])
  useEffect(() => {
    if (!code || code === "practice") return
    let stopped = false
    let pending = false
    const seat = session.current
    let timer: ReturnType<typeof setTimeout>
    async function poll() {
      if (stopped || pending) return
      pending = true
      clearTimeout(timer)
      try {
        const data = await send(watch ? { code: watch, op: "watch" } : { ...seat, op: "poll" })
        if (!stopped && seat === session.current) update(data)
      } catch (e) {
        if (stopped || seat !== session.current) return
        if (e instanceof ResponseError && [400, 403, 404].includes(e.status)) {
          stopped = true
          if (watch) {
            setEnded(true)
            setState(null)
            return
          }
          exit()
          if (e.status === 403) setInvite(seat.code)
          setMessage(e.message)
          return
        }
        setOffline(true)
      } finally {
        pending = false
      }
      if (!stopped) timer = setTimeout(poll, document.hidden ? 4500 : 1100)
    }
    function resume() {
      if (!document.hidden) void poll()
    }
    window.addEventListener("online", resume)
    document.addEventListener("visibilitychange", resume)
    timer = setTimeout(poll, watch ? 0 : 1100)
    return () => {
      stopped = true
      window.removeEventListener("online", resume)
      document.removeEventListener("visibilitychange", resume)
      clearTimeout(timer)
    }
  }, [code, watch])
  useEffect(() => {
    const r = local.current
    if (!r || r.turn <= 0) return
    const initialDelay = Math.max(0, r.deadline - turnMs - Date.now())
    const id = setTimeout(
      () => {
        if (r !== local.current || r.turn <= 0) return
        const { turn, phase } = r
        const { move, reason } = decide(view(r, turn), lineup[turn - 1], Math.random, read.current)
        const action =
          move.kind === "raise"
            ? (r.price ? "Raised to " : "Bet ") + move.total
            : move.kind === "draw"
              ? move.discard?.length
                ? "Drew " + move.discard.length
                : "Stood pat"
              : move.kind === "fold"
                ? "Folded"
                : options(r).cost
                  ? "Called " + options(r).cost
                  : "Checked"
        act(r, turn, move)
        setInsights((old) => {
          const prior = old[turn - 1]
          if (action === "Checked" && prior && prior.action !== "Checked") return old
          const notes = old.slice()
          notes[turn - 1] = { phase, action, reason }
          return notes
        })
        showLocal()
      },
      initialDelay + (r.players[0].folded ? 190 : 600 + Math.random() * 380),
    )
    return () => clearTimeout(id)
  }, [state, lineup])
  async function play(move: Move | "deal" | "leave", game?: Game) {
    if (watch || busy || !state || (offline && move !== "leave")) return
    setMessage("")
    const r = local.current
    if (r) {
      if (move === "leave") return exit()
      if (move === "deal") {
        setInsights([])
        deal(r, game)
      } else {
        if (move.kind !== "draw" && options(r).cost > 0) {
          read.current.faced++
          if (move.kind === "fold") read.current.folded++
        }
        act(r, 0, move)
      }
      showLocal()
      return
    }
    setBusy(true)
    const seat = session.current
    try {
      const data = await send({
        ...seat,
        serial: state.room.serial,
        game,
        op: typeof move === "string" ? move : "move",
        move: typeof move === "string" ? undefined : move,
      })
      if (session.current !== seat) return
      if (move === "leave") {
        localStorage.removeItem(seatKey(seat.code))
        exit()
      } else update(data)
    } catch (e) {
      if (move === "leave") exit()
      else
        setMessage(
          e instanceof ResponseError
            ? e.message
            : "Connection lost. Check the table before trying again.",
        )
    } finally {
      setBusy(false)
    }
  }
  return {
    state,
    busy,
    message,
    setMessage,
    offline,
    name,
    invite,
    setInvite,
    practice,
    insights,
    lineup,
    enter,
    play,
    watch,
    ended,
  }
}

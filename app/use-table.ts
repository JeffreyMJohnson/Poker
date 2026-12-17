import { useEffect, useEffectEvent, useRef, useState } from "react"
import {
  create,
  join,
  deal,
  act,
  view,
  options,
  best,
  type Room,
  type Game,
  type View,
  type Move,
} from "../lib/poker"

const api = () =>
  location.hostname === "jeffreymjohnson.github.io"
    ? "https://huddle-poker-friday-7k9.lightbolt6.chatgpt.site/api/table"
    : "/api/table"
type Snapshot = { room: View; code: string; version: number; now: number }
class ResponseError extends Error {
  constructor(message: string, readonly status: number) {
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
function bot(r: Room): Move {
  const hand = r.players[r.turn].hand
  if (r.phase === "Draw") {
    if (best(hand, []) >= 4 * 15 ** 5) return { kind: "draw" }
    const singles = hand
      .map((_, i) => i)
      .filter((i) => hand.filter((c) => c % 13 === hand[i] % 13).length === 1)
    return { kind: "draw", discard: singles.sort((a, b) => (hand[a] % 13) - (hand[b] % 13)).slice(0, 3) }
  }
  const { cost, min, canRaise } = options(r)
  const rank = Math.floor(best(hand, r.board) / 15 ** 5)
  if (canRaise && min < 200 && Math.random() < (rank >= 2 ? 0.34 : 0.09))
    return { kind: "raise", total: min }
  return { kind: cost > 20 && rank < 2 && Math.random() < (cost > 100 ? 0.66 : 0.28) ? "fold" : "call" }
}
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
  const session = useRef({ token: "", code: "" })
  const code = watch || state?.code
  function exit() {
    session.current = { token: "", code: "" }
    local.current = null
    setState(null)
    setOffline(false)
    history.replaceState(null, "", location.pathname)
  }
  function showLocal() {
    setState({
      room: view(local.current!, 0),
      code: "practice",
      now: Date.now(),
      version: local.current!.serial,
    })
  }
  function practice(game: Game) {
    const r = create(game, name || "You", "human")
    for (const n of ["Juno", "Milo", "Pip"])
      join(r, n.toLowerCase() === name.toLowerCase() ? "Bot " + n : n, n)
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
    return () => { cancelled = true }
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
    const id = setTimeout(() => {
      act(r, r.turn, bot(r))
      showLocal()
    }, 700)
    return () => clearTimeout(id)
  }, [state])
  async function play(move: Move | "deal" | "leave", game?: Game) {
    if (watch || busy || !state || (offline && move !== "leave")) return
    setMessage("")
    const r = local.current
    if (r) {
      if (move === "leave") return exit()
      if (move === "deal") deal(r, game)
      else act(r, 0, move)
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
    enter,
    play,
    watch,
    ended,
  }
}

"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import {
  BookOpen,
  Shuffle,
  Layers,
  Plus,
  LogIn,
  Users,
  Play,
  MessagesSquare,
  X,
  Volume2,
  VolumeOff,
  Coins,
  Copy,
  Check,
  LogOut,
  History,
  Crown,
  Timer,
  ChevronDown,
  Monitor,
  Trophy,
  Eye,
  ListChecks,
} from "lucide-react"
import { JoinCode, Projector, Standings, RecapPanel } from "./table-extras"
import {
  games,
  ranks,
  faces,
  suits,
  best,
  ranking,
  isDealing,
  options,
  type Game,
  type View,
  type Move,
} from "../lib/poker"
import { HouseArt } from "./house-art"
import { DealAnimation } from "./deal"
import { Controller } from "./controller"
import { Regulars, Portrait, MeetButton } from "./regulars"
import { useTable } from "./use-table"

const ids = Object.keys(games) as Game[]
const samples = {
  holdem: ["A♠", "K♥"],
  omaha: ["A♥", "A♣", "K♦", "K♠"],
  draw: ["10♠", "J♠", "Q♠", "K♠", "A♠"],
}
const examples = [
  "A♠ J♣ 8♦ 5♥ 2♣",
  "K♠ K♥ 9♦ 5♣ 3♣",
  "J♠ J♦ 8♥ 8♣ 4♠",
  "7♦ 7♥ 7♣ K♠ 5♥",
  "9♥ 8♣ 7♦ 6♠ 5♣",
  "K♥ J♥ 9♥ 5♥ 3♥",
  "Q♠ Q♥ Q♦ 4♥ 4♣",
  "8♣ 8♦ 8♠ 8♥ A♠",
  "9♣ 8♣ 7♣ 6♣ 5♣",
  "A♦ K♦ Q♦ J♦ 10♦",
]
function face(c: number) {
  return c < 0 ? "" : faces[c % 13].replace("T", "10") + suits[Math.floor(c / 13)]
}
function Card({ value }: { value: string }) {
  const suit = value.slice(-1)
  if (!suit) return <span className="card back" aria-label="Hidden card" />
  return (
    <span className={"card " + ("♥♦".includes(suit) ? "red" : "")} aria-label={value}>
      <b>
        {value.slice(0, -1)}
        <i>{suit}</i>
      </b>
      <strong>{suit}</strong>
    </span>
  )
}

function Lobby({ open, practice }: { open: (m: string) => void; practice: (id: Game) => void }) {
  return (
    <main className="lobby wrap">
      <section className="hero">
        <HouseArt />
        <div className="intro">
          <div className="suits" aria-hidden="true">
            ♠ ♥ ♣ ♦
          </div>
          <h1>Play with friends</h1>
          <p>Start a private poker table for up to 10 players.</p>
          <div className="actions">
            <button className="gold" onClick={() => open("Create table")}>
              <Plus />
              Create table
            </button>
            <button className="glass" onClick={() => open("Join table")}>
              <LogIn />
              Join table
            </button>
          </div>
        </div>
      </section>
      <section>
        <div className="sectionTitle">
          <h2>Practice tables</h2>
          <MeetButton open={open} />
        </div>
        <div className="tiles">
          {ids.map((id) => (
            <button
              key={id}
              className={"tile " + id}
              onClick={() => practice(id)}
              aria-label={"Practice " + games[id].title}
            >
              <span className="art" aria-hidden="true">
                <span className="fan">
                  {samples[id].map((s, i) => (
                    <span
                      key={s}
                      style={{
                        transform:
                          "rotate(" +
                          (i - (samples[id].length - 1) / 2) * (id === "holdem" ? 21 : 14) +
                          "deg)",
                      }}
                    >
                      <Card value={s} />
                    </span>
                  ))}
                </span>
              </span>
              <span className="tileText">
                <span>
                  <b>{games[id].title}</b>
                  <small>
                    {id === "draw" ? "5 cards · 1 draw" : games[id].cards + " hole cards · 5 community"}
                  </small>
                </span>
                <span className="play">
                  <Play />
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>
      <footer>
        <Coins />
        Play chips only · No real money
        <button onClick={() => open("How cards are dealt")}>
          <Shuffle />
          How cards are dealt
        </button>
      </footer>
    </main>
  )
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="sheet">
        <div className="sectionTitle">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Guide({ hands, initial, rankings }: { hands: boolean; initial: Game; rankings: () => void }) {
  const [game, setGame] = useState(initial)
  const draw = game === "draw"
  const example = (title: string, cards: string[], dim: number[] = []) => (
    <div className="lessonRow">
      <strong>{title}</strong>
      <div className="cards">
        {cards.map((c, i) => (
          <span className={dim.includes(i) ? "unused" : "kept"} key={c}>
            <Card value={c} />
          </span>
        ))}
      </div>
    </div>
  )
  if (hands)
    return (
      <>
        <p>Strongest to weakest. Suits have equal value.</p>
        {ranks
          .map((name, i) => (
            <div key={name} className="rank">
              <b>{name}</b>
              <span>
                {examples[i].split(" ").map((c) => (
                  <span key={c} className={"♥♦".includes(c.slice(-1)) ? "red" : ""}>
                    {c}
                  </span>
                ))}
              </span>
            </div>
          ))
          .reverse()}
      </>
    )
  return (
    <div className="guide">
      <div className="switcher">
        {ids.map((id) => (
          <button key={id} aria-pressed={game === id} onClick={() => setGame(id)}>
            {games[id].title}
          </button>
        ))}
      </div>
      <p>
        Win the pot of chips by making the best five-card hand or by being the last player who hasn’t folded.
      </p>
      <h3>
        <i>1</i>See how a hand comes together
      </h3>
      <p>{games[game].rule}</p>
      <div className="lesson">
        {draw ? (
          <>
            {example("Your deal", ["K♥", "K♣", "9♠", "9♦", "3♠"], [4])}
            {example("Trade the 3", ["K♥", "K♣", "9♠", "9♦", "K♠"])}
          </>
        ) : (
          <>
            {game === "holdem"
              ? example("Only you see", ["K♥", "K♣"])
              : example("Only you see", ["K♥", "K♣", "5♠", "J♦"], [2, 3])}
            {example("Everyone sees", ["K♠", "9♦", "3♣", "9♠", "2♥"], [2, 4])}
          </>
        )}
        <div className="outcome">
          <Crown />
          <strong>Full house</strong>
          <span>Three kings + two nines</span>
        </div>
      </div>
      <button className="rankLink" onClick={rankings}>
        <Layers /> See all hand rankings
      </button>
      <h3>
        <i>2</i>Follow the deal
      </h3>
      <div className="timeline">
        {(draw
          ? [
              ["5", "Private cards"],
              ["0–3", "Trade cards"],
              ["5", "Showdown"],
            ]
          : [
              ["" + games[game].cards, "Private"],
              ["3", "Flop"],
              ["1", "Turn"],
              ["1", "River"],
            ]
        ).map(([num, stage]) => (
          <span key={stage}>
            <b>{num}</b>
            {stage}
          </span>
        ))}
      </div>
      <p>
        {draw
          ? "Bet before and after the draw. Stand pat means keeping all five cards."
          : "Bet after each stage. The flop, turn and river add cards that everyone can use. After the last bet, players still in the hand show their cards."}
      </p>
      <h3>
        <i>3</i>Choose your move
      </h3>
      <div className="moves">
        <div>
          <b>Check</b>Pass for free when there’s no bet to match.
        </div>
        <div>
          <b>Call</b>Match the bet. If you’ve paid 10 and the bet is 20, add 10.
        </div>
        <div>
          <b>Bet or raise</b>Start the betting or increase the total others must match.
        </div>
        <div>
          <b>Fold</b>Give up this hand. Keep your remaining chips for the next one.
        </div>
      </div>
      <h3>At your table · 2–{games[game].seats} players</h3>
      <p>
        Copy the invite link and send it to your group. The host deals once two players have joined. New
        arrivals play the next hand.
      </p>
      <p>
        Everyone starts with 1,000 play chips. The two blinds post 10 and 20. The white D marks the dealer.
        With two players, the dealer posts the small blind.
      </p>
      <p>
        Online turns last 45 seconds. If time runs out, you check when possible, fold when facing a bet, or
        keep all five cards during a draw. Practice has no timer.
      </p>
      <p>
        Lost your connection? Reopen the invite in the same browser. Between hands, another player can take
        over hosting after 35 seconds of inactivity. Your seat is held for 90 seconds.
      </p>
      <h3>Winning</h3>
      <p>
        Ties split the pot. All-in players can only win chips up to the amount they matched from each
        opponent. Empty stacks refill before the next deal.
      </p>
      <h3>Playing with a controller</h3>
      <p>
        Press a button to start. Move with the D-pad or left stick. Use A / Cross to select and B / Circle to
        go back. Bumpers cycle through controls. Use the right stick to scroll. Select an input to type or
        change its value.
      </p>
    </div>
  )
}

function Controls({
  r,
  play,
  busy,
  dealing,
}: {
  r: View
  play: (m: Move) => void
  busy: boolean
  dealing: boolean
}) {
  const [selected, setSelected] = useState<number[]>([])
  const [amount, setAmount] = useState("")
  const [raising, setRaising] = useState(false)
  const mine = r.players[r.me]
  const turn = r.turn === r.me
  const drawing = turn && r.phase === "Draw"
  const { cost, min, max, canRaise } = turn ? options(r) : { cost: 0, min: 0, max: 0, canRaise: false }
  const potAfterCall = r.players.reduce((sum, p) => sum + p.paid, cost)
  const label = dealing ? "Dealing…" : mine.folded ? "Folded" : ranking(best(mine.hand, r.board))
  return (
    <div className="controls">
      {mine.hand.length > 0 && (
        <div className="myhand" aria-hidden={dealing}>
          <div className="cards">
            {mine.hand.map((c, i) =>
              drawing ? (
                <button
                  key={i}
                  aria-pressed={selected.includes(i)}
                  disabled={!selected.includes(i) && selected.length === 3}
                  onClick={() =>
                    setSelected(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i])
                  }
                >
                  <Card value={face(c)} />
                </button>
              ) : (
                <Card value={face(c)} key={i} />
              ),
            )}
          </div>
          <div>
            <strong>
              {mine.name} · {mine.stack.toLocaleString()}
            </strong>
            <small>{drawing ? "Pick up to 3 to trade" : label || "Your hand"}</small>
          </div>
        </div>
      )}
      {turn ? (
        drawing ? (
          <button className="gold" disabled={busy} onClick={() => play({ kind: "draw", discard: selected })}>
            {selected.length ? "Draw " + selected.length : "Stand pat"}
          </button>
        ) : raising ? (
          <form
            className="raise"
            onSubmit={(e) => {
              e.preventDefault()
              play({ kind: "raise", total: Number(amount) })
            }}
          >
            <label>
              {r.price ? "Raise to" : "Bet"}
              <input
                type="number"
                min={min}
                max={max}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </label>
            <div className="amounts">
              {[
                ["Min", min],
                ["½ pot", r.price + Math.round(potAfterCall / 2)],
                ["Pot", r.price + potAfterCall],
                ["All in", max],
              ].map(([name, value]) => {
                const total = Math.min(max, Math.max(min, Number(value)))
                return (
                  <button
                    key={name}
                    type="button"
                    title={name + " · " + total}
                    onClick={() => setAmount(String(total))}
                  >
                    {name}
                  </button>
                )
              })}
            </div>
            <button className="gold" disabled={busy}>
              Confirm
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Cancel raise"
              onClick={() => setRaising(false)}
            >
              <X />
            </button>
          </form>
        ) : (
          <div className="actions" aria-label="Betting actions">
            {cost > 0 && (
              <button className="fold" disabled={busy} onClick={() => play({ kind: "fold" })}>
                Fold
              </button>
            )}
            <button className="gold" disabled={busy} onClick={() => play({ kind: "call" })}>
              {cost ? (cost === mine.stack ? "All in " : "Call ") + cost : "Check"}
            </button>
            {canRaise && (
              <button
                className="bet"
                disabled={busy}
                onClick={() => {
                  setAmount(String(min))
                  setRaising(true)
                }}
              >
                {r.price ? "Raise" : "Bet"}
              </button>
            )}
          </div>
        )
      ) : r.turn >= 0 ? (
        <span className="muted">
          {dealing
            ? "Dealing cards"
            : mine.hand.length
              ? r.players[r.turn].name + " is thinking…"
              : "You’ll play the next hand"}
        </span>
      ) : null}
    </div>
  )
}

function Clock({ deadline, serverTime }: { deadline: number; serverTime: number }) {
  const [seconds, set] = useState(45)
  useEffect(() => {
    const end = Date.now() + deadline - serverTime
    const tick = () => set(Math.max(0, Math.ceil((end - Date.now()) / 1000)))
    tick()
    const id = setInterval(tick, 400)
    return () => clearInterval(id)
  }, [deadline, serverTime])
  return (
    <span className={seconds <= 10 ? "clock urgent" : "clock"}>
      <Timer />
      {seconds}s
    </span>
  )
}
type TableState = ReturnType<typeof useTable>
function Table({
  table,
  open,
  dealing,
  finish,
}: {
  table: TableState
  open: (s: string) => void
  dealing: boolean
  finish: (start: number) => void
}) {
  const { play, busy, offline } = table
  const { room: r, code, now } = table.state!
  const practice = code === "practice"
  const watching = r.me < 0
  const [copied, setCopied] = useState(false)
  const game = games[r.game]
  const waiting = r.number === 0
  const idle = r.turn < 0
  const host = r.me === r.host
  const pot = r.players.reduce((s, p) => s + p.paid, 0)
  const n = r.players.length
  const [choice, setChoice] = useState<{ hand: number; game: Game }>()
  const chosen = choice?.hand === r.number && n <= games[choice.game].seats ? choice.game : r.game
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.origin + location.pathname + "?table=" + code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2300)
    } catch {
      table.setMessage("Copy the address in your browser to invite players.")
    }
  }
  const dealButton = host ? (
    <div className="dealTools">
      {!waiting && (
        <span className="select">
          <select
            aria-label="Game for next hand"
            value={chosen}
            onChange={(e) => setChoice({ hand: r.number, game: e.target.value as Game })}
          >
            {ids.map((id) => (
              <option key={id} value={id} disabled={n > games[id].seats}>
                {games[id].title}
                {n > games[id].seats ? " · " + games[id].seats + " max" : ""}
              </option>
            ))}
          </select>
          <ChevronDown />
        </span>
      )}
      <button
        className="gold"
        disabled={n < 2 || busy || offline}
        onClick={() => play("deal", waiting ? r.game : chosen)}
      >
        {waiting ? "Deal cards" : chosen === r.game ? "Next hand" : "Switch & deal"}
      </button>
    </div>
  ) : (
    <span>Waiting for {r.players[r.host].name} to deal</span>
  )
  return (
    <main className={"wrap table" + (watching ? " spectator" : "")}>
      {watching && (
        <div className="liveScreen">
          <Eye />
          Huddle screen · Read only
        </div>
      )}
      <div className="tablebar">
        <div>
          <h2>{game.title}</h2>
          <small>
            {practice ? (n === 2 ? "One on one · " : "Practice · ") : ""}Blinds 10 / 20
            {!practice && " · " + n + " of " + game.seats + " seats"}
          </small>
        </div>
        <div className="actions">
          {!practice && !waiting && !watching && (
            <button onClick={copy} title="Copy invite link">
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : code}
            </button>
          )}
          {!waiting && (
            <button onClick={() => open("Hand history")} aria-label="Hand history">
              <History />
            </button>
          )}
          {!watching && (
            <button onClick={() => open("Leave table?")} aria-label="Leave table">
              <LogOut />
              <span className="wide">Leave</span>
            </button>
          )}
        </div>
      </div>
      {offline && (
        <div role="status" className="reconnecting">
          Reconnecting… {watching ? "Showing the last update." : "The table clock keeps running."}
        </div>
      )}
      {waiting ? (
        <section className="waiting">
          <div className="invitePanel">
            <h2>Invite your friends</h2>
            <JoinCode code={code} />
            <div className="actions">
              <button onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Link copied" : "Copy invite link"}
              </button>
              {!watching && (
                <button onClick={() => open("Huddle screen")}>
                  <Monitor />
                  Huddle screen
                </button>
              )}
            </div>
          </div>
          <div className="guestPanel">
            <h2>
              At the table{" "}
              <small>
                {n} / {game.seats}
              </small>
            </h2>
            <div className="roster">
              {r.players.map((p, i) => (
                <span key={i}>
                  {i === r.host ? <Crown /> : <Users />}
                  {p.name}
                  {i === r.me ? " (you)" : ""}
                  {p.away && <small> · Away</small>}
                </span>
              ))}
            </div>
            {dealButton}
            {n < 2 && <small>One more player needed to deal.</small>}
          </div>
        </section>
      ) : (
        <>
          <div className={n >= 7 ? "felt fullRing" : n >= 5 ? "felt sixMax" : "felt"}>
            <div className="status">
              <span aria-live="polite">
                Hand {r.number} <i /> {dealing ? "Dealing" : r.phase}{" "}
                {!dealing && r.me >= 0 && r.turn === r.me && <b>Your turn</b>}
              </span>
              {!idle && !practice && (
                <span hidden={dealing}>
                  <Clock key={r.serial} deadline={r.deadline} serverTime={now} />
                </span>
              )}
            </div>
            <div className="oval" style={{ "--across": Math.ceil(n / 2) } as CSSProperties}>
              <div className="board">
                <b className="pot">
                  {idle ? <Trophy /> : <i aria-hidden="true" />}
                  {idle ? "Hand complete" : "Pot " + pot.toLocaleString()}
                </b>
                {r.game !== "draw" && (
                  <div className="cards">
                    {[0, 1, 2, 3, 4].map((i) =>
                      r.board[i] !== undefined ? (
                        <Card key={i} value={face(r.board[i])} />
                      ) : (
                        <span key={i} className="slot" />
                      ),
                    )}
                  </div>
                )}
                {r.game === "draw" && <h2>Five Card Draw</h2>}
                <div className="last">{idle ? r.result : dealing ? "One card per seat" : r.log[0]}</div>
              </div>
              {r.players.map((p, i) => {
                const pos = (i - Math.max(0, r.me) + n) % n
                const angle = (pos / n) * 2 * Math.PI
                // On compact tables, read across the top and back along the bottom.
                const leftOfMe = Math.floor(n / 4)
                const offset = (pos - leftOfMe - 1 + n) % n
                const above = offset < Math.ceil(n / 2)
                return (
                  <div
                    key={i}
                    data-seat={i}
                    className={
                      "seat" +
                      (!above && n % 2 === 1 ? (n === 3 ? " soloSeat" : " insetSeat") : "") +
                      (i === r.me ? " mine" : "") +
                      (p.folded ? " folded" : "") +
                      (!dealing && r.turn === i ? " current" : "") +
                      (p.won ? " won" : "")
                    }
                    style={
                      {
                        left: 50 - 49 * Math.sin(angle) + "%",
                        top: 50 + 49 * Math.cos(angle) + "%",
                        "--col": above ? offset + 1 : n - offset,
                        "--row": above ? 1 : 3,
                      } as CSSProperties
                    }
                  >
                    {practice && i > 0 && <Portrait id={table.lineup[i - 1]} />}
                    {r.dealer === i && (
                      <i className="dealer" title="Dealer">
                        D
                      </i>
                    )}
                    {i !== r.me && !idle && !p.folded && (
                      <div className="backs" aria-hidden="true">
                        {p.hand.map((_, j) => (
                          <i
                            key={j}
                            style={{ transform: "rotate(" + (j - (p.hand.length - 1) / 2) * 9 + "deg)" }}
                          />
                        ))}
                      </div>
                    )}
                    <strong title={p.name}>{i === r.me ? "You" : p.name}</strong>
                    <span className="stack">
                      {p.stack.toLocaleString()} {p.bet && !idle ? <em>{p.bet} in</em> : ""}
                    </span>
                    {r.reveal && !p.folded && i !== r.me && (
                      <div className="shown">
                        {p.hand.map((c) => (
                          <b key={c} className={c % 52 >= 13 && c < 39 ? "red" : ""}>
                            {face(c)}
                          </b>
                        ))}
                      </div>
                    )}
                    <small>
                      {p.won
                        ? "Won " + p.won
                        : !dealing && r.turn === i
                          ? p.away
                            ? "Away"
                            : i === r.me
                              ? "Your turn"
                              : "Thinking…"
                          : p.status}
                    </small>
                  </div>
                )
              })}
            </div>
          </div>
          {!watching && (
            <div className="tray">
              <Controls
                key={r.serial}
                r={r}
                dealing={dealing}
                busy={busy || offline || dealing}
                play={play}
              />
              {idle && dealButton}
            </div>
          )}
          <div className="tableTools">
            {practice && idle && table.insights.length > 0 && (
              <button onClick={() => open("Inside the hand")}>
                <MessagesSquare />
                Inside the hand
              </button>
            )}
            {!watching && r.recap && (
              <button onClick={() => open("Hand review")}>
                <ListChecks />
                {idle ? "Why this hand won" : "Last hand"}
              </button>
            )}
            {!watching && (
              <button onClick={() => open("Standings")}>
                <Trophy />
                Standings
              </button>
            )}
            {practice && <MeetButton open={open} />}
            <button onClick={() => open("How cards are dealt")}>
              <Shuffle />
              How cards are dealt
            </button>
            {!practice && !watching && (
              <button onClick={() => open("Huddle screen")}>
                <Monitor />
                Huddle screen
              </button>
            )}
          </div>
          {dealing && <DealAnimation key={r.dealtAt} room={r} now={now} finish={finish} />}
          {watching && (
            <div className="castFoot">
              {idle && r.recap ? <RecapPanel recap={r.recap} /> : <Standings room={r} />}
              <JoinCode code={code} />
            </div>
          )}
        </>
      )}
    </main>
  )
}

let audio: AudioContext | undefined
function chime() {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  const tone = audio.createOscillator(),
    gain = audio.createGain()
  tone.frequency.value = 660
  gain.gain.setValueAtTime(0.06, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.2)
  tone.connect(gain).connect(audio.destination)
  tone.start()
  tone.stop(audio.currentTime + 0.21)
}
export default function Home() {
  const [selectedModal, setModal] = useState("")
  const table = useTable(() => setModal("How to play"))
  const modal = table.invite ? "Join table" : selectedModal
  const [sound, setSound] = useState(false)
  const [game, setGame] = useState<Game>("holdem")
  const r = table.state?.room
  const joining = modal === "Join table"
  const open = (s: string) => {
    table.setMessage("")
    setModal(s)
  }
  function close() {
    if (!table.busy) {
      open("")
      table.setInvite("")
      if (!r) history.replaceState(null, "", location.pathname)
    }
  }
  const [finished, finish] = useState(0)
  const dealing = !!r && isDealing(r, table.state!.now) && finished !== r.dealtAt
  const myTurn = !!r && !dealing && r.me >= 0 && r.turn === r.me
  useEffect(() => {
    if (sound && myTurn) chime()
  }, [myTurn, r?.serial, sound])
  useEffect(() => {
    document.title = myTurn
      ? "Your turn · Huddle Poker"
      : table.watch
        ? "Huddle screen · Huddle Poker"
        : "Huddle Poker"
  }, [myTurn, table.watch])
  return (
    <>
      <Controller />
      <header>
        <nav className="wrap">
          <div className="brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- Static vector icon shared with the favicon. */}
            <img src="./favicon.svg" alt="" />
            Huddle Poker
          </div>
          <button onClick={() => open("How to play")} aria-label="How to play">
            <BookOpen />
            <span>How to play</span>
          </button>
          <button onClick={() => open("Hand rankings")} aria-label="Hand rankings">
            <Layers />
            <span>Hand rankings</span>
          </button>
          {!table.watch && (
            <button
              className="icon"
              title={sound ? "Mute turn sound" : "Enable turn sound"}
              aria-label="Turn sound"
              aria-pressed={sound}
              onClick={() => {
                if (!sound && (!r || r.turn !== r.me)) chime()
                setSound(!sound)
              }}
            >
              {sound ? <Volume2 /> : <VolumeOff />}
            </button>
          )}
        </nav>
      </header>
      {r ? (
        <Table table={table} open={open} dealing={dealing} finish={finish} />
      ) : table.watch ? (
        <main className="wrap table">
          <h2>
            {table.ended
              ? "This table is closed"
              : table.offline
                ? "Reconnecting…"
                : "Opening huddle screen…"}
          </h2>
        </main>
      ) : (
        <Lobby open={open} practice={table.practice} />
      )}
      {!modal && table.message && (
        <button role="alert" className="toast" onClick={() => table.setMessage("")}>
          {table.message}
          <X />
        </button>
      )}
      {modal && (
        <Dialog key={modal} title={modal} close={close}>
          {joining || modal === "Create table" ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const form = new FormData(e.currentTarget)
                const ok = await table.enter(
                  String(form.get("name")),
                  joining ? undefined : game,
                  joining ? String(form.get("code")).trim().toUpperCase() : undefined,
                )
                if (ok) {
                  table.setInvite("")
                  setModal("")
                }
              }}
            >
              <label>
                Display name
                <input
                  name="name"
                  required
                  maxLength={18}
                  autoFocus
                  autoComplete="nickname"
                  placeholder="Your name"
                  defaultValue={table.name}
                />
              </label>
              {joining ? (
                <label>
                  Table code
                  <input
                    className="uppercase"
                    name="code"
                    required
                    maxLength={8}
                    placeholder="8-character code"
                    defaultValue={table.invite}
                  />
                </label>
              ) : (
                <>
                  <label>
                    Game
                    <span className="select">
                      <select value={game} onChange={(e) => setGame(e.target.value as Game)}>
                        {ids.map((id) => (
                          <option key={id} value={id}>
                            {games[id].title}
                          </option>
                        ))}
                      </select>
                      <ChevronDown />
                    </span>
                  </label>
                  <p>{games[game].rule}</p>
                  <p className="details">
                    <Users />
                    2–{games[game].seats} players <Coins />
                    1,000 chips each
                  </p>
                </>
              )}
              <button className="gold full" disabled={table.busy}>
                {table.busy ? "Connecting…" : modal}
              </button>
            </form>
          ) : modal === "Leave table?" ? (
            <>
              <p>
                {table.state?.code === "practice"
                  ? "End this practice session?"
                  : "You’ll give up your seat and your stack. If you’re hosting, another player takes over."}
              </p>
              <div className="actions">
                <button onClick={close}>Stay</button>
                <button
                  className="gold"
                  onClick={() => {
                    setModal("")
                    table.play("leave")
                  }}
                >
                  Leave table
                </button>
              </div>
            </>
          ) : modal === "Meet the regulars" || modal === "Inside the hand" ? (
            <Regulars
              lineup={r ? table.lineup : undefined}
              insights={modal === "Inside the hand" && r?.turn === -1 ? table.insights : undefined}
              challenge={(variant, id) => {
                setModal("")
                table.practice(variant, id)
              }}
            />
          ) : modal === "Huddle screen" && table.state ? (
            <Projector code={table.state.code} />
          ) : modal === "Standings" && r ? (
            <Standings room={r} />
          ) : modal === "Hand review" && r?.recap ? (
            <RecapPanel recap={r.recap} />
          ) : modal === "How cards are dealt" ? (
            <div className="fairDeal">
              <h3>A fresh deck every hand</h3>
              <p>
                The game shuffles all 52 cards before the deal using a cryptographic random number generator.
                The host starts the hand but can’t choose the cards.
              </p>
              <h3>One card at a time</h3>
              <p>
                The first dealer is chosen at random. Look for the white D. Cards go clockwise, starting with
                the next seat. Everyone gets one before anyone gets a second. The order is set before the
                cards move on screen.
              </p>
              <h3>Who can see what?</h3>
              <p>
                At a multiplayer table, the server keeps the deck and sends only your own private cards to
                you. The shared screen shows no private cards. At showdown, the remaining hands turn face up.
              </p>
              <p>
                Practice runs on your device. Each opponent makes decisions using its own cards and public
                information.
              </p>
              <small>Play chips only. Players can’t independently verify the server’s shuffle.</small>
            </div>
          ) : modal === "Hand history" ? (
            <ol>
              {r?.log.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ol>
          ) : (
            <Guide
              hands={modal === "Hand rankings"}
              initial={r?.game || game}
              rankings={() => open("Hand rankings")}
            />
          )}
          {table.message && <p role="alert">{table.message}</p>}
        </Dialog>
      )}
    </>
  )
}

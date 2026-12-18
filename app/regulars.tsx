import { useState } from "react"
import { ChevronDown, ChevronRight } from "lucide-react"
import { regulars } from "../lib/practice"
import { games, type Game } from "../lib/poker"
import type { Insight } from "./use-table"

const profiles = [
  {
    role: "The analyst",
    quote: "I’ve folded better.",
    tip: "Juno waits for strong cards. Take small pots when she checks, but respect a big raise.",
  },
  {
    role: "The showboat",
    quote: "You’re sure you want to check?",
    tip: "Milo bluffs when everyone checks. Let him bet into your strongest hands.",
  },
  {
    role: "The collector",
    quote: "One more card. Just one.",
    tip: "Pip loves a cheap draw. Bet when you’re ahead and go easy on the bluffs.",
  },
]

export function Portrait({ id }: { id: number }) {
  return (
    <span
      aria-hidden="true"
      className={"portrait portrait" + id}
      style={{ backgroundImage: 'url("./regulars.webp")' }}
    />
  )
}

export function MeetButton({ open }: { open: (title: string) => void }) {
  return (
    <button className="meet" onClick={() => open("Meet the regulars")} aria-label="Meet the regulars">
      <span className="lineup" aria-hidden="true">
        {regulars.map((bot, id) => (
          <Portrait key={bot.name} id={id} />
        ))}
      </span>
      <span className="meetLabel">Meet the regulars</span>
      <ChevronRight />
    </button>
  )
}

export function Regulars({
  lineup,
  insights,
  challenge,
}: {
  lineup?: number[]
  insights?: Insight[]
  challenge: (game: Game, id: number) => void
}) {
  const [game, setGame] = useState<Game>("holdem")
  return (
    <div className="regulars">
      {insights ? (
        <p>One decision from each opponent in the last hand.</p>
      ) : !lineup ? (
        <label className="duel">
          Play one on one
          <span className="select">
            <select
              aria-label="Practice game"
              value={game}
              onChange={(e) => setGame(e.target.value as Game)}
            >
              {(Object.keys(games) as Game[]).map((id) => (
                <option key={id} value={id}>
                  {games[id].title}
                </option>
              ))}
            </select>
            <ChevronDown />
          </span>
        </label>
      ) : null}
      {(lineup ?? regulars.map((_, i) => i)).map((id, seat) => {
        const profile = profiles[id]
        const { name } = regulars[id]
        const note = insights?.[seat]
        return (
          <section key={id} className="regular">
            <Portrait id={id} />
            <div>
              <h3>
                {name} <span>{profile.role}</span>
              </h3>
              {insights ? (
                note ? (
                  <>
                    <small>
                      {note.phase} · {note.action}
                    </small>
                    <p>“{note.reason}”</p>
                  </>
                ) : (
                  <p>The hand ended before my turn.</p>
                )
              ) : (
                <>
                  <em>“{profile.quote}”</em>
                  <p>{profile.tip}</p>
                </>
              )}
            </div>
            {!lineup && (
              <button onClick={() => challenge(game, id)}>
                Play {name} <ChevronRight />
              </button>
            )}
          </section>
        )
      })}
      {!insights && (
        <small>These practice opponents only see their own cards and public actions.</small>
      )}
    </div>
  )
}

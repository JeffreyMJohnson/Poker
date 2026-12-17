import { Crown, Monitor, Trophy, Users } from "lucide-react"
import { QRCodeSVG } from "qrcode.react"
import { games, faces, suits, starting, ranking, type View } from "../lib/poker"

export function JoinCode({ code }: { code: string }) {
  const url = location.origin + location.pathname + "?table=" + code
  return (
    <div className="joinQR">
      <QRCodeSVG
        value={url}
        size={158}
        marginSize={4}
        title="Scan to join this table"
        fgColor="#0c1512"
      />
      <div>
        <small>Scan to join or enter</small>
        <strong className="code">{code}</strong>
      </div>
    </div>
  )
}
export function Projector({ code }: { code: string }) {
  return (
    <div className="projector">
      <div className="castIcon">
        <Monitor />
      </div>
      <h3>Share the table, keep your cards private</h3>
      <p>
        Open the huddle screen in a second tab. Share just that tab in your call, then come back here to
        play.
      </p>
      <button
        className="gold full"
        onClick={() => window.open("?watch=" + code, "_blank", "noopener,noreferrer")}
      >
        <Monitor />
        Open huddle screen
      </button>
      <small>
        Anyone with the code can watch or take an open seat. Hands stay hidden until showdown.
      </small>
    </div>
  )
}
export function Standings({ room }: { room: View }) {
  const rows = room.players
    .filter((p) => !p.left)
    .map((p) => ({
      name: p.name,
      net: p.stack + (room.turn >= 0 ? p.paid : 0) - starting * (1 + (p.refills || 0)),
      wins: p.wins || 0,
      refills: p.refills || 0,
    }))
    .sort((a, b) => b.net - a.net)
  return (
    <div className="standings">
      <div className="scoreRow">
        <span>
          <Users />
          Players
        </span>
        <span>Hands won</span>
        <span>Net chips</span>
      </div>
      {rows.map((p) => (
        <div className="scoreRow" key={p.name}>
          <span>
            {p.net === rows[0].net && p.net > 0 && <Crown />}
            {p.name}
          </span>
          <span>{p.wins}</span>
          <b className={p.net > 0 ? "profit" : ""}>
            {p.net > 0 ? "+" : ""}
            {p.net.toLocaleString()}
          </b>
        </div>
      ))}
      <small>
        Net chips count completed hands for seated players. Refills don’t count as winnings. A split pot
        counts as a win for each recipient.
      </small>
    </div>
  )
}

type Recap = NonNullable<View["recap"]>
const rankNames = [
  "",
  "",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "jack",
  "queen",
  "king",
  "ace",
]
function verdict({ rows }: Recap) {
  if (rows.length === 1) return "Everyone else folded. No cards needed to be shown."
  const [first, second] = rows
  const ties = rows.filter((p) => p.value === first.value)
  if (ties.length > 1) return "The top hands tie. Players split the pots they are eligible for."
  const top = ranking(first.value),
    next = ranking(second.value)
  if (top !== next) return top + " beats " + next.toLowerCase() + "."
  // Read the first different tie-break digit from the same value used at settlement.
  for (let i = 0; i < 5; i++) {
    const digit = (n: number) => Math.floor(n / 15 ** (4 - i)) % 15
    if (digit(first.value) !== digit(second.value)) {
      const category = Math.floor(first.value / 15 ** 5)
      const kicker =
        (category === 1 && i > 0) ||
        (category === 2 && i > 1) ||
        (category === 3 && i > 0) ||
        (category === 7 && i > 0)
      return (
        "Both have " +
        top.toLowerCase() +
        ". The " +
        rankNames[digit(first.value)] +
        (kicker ? " kicker" : "") +
        " beats the " +
        rankNames[digit(second.value)] +
        "."
      )
    }
  }
  return ""
}
export function RecapPanel({ recap }: { recap: Recap }) {
  return (
    <section className="review">
      <small>
        Hand {recap.number} · {games[recap.game].title}
      </small>
      <p>{verdict(recap)}</p>
      {recap.rows.map((p) => (
        <div className={"reviewRow" + (p.won ? " paid" : "")} key={p.name}>
          <div>
            <b>
              {p.won > 0 && <Trophy />}
              {p.name}
            </b>
            <span>{p.won ? "Won " + p.won.toLocaleString() : ""}</span>
          </div>
          {p.cards.length > 0 && (
            <div>
              <div className="five">
                {p.cards.map((c) => (
                  <span key={c} className={c >= 13 && c < 39 ? "red" : ""}>
                    {faces[c % 13].replace("T", "10")}
                    {suits[Math.floor(c / 13)]}
                  </span>
                ))}
              </div>
              <strong>{ranking(p.value)}</strong>
            </div>
          )}
        </div>
      ))}
      {recap.rows.some((p) => p.won && p.value < recap.rows[0].value) && (
        <p>Side pots are awarded separately. Players can only win chips they matched.</p>
      )}
    </section>
  )
}

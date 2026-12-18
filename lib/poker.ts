export const games = {
  holdem: {
    title: "Texas Hold’em",
    cards: 2,
    seats: 10,
    rule: "Make your best five cards from two hole cards and five community cards. You can use both, one, or neither of your hole cards.",
  },
  omaha: {
    title: "Omaha",
    cards: 4,
    seats: 9,
    rule: "Use exactly two of your four hole cards and exactly three of the five community cards. We play no-limit Omaha high.",
  },
  draw: {
    title: "Five Card Draw",
    cards: 5,
    seats: 6,
    rule: "Start with five private cards. After betting, trade up to three cards or stand pat. A final betting round leads to showdown.",
  },
}
export type Game = keyof typeof games
export const ranks = [
  "High card",
  "One pair",
  "Two pair",
  "Three of a kind",
  "Straight",
  "Flush",
  "Full house",
  "Four of a kind",
  "Straight flush",
  "Royal flush",
]
export const faces = "23456789TJQKA"
export const suits = "♣♦♥♠"
export const blind = 20
export const starting = 1000
export const turnMs = 45_000

function choose(a: number[], n: number): number[][] {
  if (!n) return [[]]
  return a
    .slice(0, a.length - n + 1)
    .flatMap((v, i) => choose(a.slice(i + 1), n - 1).map((rest) => [v, ...rest]))
}

// Five base-15 digits keep every tie-breaker below the category digit.
export function score(cards: number[]) {
  const counts = Array(15).fill(0)
  for (const c of cards) counts[(c % 13) + 2]++
  const values = counts
    .map((_, i) => i)
    .filter((i) => counts[i])
    .sort((a, b) => counts[b] - counts[a] || b - a)
  const [a, b] = values
  const flush = cards.every((c) => Math.floor(c / 13) === Math.floor(cards[0] / 13))
  const high = values.length !== 5 ? 0 : a - values[4] === 4 ? a : a === 14 && b === 5 ? 5 : 0
  const type =
    high && flush
      ? high === 14
        ? 9
        : 8
      : counts[a] === 4
        ? 7
        : counts[a] === 3 && counts[b] === 2
          ? 6
          : flush
            ? 5
            : high
              ? 4
              : counts[a] === 3
                ? 3
                : counts[b] === 2
                  ? 2
                  : counts[a] === 2
                    ? 1
                    : 0
  const digits = high ? [high] : values
  let result = type
  for (let i = 0; i < 5; i++) result = result * 15 + (digits[i] || 0)
  return result
}

export function bestFive(hand: number[], board: number[]) {
  if (!hand.length || (hand.length === 4 && board.length < 3) || hand.length + board.length < 5)
    return { value: -1, cards: [] as number[] }
  const candidates =
    hand.length === 4
      ? choose(hand, 2).flatMap((pair) => choose(board, 3).map((triple) => pair.concat(triple)))
      : choose(hand.concat(board), 5)
  let value = -1,
    cards: number[] = []
  for (const candidate of candidates) {
    const s = score(candidate)
    if (s > value) {
      value = s
      cards = candidate
    }
  }
  // Group matching ranks first. A low ace comes last in a wheel.
  const counts = Array(13).fill(0)
  for (const c of cards) counts[c % 13]++
  const wheel = [4, 8].includes(Math.floor(value / 15 ** 5)) && Math.floor(value / 15 ** 4) % 15 === 5
  const weight = (c: number) => counts[c % 13] * 13 + (wheel && c % 13 === 12 ? -1 : c % 13)
  return { value, cards: cards.sort((a, b) => weight(b) - weight(a)) }
}
export function best(hand: number[], board: number[]) {
  return bestFive(hand, board).value
}
export function ranking(value: number) {
  return ranks[Math.floor(value / 15 ** 5)] || ""
}

export class RuleError extends Error {}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new RuleError(message)
}

// Reject the remainder of the 32-bit range so every index is equally likely.
function randomIndex(n: number, sample = new Uint32Array(1)) {
  const limit = Math.floor(2 ** 32 / n) * n
  do {
    crypto.getRandomValues(sample)
  } while (sample[0] >= limit)
  return sample[0] % n
}

function shuffle() {
  const deck = Array.from({ length: 52 }, (_, i) => i)
  const random = new Uint32Array(1)
  for (let n = 52; n > 1; n--) {
    const j = randomIndex(n, random)
    ;[deck[n - 1], deck[j]] = [deck[j], deck[n - 1]]
  }
  return deck
}

function seat(name: string, token: string) {
  return {
    name,
    token,
    seen: Date.now(),
    stack: starting,
    hand: [] as number[],
    bigBlind: false,
    bet: 0,
    paid: 0,
    folded: false,
    left: false,
    status: "Ready",
    actedAt: -1,
    won: 0,
    refills: 0,
    wins: 0,
  }
}
type Seat = ReturnType<typeof seat>
export function create(game: Game, name: string, token: string) {
  return {
    game,
    players: [seat(name, token)],
    host: 0,
    dealer: -1,
    turn: -1,
    serial: 0,
    dealtAt: 0,
    dealSerial: -1,
    dealtSeats: 0,
    number: 0,
    phase: "Waiting",
    deck: [] as number[],
    board: [] as number[],
    price: 0,
    raise: blind,
    deadline: 0,
    reveal: false,
    log: [] as string[],
    result: "",
    recap: null as Recap | null,
  }
}
export type Room = ReturnType<typeof create>
export type View = Omit<Room, "deck" | "players"> & {
  players: (Omit<Seat, "token" | "seen"> & { away: boolean })[]
  me: number
}
const awayAfter = 35000
export function view(r: Room, me: number, now = 0): View {
  const { deck, players, ...table } = r
  return {
    ...table,
    me,
    players: players.map(({ token, seen, ...p }, i) => ({
      ...p,
      away: !p.left && now - seen > awayAfter,
      hand: i === me || (r.reveal && !p.folded) ? p.hand : p.hand.map(() => -1),
    })),
  }
}
export function join(r: Room, name: string, token: string) {
  const existing = r.players.findIndex((p) => p.token === token)
  if (existing >= 0) {
    check(!r.players[existing].left, "Your previous seat clears after this hand.")
    return existing
  }
  check(r.players.length < games[r.game].seats, "This table is full. Try again after this hand.")
  check(
    !r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
    "That name is taken. Try another.",
  )
  const player = seat(name, token)
  if (r.turn >= 0) player.status = "Next hand"
  return r.players.push(player) - 1
}

function next(r: Room, after: number, eligible: (p: Seat) => boolean) {
  for (let k = 1; k <= r.players.length; k++) {
    const i = (after + k) % r.players.length
    if (eligible(r.players[i])) return i
  }
  return -1
}
function pay(p: Seat, total: number) {
  const amount = Math.min(p.stack, total - p.bet)
  p.stack -= amount
  p.paid += amount
  p.bet += amount
}
function active(p: Seat) {
  return !!p.hand.length && !p.folded
}
function log(r: Room, text: string) {
  r.log = [text, ...r.log].slice(0, 32)
}

// Shared by the engine and the animation. A late join must never change
// either the number of cards dealt or the order of the original seats.
export function dealSequence(seats: number, dealer: number, game: Game) {
  const count = seats * games[game].cards
  const step = Math.min(160, Math.max(58, Math.round(1430 / count)))
  const cards = Array.from({ length: count }, (_, i) => ({
    seat: (dealer + 1 + i) % seats,
    round: Math.floor(i / seats),
    start: 340 + i * step,
  }))
  return { cards, duration: 340 + (count - 1) * step + 540 }
}

export function deal(r: Room, game: Game = r.game) {
  check(r.turn < 0, "A hand is already running.")
  check(r.players.length >= 2, "Invite at least one other player.")
  check(r.players.length <= games[game].seats, "This game has too few seats for the group.")
  r.game = game
  r.number++
  r.board = []
  // Heads up, the last big blind gets the button and small blind. Track
  // the seat itself because departures can change every player's index.
  const lastBig = r.players.length === 2 ? r.players.findIndex((p) => p.bigBlind) : -1
  if (r.number === 1 && r.dealer < 0) r.dealer = randomIndex(r.players.length)
  else r.dealer = lastBig >= 0 ? lastBig : (r.dealer + 1) % r.players.length
  r.deck = shuffle()
  r.phase = r.game === "draw" ? "First bet" : "Pre-flop"
  r.reveal = false
  r.result = ""
  r.log = []
  r.price = r.raise = blind
  for (const p of r.players) {
    if (!p.stack) {
      p.stack = starting
      p.refills = (p.refills || 0) + 1
      log(r, p.name + " refilled to 1,000")
    }
    p.bet = p.paid = p.won = 0
    p.bigBlind = false
    p.actedAt = -1
    p.status = ""
    p.folded = false
    p.hand = []
  }
  r.dealtSeats = r.players.length
  const sequence = dealSequence(r.dealtSeats, r.dealer, r.game)
  for (const { seat } of sequence.cards) r.players[seat].hand.push(r.deck.shift()!)
  const sb = r.players.length === 2 ? r.dealer : next(r, r.dealer, active)
  const bb = next(r, sb, active)
  r.players[bb].bigBlind = true
  pay(r.players[sb], blind / 2)
  pay(r.players[bb], blind)
  r.players[sb].status = "Small blind"
  r.players[bb].status = "Big blind"
  log(r, `Button · ${r.players[r.dealer].name} / First card · ${r.players[sequence.cards[0].seat].name}`)
  log(
    r,
    r.players[sb].name +
      " posts " +
      r.players[sb].bet +
      " · " +
      r.players[bb].name +
      " posts " +
      r.players[bb].bet,
  )
  advance(r, bb)
  r.dealtAt = Date.now()
  r.dealSerial = r.serial
  if (r.turn >= 0) r.deadline = r.dealtAt + sequence.duration + turnMs
}

export function isDealing(r: View | Room, now: number) {
  return r.turn >= 0 && r.serial === r.dealSerial && now < r.deadline - turnMs
}

// The recap is also sent to the shared screen. Keep only public showdown
// cards and pot awards, never a copy of a seat or a folded hand.
type Recap = {
  number: number
  game: Game
  rows: { name: string; cards: number[]; value: number; won: number }[]
}
export function settle(r: Room) {
  const contenders = r.players.filter(active)
  r.reveal = contenders.length > 1
  const hands = r.players.map((p) =>
    r.reveal && active(p) ? bestFive(p.hand, r.board) : { cards: [], value: -1 },
  )
  const scores = hands.map((h) => h.value)
  let previous = 0
  // Each distinct contribution closes a pot. Chips above the final call are returned.
  for (const cap of [...new Set(r.players.map((p) => p.paid))].sort((a, b) => a - b)) {
    if (!cap) continue
    const contributors = r.players.filter((p) => p.paid >= cap)
    const amount = (cap - previous) * contributors.length
    previous = cap
    const eligible = contributors.filter(active)
    if (contributors.length === 1 || !eligible.length) {
      for (const p of contributors) p.stack += amount / contributors.length
      continue
    }
    const top = Math.max(...eligible.map((p) => scores[r.players.indexOf(p)]))
    const winners = eligible.filter((p) => scores[r.players.indexOf(p)] === top)
    // Award odd chips clockwise from the button.
    const order = r.players
      .slice(r.dealer + 1)
      .concat(r.players.slice(0, r.dealer + 1))
      .filter((p) => winners.includes(p))
    order.forEach((p, i) => {
      const share = Math.floor(amount / order.length) + Number(i < amount % order.length)
      p.stack += share
      p.won += share
    })
  }
  for (const [i, p] of r.players.entries()) {
    if (active(p)) p.status = r.reveal ? ranking(scores[i]) : "Uncontested"
    if (p.won) p.wins = (p.wins || 0) + 1
  }
  r.recap = {
    number: r.number,
    game: r.game,
    rows: r.players
      .flatMap((p, i) => (active(p) ? [{ name: p.name, won: p.won, ...hands[i] }] : []))
      .sort((a, b) => b.value - a.value),
  }
  r.result = r.players
    .filter((p) => p.won)
    .map((p) => p.name + " wins " + p.won + " · " + p.status)
    .join("  /  ")
  log(r, r.result)
  r.turn = -1
  r.deadline = 0
  r.phase = r.reveal ? "Showdown" : "Hand over"
  removeLeft(r)
}

function removeLeft(r: Room) {
  const host = r.players[r.host]
  r.dealer -= r.players.filter((p, i) => i <= r.dealer && p.left).length
  r.players = r.players.filter((p) => !p.left)
  r.host = Math.max(0, r.players.indexOf(host))
}

// Keep a disconnected player's chips and seat during a short interruption.
// Only a live player can take the deal button. Spectators never participate.
export function refreshSeats(r: Room, now: number) {
  if (r.turn >= 0) return false
  let changed = false
  for (let i = r.players.length - 1; i >= 0; i--) {
    if (now - r.players[i].seen > 90000) {
      leave(r, i)
      changed = true
    }
  }
  if (r.players.length && now - r.players[r.host].seen > awayAfter) {
    const replacement = next(r, r.host, (p) => now - p.seen <= awayAfter)
    if (replacement >= 0) {
      r.host = replacement
      changed = true
    }
  }
  return changed
}

export function leave(r: Room, i: number) {
  const p = r.players[i]
  p.left = true
  if (i === r.host) r.host = next(r, i, (q) => !q.left)
  if (r.turn < 0) {
    removeLeft(r)
    return
  }
  if (active(p) && p.stack > 0) {
    p.folded = true
    p.status = "Left"
    log(r, p.name + " left and folded")
  }
  const live = r.players.filter(active)
  if (r.turn === i || live.length === 1) advance(r, i)
  else if (r.phase !== "Draw" && live.filter((q) => q.stack > 0).length <= 1) {
    // A departure can leave nobody to bet against. Keep the current player's
    // original clock if they still need to match an all-in.
    const price = Math.max(...live.map((q) => q.bet))
    if (r.players[r.turn].bet >= price) advance(r, i)
    else if (r.price !== price) {
      r.price = price
      r.serial++
    }
  }
}

function advance(r: Room, after: number) {
  r.serial++
  while (true) {
    const live = r.players.filter(active)
    if (live.length <= 1) return settle(r)
    const drawing = r.phase === "Draw"
    const multiple = live.filter((p) => p.stack > 0).length > 1
    if (!multiple) r.price = Math.max(...live.map((p) => p.bet))
    const turn = next(
      r,
      after,
      (p) =>
        active(p) &&
        (drawing
          ? p.actedAt < 0 && !p.left
          : p.stack > 0 && (p.bet < r.price || (multiple && p.actedAt < 0))),
    )
    if (turn >= 0) {
      r.turn = turn
      r.deadline = Date.now() + turnMs
      return
    }
    if (r.phase === "Final bet" || r.phase === "River") return settle(r)
    if (r.game === "draw") r.phase = drawing ? "Final bet" : "Draw"
    else {
      r.board.push(...r.deck.splice(0, r.board.length ? 1 : 3))
      r.phase = ["Flop", "Turn", "River"][r.board.length - 3]
    }
    log(r, r.phase)
    for (const p of live) {
      p.bet = 0
      p.actedAt = -1
      p.status = p.stack ? "" : "All in"
    }
    r.price = 0
    r.raise = blind
    after = r.dealer
  }
}

export type Move = { kind: "fold" | "call" | "raise" | "draw"; total?: number; discard?: number[] }
export function options(r: Room | View) {
  const p = r.players[r.turn]
  const max = p.bet + p.stack
  return {
    cost: Math.min(p.stack, r.price - p.bet),
    min: Math.min(max, r.price + r.raise),
    max,
    canRaise:
      max > r.price &&
      (p.actedAt < 0 || r.price - p.actedAt >= r.raise) &&
      r.players.some((q) => q !== p && !q.folded && q.hand.length && q.stack > 0),
  }
}
export function act(r: Room, i: number, move: Move) {
  check(i === r.turn && i >= 0, "It’s not your turn.")
  const p = r.players[i]
  if (r.phase === "Draw") {
    const discards = move.discard || []
    check(
      move.kind === "draw" &&
        discards.length <= 3 &&
        new Set(discards).size === discards.length &&
        discards.every((x) => Number.isInteger(x) && x >= 0 && x < 5),
      "Choose up to three cards.",
    )
    for (const x of discards) p.hand[x] = r.deck.shift()!
    p.status = discards.length ? "Draws " + discards.length : "Stands pat"
  } else if (move.kind === "fold") {
    p.folded = true
    p.status = "Folds"
  } else if (move.kind === "call") {
    const { cost } = options(r)
    pay(p, r.price)
    p.status = !cost ? "Checks" : p.stack ? "Calls " + cost : "All in · " + p.bet
  } else {
    const { canRaise, min, max } = options(r)
    const total = move.total ?? 0
    check(
      move.kind === "raise" && canRaise && Number.isInteger(total) && total >= min && total <= max,
      "Choose a legal raise.",
    )
    const opening = r.price === 0
    pay(p, total)
    r.raise = Math.max(r.raise, total - r.price)
    r.price = total
    p.status = (!p.stack ? "All in · " : opening ? "Bets " : "Raises to ") + total
  }
  p.actedAt = r.price
  log(r, p.name + " " + p.status.toLowerCase())
  advance(r, i)
}
export function timeout(r: Room) {
  act(r, r.turn, { kind: r.phase === "Draw" ? "draw" : options(r).cost ? "fold" : "call" })
}

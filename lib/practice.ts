import { best, blind, options, score, type Move, type View } from "./poker.ts"

// Each practice seat gets a different starting range, betting frequency and bet size.
export const regulars = [
  { name: "Juno", entry: 0.59, attack: 0.59, bluff: 0.055, size: 0.62, caution: 0.05 },
  { name: "Milo", entry: 0.5, attack: 0.83, bluff: 0.29, size: 0.79, caution: 0.01 },
  { name: "Pip", entry: 0.43, attack: 0.42, bluff: 0.035, size: 0.43, caution: -0.04 },
]
export type Decision = { move: Move; reason: string }
export type Read = { faced: number; folded: number }
const rank = (c: number) => (c % 13) + 2
const suit = (c: number) => Math.floor(c / 13)
const descending = (a: number, b: number) => b - a
const category = (v: number) => Math.floor(v / 15 ** 5)

// Strength scores are for selecting an opening range, not win probabilities.
function holdem([a, b]: number[]) {
  const [hi, lo] = [rank(a), rank(b)].sort(descending)
  if (hi === lo) return 0.54 + (hi - 2) * 0.038
  const gap = hi - lo
  return (
    0.031 * hi +
    0.021 * lo +
    (hi === 14 ? 0.078 : 0) +
    (hi >= 12 && lo >= 10 ? 0.055 : 0) +
    (suit(a) === suit(b) ? 0.097 : 0) +
    (gap === 1 ? 0.066 : gap === 2 ? 0.035 : gap >= 5 && hi < 14 ? -0.06 : 0)
  )
}

function omaha(hand: number[]) {
  const ranks = hand.map(rank).sort(descending)
  let strength = ranks.reduce((sum, n) => sum + n, 0) / 94
  for (const n of new Set(ranks)) {
    const count = ranks.filter((x) => x === n).length
    if (count === 2) strength += n === 14 ? 0.39 : n / 88
    if (count > 2) strength -= 0.27
  }
  for (const s of new Set(hand.map(suit))) {
    const suited = hand.filter((c) => suit(c) === s)
    if (suited.length >= 2) strength += suited.some((c) => rank(c) === 14) ? 0.13 : 0.074
    if (suited.length > 2) strength -= 0.06 * (suited.length - 2)
  }
  // Connected ranks can make several straights using exactly two hole cards.
  for (let i = 1; i < 4; i++) {
    const gap = ranks[i - 1] - ranks[i]
    strength += gap === 1 ? 0.076 : gap === 2 ? 0.032 : 0
  }
  return strength
}

export function drawPlan(hand: number[]) {
  const value = score(hand)
  const type = category(value)
  const high = Math.floor(value / 15 ** 4) % 15
  const indices = hand.map((_, i) => i)
  const singles = indices.filter((i) => !hand.some((c, j) => i !== j && rank(c) === rank(hand[i])))
  if (type >= 4) return { discard: [], strength: 1, reason: "I already had a straight or better." }
  let flush = -1,
    straight = -1
  for (const i of indices) {
    const kept = hand.filter((_, j) => i !== j)
    const suited = kept.every((c) => suit(c) === suit(kept[0]))
    const ranks = kept.map(rank).sort(descending)
    const open = ranks[0] < 14 && ranks[0] - ranks[3] === 3 && new Set(ranks).size === 4
    if (suited && open)
      return {
        discard: [i],
        strength: 0.7,
        reason: "I had a shot at a straight and a flush with one card.",
      }
    if (suited) flush = i
    if (open) straight = i
  }
  if (type >= 1) {
    const strength = type === 3 ? 0.96 : type === 2 ? 0.82 + high / 200 : 0.38 + high * 0.027
    return { discard: singles, strength, reason: "I kept the matching ranks and traded the rest." }
  }
  if (flush >= 0)
    return {
      discard: [flush],
      strength: 0.58,
      reason: "Four to a flush. I only needed one more of that suit.",
    }
  if (straight >= 0)
    return { discard: [straight], strength: 0.53, reason: "I could finish a straight at either end." }
  const discard = indices.sort((a, b) => rank(hand[a]) - rank(hand[b])).slice(0, 3)
  return {
    discard,
    strength: high === 14 ? 0.37 : 0.22,
    reason: "I kept my two highest cards and went looking for a pair.",
  }
}

// Sample only unknown cards. Never read a live deck or another player's hand.
// Draw opponents also exchange cards before the final betting round.
function equity(r: View, opponents: number, random: () => number) {
  const hand = r.players[r.me].hand
  const draw = r.game === "draw"
  const pool = Array.from({ length: 52 }, (_, i) => i).filter(
    (c) => !hand.includes(c) && !r.board.includes(c),
  )
  const trials = r.game === "omaha" ? 60 : 96
  const done = draw || r.board.length === 5
  const fixed = done ? best(hand, r.board) : 0
  let share = 0
  let alwaysSplit = done && !draw
  for (let trial = 0; trial < trials; trial++) {
    let remaining = pool.length
    function pick() {
      const i = Math.floor(random() * remaining)
      const c = pool[i]
      pool[i] = pool[--remaining]
      pool[remaining] = c
      return c
    }
    const board = r.board.slice()
    if (!draw) while (board.length < 5) board.push(pick())
    const mine = done ? fixed : best(hand, board)
    let winners = 1
    for (let j = 0; j < opponents; j++) {
      const other = Array.from({ length: hand.length }, pick)
      if (draw) for (const i of drawPlan(other).discard) other[i] = pick()
      const rival = best(other, board)
      if (rival > mine) {
        winners = 0
        break
      }
      if (rival === mine) winners++
    }
    if (winners) share += 1 / winners
    if (winners !== opponents + 1) alwaysSplit = false
  }
  return { chance: share / trials, alwaysSplit }
}

export function decide(r: View, style: number, random = Math.random, read?: Read): Decision {
  if (r.turn !== r.me || r.me < 0) throw new Error("Practice needs the acting player's view.")
  const bot = regulars[style]
  const voice = (juno: string, milo: string, pip: string) => [juno, milo, pip][style]
  const me = r.players[r.me]
  if (r.phase === "Draw") {
    const plan = drawPlan(me.hand)
    return { move: { kind: "draw", discard: plan.discard }, reason: plan.reason }
  }
  const { cost, min, max, canRaise } = options(r)
  const rivals = r.players.filter((p) => p !== me && !p.folded && p.hand.length)
  const pot = r.players.reduce((sum, p) => sum + Math.min(p.paid, me.paid + cost), 0)
  const odds = cost / (pot + cost)
  const first = r.phase === "Pre-flop" || r.phase === "First bet"
  const late = r.me === r.dealer || (!first && rivals.every((p) => p.actedAt >= 0 || !p.stack))
  const cheap = first && r.price === blind
  const raise = (reason: string): Decision => {
    const fraction = bot.size + (random() - 0.5) * 0.28
    const target = r.price + Math.round(((pot + cost) * fraction) / 5) * 5
    const effective = Math.max(...rivals.map((p) => p.bet + p.stack))
    const total = Math.min(max, Math.max(min, Math.min(target, effective)))
    return { move: { kind: "raise", total }, reason }
  }
  const call = (reason: string): Decision => ({ move: { kind: "call" }, reason })
  const fold = (reason: string): Decision => ({ move: { kind: "fold" }, reason })

  if (first) {
    const strength =
      r.game === "holdem"
        ? holdem(me.hand)
        : r.game === "omaha"
          ? omaha(me.hand)
          : drawPlan(me.hand).strength
    const pressure = cheap ? 0 : Math.min(0.35, 0.085 * Math.log2(r.price / blind))
    const needed = bot.entry + pressure - (late ? 0.065 : 0) - (cost <= 10 ? 0.065 : 0)
    const [hi, lo] = me.hand.map(rank).sort(descending)
    const premium =
      r.game === "holdem"
        ? (hi === lo && hi >= 11) || (hi === 14 && lo === 13)
        : r.game === "draw"
          ? strength >= 0.96
          : strength >= 0.88
    // Suited connectors play well with chips behind, but lose that edge against a shove.
    const speculative = !premium && r.game === "holdem" && hi !== lo && r.price >= blind * 12
    const playable = premium || strength + (random() - 0.5) * 0.09 >= needed + (speculative ? 0.16 : 0)
    const reraise = me.actedAt >= 0 || r.price >= blind * 6
    if (
      canRaise &&
      playable &&
      ((premium && (!reraise || random() < bot.attack * 0.55)) ||
        (!reraise && strength > needed + 0.08 && random() < bot.attack * (cheap ? 0.86 : 0.32)))
    ) {
      return raise(
        premium
          ? voice(
              "I waited for a start like this. Time to build the pot.",
              "This time I had the cards to back it up.",
              "Even I know when to stop fishing and start betting.",
            )
          : late
            ? "I had position and a hand I liked."
            : "I wanted fewer players coming along.",
      )
    }
    if (cost && !playable && odds > 0.11)
      return fold(
        cheap
          ? voice(
              "I’ve folded better. I can wait.",
              "Even a good bluff needs a little help. I had none.",
              "I like a long shot, but that was a stretch.",
            )
          : "That raise priced me out.",
      )
    return call(
      !cost
        ? "A free look at the next round? Absolutely."
        : late && rivals.some((p) => p.actedAt >= 0)
          ? "I could see what the others did before committing."
          : voice(
              "Good enough to play, too thin to raise.",
              "I kept it small. There’s time to put the pressure on later.",
              "Just " + cost + " to stay in? I wanted to see the next cards.",
            ),
    )
  }

  const { chance, alwaysSplit } = equity(r, rivals.length, random)
  if (alwaysSplit) return call("The board looked like a split pot. No reason to fold.")
  const fairShare = 1 / (rivals.length + 1)
  // Random hands tend to be weaker than the hands people bet, especially
  // against a large raise. Keep an extra margin before paying to see more.
  const pressure = cost / Math.max(pot, 1)
  const margin = 0.055 + bot.caution + pressure * 0.22 + (me.actedAt >= 0 ? 0.07 : 0)
  const strong = chance > fairShare + 0.15 + bot.caution
  const big = chance >= 0.86
  if (
    canRaise &&
    ((big && (me.actedAt < 0 || chance > 0.96 || random() < bot.attack * 0.45)) ||
      (strong && random() < bot.attack * (cost ? 0.56 : 1)))
  )
    return raise(
      big ? "I wanted a call. I felt way ahead." : "I thought a weaker hand might still call.",
    )
  if (cost) {
    if (chance < odds + margin && chance < 0.66)
      return fold("The price was too high for my chances of winning.")
    return call(
      "I needed to win about " + Math.ceil(odds * 100) + "% of the time to call. I liked my chances.",
    )
  }
  // Only try to steal pots that can actually be won by making everyone fold.
  const headsUp = rivals.length === 1
  const tendency =
    headsUp && rivals[0] === r.players[0] && read && read.faced >= 4
      ? Math.max(0.35, Math.min(1.65, (read.folded / read.faced) * 2))
      : 1
  const bluff = bot.bluff * (late ? 1.4 : 0.55) * (headsUp ? 1 : 0.36) * tendency
  if (canRaise && !strong && rivals.every((p) => p.stack > 0) && random() < bluff)
    return raise(
      late ? "Nobody bet. I thought I could take it right there." : "I was hoping everyone would fold.",
    )
  return call(
    strong
      ? late
        ? "I could take this to the next step without risking more."
        : "I checked to give someone else a chance to bet."
      : voice(
          "I didn’t see enough value in betting.",
          "I thought about bluffing. This one wasn’t worth the risk.",
          "I liked the price of checking. Free!",
        ),
  )
}

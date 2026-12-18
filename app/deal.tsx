import { useLayoutEffect, useRef, useState } from "react"
import { dealSequence, type View } from "../lib/poker"

type Props = {
  room: View
  now: number
  finish: (started: number) => void
}

// Mount once per new deal. Polls update the clock, never restart the cards.
export function DealAnimation({ room, now, finish }: Props) {
  const layer = useRef<HTMLDivElement>(null)
  const { dealtSeats, dealer, game, dealtAt, me } = room
  const [elapsed] = useState(() => Math.max(0, now - dealtAt))
  useLayoutEffect(() => {
    const surface = layer.current!
    const table = surface.parentElement!
    const { cards, duration } = dealSequence(dealtSeats, dealer, game)
    const remaining = Math.max(0, duration - elapsed)
    const timeout = window.setTimeout(() => finish(dealtAt), remaining)
    const animations: Animation[] = []
    const cleanup = () => {
      clearTimeout(timeout)
      for (const animation of animations) animation.cancel()
      surface.replaceChildren()
    }
    const button = table.querySelector(".dealer")
    if (
      !button ||
      !surface.animate ||
      document.hidden ||
      remaining < 600 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return cleanup

    // Use the actual positions so the same sequence works for a shared screen,
    // rotated player views, and the two rows of seats on a phone.
    const bounds = surface.getBoundingClientRect()
    const center = (element: Element) => {
      const b = element.getBoundingClientRect()
      return {
        x: b.left - bounds.left + b.width / 2,
        y: b.top - bounds.top + b.height / 2,
        width: b.width,
        height: b.height,
      }
    }
    const origin = center(button.parentElement!)
    const oval = table.querySelector(".oval")!
    const middle = center(oval)
    const side =
      getComputedStyle(oval).display !== "grid" && Math.abs(origin.x - middle.x) > middle.width * 0.31
    const from = side
      ? { x: origin.x + Math.sign(middle.x - origin.x) * (origin.width / 2 + 43), y: origin.y }
      : {
          x: Math.max(37, Math.min(bounds.width - 37, center(button).x)),
          y: origin.y + Math.sign(middle.y - origin.y) * (origin.height / 2 + 26),
        }
    const seats = Array.from({ length: dealtSeats }, (_, seat) => {
      const selector = seat === me ? ".myhand .card" : '[data-seat="' + seat + '"] .backs i'
      return table.querySelectorAll(selector)
    })
    const targets = cards.map(({ seat, round, start }) => {
      const target = seats[seat][round]
      return target && { target, start, faceUp: seat === me, to: center(target) }
    })
    // A late network poll condenses the entire pass instead of skipping seats.
    const pace = remaining / duration
    function back() {
      const el = document.createElement("i")
      el.className = "flight"
      el.style.left = from.x + "px"
      el.style.top = from.y + "px"
      surface.appendChild(el)
      return el
    }
    for (const sign of [-1, 1]) {
      const pack = back()
      pack.classList.add("packet")
      animations.push(
        pack.animate(
          [
            { transform: "rotate(-5deg)" },
            { transform: "translateX(" + sign * 16 + "px) rotate(" + sign * 13 + "deg)", offset: 0.075 },
            { transform: "rotate(-5deg)", offset: 0.15 },
            { opacity: 1, offset: 0.78 },
            { opacity: 0 },
          ],
          { duration: remaining, fill: "both" },
        ),
      )
    }
    for (const dest of targets) {
      if (!dest) continue
      const { target, start, to, faceUp } = dest
      const dx = to.x - from.x,
        dy = to.y - from.y
      const delay = start * pace
      const flight = back()
      const tilt = dx > 0 ? 12 : -12
      const endScale = to.width / 28
      animations.push(
        flight.animate(
          [
            { opacity: 0, transform: "rotate(-5deg)" },
            { opacity: 1, offset: 0.06 },
            {
              transform: "translate(" + dx * 0.65 + "px," + (dy * 0.65 - 17) + "px) rotate(" + tilt + "deg)",
              offset: 0.55,
            },
            { opacity: 1, offset: 0.93 },
            {
              opacity: 0,
              transform:
                "translate(" +
                dx +
                "px," +
                dy +
                "px) rotate(0) scale(" +
                endScale +
                ") rotateY(" +
                (faceUp ? 84 : 0) +
                "deg)",
            },
          ],
          { delay, duration: 340 * pace, easing: "cubic-bezier(.25,.55,.38,1)", fill: "both" },
        ),
      )
      animations.push(
        target.animate(
          faceUp
            ? [
                { opacity: 0, transform: "perspective(320px) rotateY(-84deg)" },
                { opacity: 1, transform: "perspective(320px) rotateY(0)" },
              ]
            : [{ opacity: 0 }, { opacity: 1 }],
          {
            delay: delay + 295 * pace,
            duration: (faceUp ? 190 : 55) * pace,
            fill: "backwards",
            easing: "ease-out",
          },
        ),
      )
    }
    return cleanup
  }, [dealtSeats, dealer, game, elapsed, dealtAt, me, finish])
  return <div ref={layer} className="dealLayer" aria-hidden="true" />
}

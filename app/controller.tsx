import { useEffect, useState } from "react"
import { Gamepad2 } from "lucide-react"

function controls() {
  const root = document.querySelector("dialog[open]") || document
  return Array.from(
    root.querySelectorAll<HTMLElement>("button:enabled, input:enabled, select:enabled"),
  ).filter((e) => e.getClientRects().length)
}

function focus(el?: HTMLElement) {
  el?.focus({ preventScroll: true })
  el?.scrollIntoView({ block: "nearest", inline: "nearest" })
}
// Use the native setter so React sees the value change on the input event.
function writeInput(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}
function navigate(dx: number, dy: number) {
  const targets = controls()
  const current = document.activeElement as HTMLElement
  if (!targets.includes(current)) return focus(targets.find((t) => t.matches(".gold")) || targets[0])
  const from = current.getBoundingClientRect()
  let nearest: HTMLElement | undefined
  let distance = Infinity
  for (const t of targets) {
    const to = t.getBoundingClientRect()
    const x = to.left + to.width / 2 - from.left - from.width / 2
    const y = to.top + to.height / 2 - from.top - from.height / 2
    const forward = dx * x + dy * y
    if (forward < 5) continue
    const side = Math.abs(dx * y - dy * x)
    const score = forward + side * 2.5
    if (score < distance) {
      distance = score
      nearest = t
    }
  }
  focus(nearest)
}
export function Controller() {
  const [active, setActive] = useState(false)
  const [field, setField] = useState<HTMLInputElement | null>(null)
  const [text, setText] = useState("")
  const [editing, setEditing] = useState(false)
  function finish(save: boolean) {
    if (field && save) writeInput(field, text)
    setField(null)
    requestAnimationFrame(() => focus(field || undefined))
  }
  useEffect(() => {
    if (field) focus(document.querySelector<HTMLElement>(".keys button") || undefined)
  }, [field])
  useEffect(() => {
    if (!navigator.getGamepads) return
    let frame = 0,
      held = "",
      repeat = 0
    function tick(now: number) {
      frame = requestAnimationFrame(tick)
      if (document.hidden) return
      const pad = Array.from(navigator.getGamepads()).find(
        (p) => p?.connected && p.mapping === "standard",
      )
      if (!pad) {
        held = ""
        if (document.body.classList.contains("pad")) {
          document.body.classList.remove("pad")
          setActive(false)
        }
        return
      }
      const down = (index: number) => pad.buttons[index]?.pressed
      const [x, y, , scroll] = pad.axes
      if (Math.abs(scroll) > 0.45)
        (document.querySelector("dialog[open]") || window).scrollBy(0, scroll * 10)
      const key = down(0)
        ? "a"
        : down(1)
          ? "b"
          : down(4)
            ? "prev"
            : down(5)
              ? "next"
              : down(12) || y < -0.6
                ? "up"
                : down(13) || y > 0.6
                  ? "down"
                  : down(14) || x < -0.6
                    ? "left"
                    : down(15) || x > 0.6
                      ? "right"
                      : ""
      if (!key) {
        held = ""
        return
      }
      if (held === key && (key === "a" || key === "b" || now < repeat)) return
      repeat = now + (held === key ? 145 : 390)
      held = key
      document.body.classList.add("pad")
      setActive(true)
      const el = document.activeElement as HTMLElement
      const dialog = document.querySelector("dialog[open]")
      const edit =
        el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && el.type === "number")
      if (key === "b") {
        if (dialog?.querySelector(".keys")) dialog.querySelector<HTMLElement>("[data-cancel]")?.click()
        else if (edit && el.dataset.adjust) {
          delete el.dataset.adjust
          setEditing(false)
        } else {
          // Always dismiss the foremost UI before offering to leave the table.
          const back = dialog
            ? dialog.querySelector<HTMLElement>('[aria-label="Close"]')
            : document.querySelector<HTMLElement>('[aria-label="Cancel raise"]') ??
              document.querySelector<HTMLElement>('[aria-label="Leave table"]')
          back?.click()
        }
        return
      }
      const targets = controls()
      if (!targets.includes(el)) {
        setEditing(false)
        navigate(0, 1)
        return
      }
      if (key === "prev" || key === "next") {
        delete el.dataset.adjust
        setEditing(false)
        focus(
          targets[(targets.indexOf(el) + (key === "prev" ? -1 : 1) + targets.length) % targets.length],
        )
        return
      }
      if (key === "a") {
        if (edit) {
          if (el.dataset.adjust) delete el.dataset.adjust
          else el.dataset.adjust = "true"
          setEditing(!!el.dataset.adjust)
        } else if (el instanceof HTMLInputElement) {
          setText(el.value)
          setField(el)
        } else el.click()
        return
      }
      if (edit && el.dataset.adjust) {
        const delta = key === "left" || key === "down" ? -1 : 1
        if (el instanceof HTMLSelectElement) {
          const enabled = Array.from(el.options).filter((option) => !option.disabled)
          if (enabled.length < 2) return
          const current = enabled.indexOf(el.options[el.selectedIndex])
          el.selectedIndex = enabled[(current + delta + enabled.length) % enabled.length].index
          el.dispatchEvent(new Event("change", { bubbles: true }))
        } else {
          const value = Math.max(
            +el.min,
            Math.min(+el.max, +el.value + delta * (key === "up" || key === "down" ? 100 : 10)),
          )
          writeInput(el, String(value))
        }
      } else
        navigate(
          Number(key === "right") - Number(key === "left"),
          Number(key === "down") - Number(key === "up"),
        )
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      document.body.classList.remove("pad")
    }
  }, [])
  return (
    <>
      {active && (
        <div className="padhelp">
          <Gamepad2 />
          {editing ? "D-pad adjust · A done" : "D-pad move · A select"} · B back · R scroll
        </div>
      )}
      {field && (
        <dialog
          className="keyboard"
          ref={(d) => {
            if (d && !d.open) d.showModal()
          }}
          onCancel={() => finish(false)}
        >
          <div className="sheet">
            <h2>{field.name === "code" ? "Table code" : "Display name"}</h2>
            <output>{text || "…"}</output>
            <div className="keys">
              {"ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").map((c) => (
                <button key={c} onClick={() => setText((text + c).slice(0, field.maxLength))}>
                  {c}
                </button>
              ))}
            </div>
            <div className="actions">
              <button data-cancel onClick={() => finish(false)}>
                Back
              </button>
              <button onClick={() => setText(text.slice(0, -1))}>Delete</button>
              <button className="gold" onClick={() => finish(true)}>
                Done
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  )
}

// Printed faces and edge marks share the same four inks throughout the lobby.
const ink = "#142e2a",
  red = "#c74231",
  ivory = "#fff8e3",
  gold = "#efb745"
const spade =
  "M0 -63 C-20 -34 -60 -14 -60 15 C-60 47 -24 53 -7 29 Q-10 49 -24 59 L24 59 Q10 49 7 29 C24 53 60 47 60 15 C60 -14 20 -34 0 -63Z"
const heart = "M0 57C-14 36 -60 7 -60 -22 C-60 -59 -17 -69 0 -37 C17 -69 60 -59 60 -22 C60 7 14 36 0 57Z"
const star = "M0 -16Q2 -2 12 0Q2 2 0 16Q-2 2 -12 0Q-2 -2 0 -16Z"

function Ace({ black = false }: { black?: boolean }) {
  const color = black ? ink : red
  const pip = black ? spade : heart
  return (
    <g>
      <rect
        x="-96"
        y="-134"
        width="192"
        height="268"
        rx="14"
        fill="#04241d"
        opacity=".48"
        transform="translate(-7 10)"
      />
      <rect x="-96" y="-131" width="192" height="268" rx="14" fill="#ccaf7f" stroke={ink} strokeWidth="3" />
      <rect x="-96" y="-135" width="192" height="268" rx="14" fill={ivory} stroke={ink} strokeWidth="2.6" />
      <rect x="-89" y="-128" width="178" height="254" rx="9" stroke={color} opacity=".54" fill="none" />
      {[0, 180].map((deg) => (
        <g key={deg} transform={"rotate(" + deg + ")"} fill={color}>
          <path
            transform="translate(-70 -115)"
            fillRule="evenodd"
            d="M-15 28h4L-2 0h5l10 28h3v3H1v-3h4l-2-7h-10l-2 7h4v3h-10ZM-6 18h8l-4-12Z"
          />
          <path d={pip} transform="translate(-70 -69) scale(.177)" />
        </g>
      ))}
      <path d={pip} fill={color} />
      {black && (
        <g fill="none" stroke={ivory} strokeWidth="1.6">
          <path d={spade} transform="scale(.88)" />
          {[-1, 1].map((side) => (
            <g key={side} transform={"scale(" + side + " 1)"}>
              <path d="M1 46C1 5 39 -9 39 13C39 29 21 27 25 16C27 12 32 14 31 18M0 32Q47 -21 46 19M2 9Q3 -7 18 -19Q21 -5 2 9ZM0 -35L0 12" />
              <path d="M2 -7Q0 -21 10 -32Q12 -19 2 -7ZM4 47L12 47L7 40Z" fill={ivory} />
              <circle cx="18" cy="1" r="2" fill={ivory} />
              <path d="M2 25Q19 -2 32 -1M3 35Q11 15 21 10M11 33L15 24L19 29Z" />
            </g>
          ))}
          <path d="M0 -48L4 -41L0 -34L-4 -41Z" fill={gold} stroke="none" />
          <path
            d="M-19 -88L-10 -80L0 -91L10 -80L19 -88L14 -74H-14ZM-14 -70H14"
            stroke={ink}
            strokeWidth="2.4"
            fill={gold}
          />
          <path d="M-41 81Q-21 72 -8 81M41 81Q21 72 8 81M-29 85L-15 83M29 85L15 83" stroke={ink} />
          <path transform="translate(0 81) scale(.47)" fill={ink} d={star} />
        </g>
      )}
    </g>
  )
}

function Chip({ color, count, x, y }: { color: string; count: number; x: number; y: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <ellipse rx="65" ry="29" cx="-7" cy="7" fill="#02201a" opacity=".6" />
      {Array.from({ length: count }, (_, i) => (
        <g key={i} transform={"translate(" + (i % 3 === 1 ? 1 : -1) + " " + -11 * i + ")"}>
          <path d="M-56 -12V0A56 24 0 0 0 56 0V-12Z" fill={color} stroke="#102823" strokeWidth="2" />
          <path
            d={i % 2 ? "M-52 -4V7M-14 11V22M33 7V18" : "M-33 7V18M14 11V22M52 -4V7"}
            stroke={ivory}
            strokeWidth="10"
          />
          <path d="M-56 -12V0A56 24 0 0 0 56 0V-12Z" fill="#28170d" opacity=".2" />
          <g transform="translate(0 -12) scale(1 .43)">
            <circle r="56" fill={color} stroke="#102823" strokeWidth="2.5" />
            <circle
              r="47.5"
              fill="none"
              stroke={ivory}
              strokeWidth="15"
              strokeDasharray="12 25.3"
              strokeDashoffset={i % 2 ? 30 : 15}
            />
            {i === count - 1 && (
              <>
                <circle r="38" stroke={ivory} fill="none" strokeWidth="2" />
                <circle r="32" stroke={ivory} fill="none" strokeDasharray="3 3" />
                <path d={spade} fill={ivory} transform="scale(.36)" />
              </>
            )}
          </g>
        </g>
      ))}
    </g>
  )
}

export function HouseArt() {
  return (
    <svg className="houseArt" viewBox="0 0 575 360" aria-hidden="true">
      <g fill="none" stroke="#dbbb79" opacity=".38">
        {Array.from({ length: 19 }, (_, i) => (
          <ellipse
            key={i}
            cx="290"
            cy="196"
            rx={197 + i * 5.2}
            ry={126 + i * 1.5}
            transform={"rotate(" + (-23 + i * 0.7) + " 290 196)"}
          />
        ))}
      </g>
      <g fill={gold}>
        <path d={star} transform="translate(87 84) scale(1.25)" />
        <path d={star} transform="translate(65 103) scale(.52)" />
        <path d={star} transform="translate(496 116) scale(1.45)" />
        <path d={star} transform="translate(521 90) scale(.62)" />
        <path d={star} transform="translate(379 45) scale(.64)" />
        <circle cx="72" cy="62" r="2.6" />
        <circle cx="507" cy="154" r="3" />
      </g>
      <g transform="translate(210 188) rotate(-16)">
        <Ace />
      </g>
      <g transform="translate(333 174) rotate(12)">
        <Ace black />
      </g>
      <Chip color="#203e48" count={7} x={470} y={266} />
      <Chip color={red} count={4} x={410} y={296} />
      <Chip color={gold} count={2} x={488} y={316} />
      <Chip color={red} count={1} x={113} y={289} />
    </svg>
  )
}

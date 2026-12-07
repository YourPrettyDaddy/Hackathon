import Avatar from "./Avatar";

/*
 * Avatar frames. Each is drawn in a 120×120 box laid 1.5× larger than the avatar and centred
 * on it, so the avatar fills the circle of radius 40 around (60, 60). Ears, crowns and props sit
 * outside that circle; the ring is drawn over the avatar's edge. Keep every shape inside the
 * box (y ≥ 0): in the top bar the box's top edge is the top of the window.
 *
 * The look: a thick glossy ring (vertical gradient, dark outline, a light highlight along the
 * upper-left), shaded parts with the same outline colour, and a soft shadow from CSS.
 */

const Grad = ({ id, stops, radial }: { id: string; stops: string[]; radial?: boolean }) => {
  const s = stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />);
  return radial ? <radialGradient id={id} cx="0.35" cy="0.3" r="0.75">{s}</radialGradient> : <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{s}</linearGradient>;
};

/** The glossy ring every frame is built on. */
const Ring = ({ id, colors, line, width = 7 }: { id: string; colors: string[]; line: string; width?: number }) => (
  <>
    <defs><Grad id={id} stops={colors} /></defs>
    <circle cx="60" cy="60" r="44" fill="none" stroke={line} strokeWidth={width + 3} />
    <circle cx="60" cy="60" r="44" fill="none" stroke={`url(#${id})`} strokeWidth={width} />
    <path d="M17.2 44.4A45.5 45.5 0 0 1 56 14.7" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
  </>
);

/** Mirror children across the vertical centre line, for the right-hand ear, paw, foot… */
const Pair = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <g transform="matrix(-1 0 0 1 120 0)">{children}</g>
  </>
);
/** A small white gloss spot, for that rounded, shiny look. */
const Shine = ({ x, y, rx = 3.5, ry = 2, rot = -30 }: { x: number; y: number; rx?: number; ry?: number; rot?: number }) => (
  <ellipse cx={x} cy={y} rx={rx} ry={ry} transform={`rotate(${rot} ${x} ${y})`} fill="#fff" opacity="0.7" />
);
const Gem = ({ x, y, color, line, s = 1 }: { x: number; y: number; color: string; line: string; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <polygon points="0,-6 5,0 0,6 -5,0" fill={color} stroke={line} strokeWidth="1.2" strokeLinejoin="round" />
    <polygon points="0,-6 2,-1 -2,-1" fill="#fff" opacity="0.6" />
  </g>
);

const ART: Record<string, React.ReactNode> = {
  // ---------- Animals
  cat: (
    <>
      <defs>
        <Grad id="fr-cat" stops={["#ffffff", "#c7d2fe"]} />
        <Grad id="fr-bell" stops={["#fde68a", "#d97706"]} radial />
      </defs>
      <path d="M99 42C114 30 113 12 101 5" fill="none" stroke="#5b4bc4" strokeWidth="8" strokeLinecap="round" />
      <path d="M99 42C114 30 113 12 101 5" fill="none" stroke="url(#fr-cat)" strokeWidth="5" strokeLinecap="round" />
      <Pair>
        <polygon points="26,38 22,5 53,21" fill="url(#fr-cat)" stroke="#5b4bc4" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="31,31 28,15 45,22" fill="#f9a8d4" />
      </Pair>
      <Ring id="fr-cat-r" colors={["#ffffff", "#ddd6fe", "#a5b4fc"]} line="#5b4bc4" />
      <Pair>
        <ellipse cx="17" cy="66" rx="7.5" ry="6.5" fill="#f472b6" stroke="#9d174d" strokeWidth="1.6" />
        <circle cx="14" cy="64" r="1.6" fill="#fff" opacity="0.75" />
        <circle cx="18.5" cy="62.5" r="1.6" fill="#fff" opacity="0.75" />
        <circle cx="21" cy="66.5" r="1.6" fill="#fff" opacity="0.75" />
      </Pair>
      <path d="M38 100Q60 112 82 100" fill="none" stroke="#3b0764" strokeWidth="7" strokeLinecap="round" />
      <path d="M38 100Q60 112 82 100" fill="none" stroke="#8b5cf6" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="60" cy="110" r="6.5" fill="url(#fr-bell)" stroke="#92400e" strokeWidth="1.4" />
      <path d="M60 111v4" stroke="#92400e" strokeWidth="1.4" strokeLinecap="round" />
      <Shine x={57.5} y={107.5} rx={2} ry={1.2} />
    </>
  ),
  bear: (
    <>
      <defs><Grad id="fr-bear" stops={["#c08457", "#7c4a2d"]} radial /></defs>
      <Pair>
        <circle cx="30" cy="27" r="14" fill="url(#fr-bear)" stroke="#3f2414" strokeWidth="2.2" />
        <circle cx="30" cy="28" r="7.5" fill="#f5c9a0" />
        <Shine x={25} y={20} />
      </Pair>
      <Ring id="fr-bear-r" colors={["#d6a274", "#a0663f", "#6b3f24"]} line="#3f2414" />
      <Pair>
        <polygon points="60,106 45,97 45,115" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1.6" strokeLinejoin="round" />
        <Shine x={49} y={101} rx={2.5} ry={1.3} />
      </Pair>
      <circle cx="60" cy="106" r="4.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.6" />
    </>
  ),
  bunny: (
    <>
      <defs><Grad id="fr-bunny" stops={["#ffffff", "#fce7f3"]} /></defs>
      <Pair>
        <g transform="rotate(-12 46 20)">
          <ellipse cx="46" cy="18" rx="9" ry="16" fill="url(#fr-bunny)" stroke="#db2777" strokeWidth="2.2" />
          <ellipse cx="46" cy="20" rx="4" ry="11" fill="#f9a8d4" />
        </g>
      </Pair>
      <Ring id="fr-bunny-r" colors={["#fff1f6", "#fbcfe8", "#f472b6"]} line="#be185d" />
      <g transform="translate(79 13)">
        {[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-4" rx="3" ry="4.5" transform={`rotate(${a})`} fill="#fde047" stroke="#ca8a04" strokeWidth="0.8" />)}
        <circle r="2" fill="#f97316" />
      </g>
      <g transform="rotate(35 102 102)">
        <path d="M102 112 96 92h12Z" fill="#fb923c" stroke="#9a3412" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M98.5 98h5M99.5 104h4" stroke="#9a3412" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M102 92c-3-6-6-6-7-3M102 92c0-6 2-8 4-7M102 92c3-5 6-5 7-2" fill="none" stroke="#16a34a" strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </>
  ),
  fox: (
    <>
      <defs><Grad id="fr-fox" stops={["#fdba74", "#ea580c"]} /></defs>
      <Pair>
        <polygon points="24,40 20,4 54,20" fill="url(#fr-fox)" stroke="#7c2d12" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="30,32 27,14 46,22" fill="#fff7ed" />
        <polygon points="27,23 25,7 29,15" fill="#431407" />
      </Pair>
      <Ring id="fr-fox-r" colors={["#fed7aa", "#fb923c", "#c2410c"]} line="#7c2d12" />
      <Pair>
        <path d="M22 70 3 80 15 84 5 95 21 92 17 104 33 92Z" fill="#fff" stroke="#7c2d12" strokeWidth="1.8" strokeLinejoin="round" />
      </Pair>
    </>
  ),
  panda: (
    <>
      <defs>
        <Grad id="fr-panda" stops={["#4b5563", "#0b0f19"]} radial />
        <linearGradient id="fr-bamboo" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#86efac" /><stop offset="1" stopColor="#16a34a" /></linearGradient>
      </defs>
      <Pair>
        <circle cx="29" cy="27" r="13.5" fill="url(#fr-panda)" stroke="#000" strokeWidth="2" />
        <Shine x={24} y={21} />
      </Pair>
      <Ring id="fr-panda-r" colors={["#6b7280", "#1f2937", "#030712"]} line="#000" />
      <g transform="rotate(18 106 92)">
        <rect x="102" y="68" width="8" height="50" rx="3" fill="url(#fr-bamboo)" stroke="#14532d" strokeWidth="1.6" />
        <path d="M102 84h8M102 101h8" stroke="#14532d" strokeWidth="1.6" />
        <ellipse cx="96" cy="80" rx="8" ry="3" transform="rotate(-30 96 80)" fill="#4ade80" stroke="#14532d" strokeWidth="1.2" />
        <ellipse cx="116" cy="94" rx="8" ry="3" transform="rotate(25 116 94)" fill="#22c55e" stroke="#14532d" strokeWidth="1.2" />
      </g>
    </>
  ),
  frog: (
    <>
      <defs><Grad id="fr-frog" stops={["#86efac", "#16a34a"]} radial /></defs>
      <Pair>
        <path d="M33 92Q22 101 8 102Q11 107 18 105Q13 112 15 117Q22 112 25 107Q27 115 33 118Q33 107 38 99Z" fill="url(#fr-frog)" stroke="#14532d" strokeWidth="1.8" strokeLinejoin="round" />
      </Pair>
      <Ring id="fr-frog-r" colors={["#bbf7d0", "#4ade80", "#15803d"]} line="#14532d" />
      <Pair>
        <circle cx="37" cy="22" r="14" fill="url(#fr-frog)" stroke="#14532d" strokeWidth="2.2" />
        <circle cx="37" cy="21" r="8.5" fill="#fff" />
        <ellipse cx="38" cy="22" rx="4" ry="5" fill="#0f172a" />
        <circle cx="36" cy="19" r="1.8" fill="#fff" />
        <ellipse cx="20" cy="76" rx="4.5" ry="3" fill="#fb7185" opacity="0.75" />
      </Pair>
    </>
  ),

  // ---------- Cartoon
  crown: (
    <>
      <defs><Grad id="fr-gold" stops={["#fef3c7", "#fbbf24", "#b45309"]} /></defs>
      <Ring id="fr-crown-r" colors={["#fef3c7", "#f59e0b", "#92400e"]} line="#78350f" />
      <polygon points="36,28 32,7 47,18 60,4 73,18 88,7 84,28" fill="url(#fr-gold)" stroke="#78350f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M37 24h46" stroke="#78350f" strokeWidth="1.2" opacity="0.6" />
      <circle cx="32" cy="7" r="3" fill="#ef4444" stroke="#7f1d1d" strokeWidth="1" />
      <circle cx="60" cy="5" r="3.5" fill="#3b82f6" stroke="#1e3a8a" strokeWidth="1" />
      <circle cx="88" cy="7" r="3" fill="#10b981" stroke="#064e3b" strokeWidth="1" />
      <Gem x={60} y={20} color="#ef4444" line="#7f1d1d" s={0.8} />
      <Gem x={16} y={60} color="#a855f7" line="#4c1d95" />
      <Gem x={104} y={60} color="#a855f7" line="#4c1d95" />
      <Gem x={60} y={104} color="#3b82f6" line="#1e3a8a" />
    </>
  ),
  rainbow: (
    <>
      <circle cx="60" cy="60" r="48" fill="none" stroke="#334155" strokeWidth="13" />
      {["#8b5cf6", "#3b82f6", "#22c55e", "#facc15", "#f97316", "#ef4444"].map((c, i) => (
        <circle key={c} cx="60" cy="60" r={41.8 + i * 2.2} fill="none" stroke={c} strokeWidth="2.4" />
      ))}
      <path d="M14.6 42A49 49 0 0 1 54 11.4" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
      <Pair>
        <g fill="#fff" stroke="#94a3b8" strokeWidth="1.6">
          <circle cx="12" cy="100" r="8" />
          <circle cx="24" cy="94" r="10" />
          <circle cx="34" cy="104" r="9" />
          <circle cx="18" cy="108" r="8" />
        </g>
        <Shine x={21} y={90} rx={4} ry={2} />
      </Pair>
    </>
  ),
  flame: (
    <>
      <defs>
        <linearGradient id="fr-fire" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#dc2626" /><stop offset="0.55" stopColor="#f97316" /><stop offset="1" stopColor="#fde047" /></linearGradient>
      </defs>
      {[-90, -60, -30, 0, 30, 60, 90].map((a) => (
        <g key={a} transform={`rotate(${a} 60 60) translate(60 20)`}>
          <path d="M0 2C-9-4-6-12-1-18 0-13 3-12 4-15 8-8 8-2 0 2Z" fill="url(#fr-fire)" stroke="#7f1d1d" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M0 0C-3.5-3-2.5-7 0-10 2-7 3.5-3 0 0Z" fill="#fef08a" />
        </g>
      ))}
      <Ring id="fr-flame-r" colors={["#fde047", "#f97316", "#b91c1c"]} line="#7f1d1d" />
      {[[22, 104], [98, 106], [10, 82], [110, 80]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2" fill="#fb923c" />)}
    </>
  ),
  cloud: (
    <>
      <defs>
        <Grad id="fr-sun" stops={["#fef08a", "#f59e0b"]} radial />
        <Grad id="fr-puff" stops={["#ffffff", "#e0f2fe"]} />
      </defs>
      <Ring id="fr-cloud-r" colors={["#e0f2fe", "#7dd3fc", "#0284c7"]} line="#075985" />
      <path d="M101 2v4M115 8l-3 3M118 20h-4M87 8l3 3" stroke="#d97706" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="101" cy="19" r="9.5" fill="url(#fr-sun)" stroke="#b45309" strokeWidth="1.6" />
      <Pair>
        <g fill="url(#fr-puff)" stroke="#0369a1" strokeWidth="1.6">
          <circle cx="10" cy="100" r="8.5" />
          <circle cx="22" cy="92" r="11" />
          <circle cx="34" cy="102" r="10" />
          <circle cx="20" cy="108" r="8" />
        </g>
        <Shine x={19} y={88} rx={4} ry={2} />
      </Pair>
    </>
  ),
  robot: (
    <>
      <defs>
        <Grad id="fr-metal" stops={["#f1f5f9", "#94a3b8", "#475569"]} />
        <Grad id="fr-led" stops={["#fecaca", "#ef4444", "#7f1d1d"]} radial />
      </defs>
      <path d="M60 18V9" stroke="#334155" strokeWidth="5" strokeLinecap="round" />
      <path d="M60 18V9" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="60" cy="8" r="8" fill="#ef4444" opacity="0.25" />
      <circle cx="60" cy="8" r="5.5" fill="url(#fr-led)" stroke="#7f1d1d" strokeWidth="1.2" />
      <Pair>
        <circle cx="11" cy="60" r="9" fill="url(#fr-metal)" stroke="#334155" strokeWidth="1.8" />
        <circle cx="11" cy="60" r="4" fill="#22d3ee" stroke="#0e7490" strokeWidth="1" />
        <circle cx="10" cy="58.5" r="1.3" fill="#fff" />
      </Pair>
      <Ring id="fr-robot-r" colors={["#f8fafc", "#94a3b8", "#475569"]} line="#334155" width={8} />
      {[[29, 29], [91, 29], [29, 91], [91, 91]].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <circle cx={x} cy={y} r="3.2" fill="#64748b" stroke="#1e293b" strokeWidth="1" />
          <path d={`M${x - 1.8} ${y}h3.6`} stroke="#1e293b" strokeWidth="1" />
        </g>
      ))}
    </>
  ),
  party: (
    <>
      <defs><Grad id="fr-hat" stops={["#f9a8d4", "#db2777"]} /></defs>
      <Ring id="fr-party-r" colors={["#e9d5ff", "#c084fc", "#7e22ce"]} line="#581c87" />
      <circle cx="60" cy="60" r="44" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeDasharray="5 9" />
      <g transform="translate(0 12) rotate(22 86 20)">
        <polygon points="73,30 86,-3 99,30" fill="url(#fr-hat)" stroke="#831843" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M79 14l13 5M76 23l19 6" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="86" cy="-4" r="4.5" fill="#fde047" stroke="#a16207" strokeWidth="1.2" />
      </g>
      <path d="M8 40c6 2 4 8 10 9s5-6 10-4" fill="none" stroke="#22d3ee" strokeWidth="2.2" strokeLinecap="round" />
      {([[16, 24, "#22c55e", 20], [8, 66, "#f97316", -30], [112, 70, "#3b82f6", 40], [20, 106, "#eab308", 10], [100, 108, "#ec4899", -20], [40, 8, "#06b6d4", 35], [60, 114, "#a855f7", 70]] as const).map(([x, y, c, r]) => (
        <rect key={`${x}${y}`} x={x - 3.5} y={y - 1.8} width="7" height="3.6" rx="1" fill={c} stroke="#1e293b" strokeWidth="0.6" transform={`rotate(${r} ${x} ${y})`} />
      ))}
    </>
  ),
};

/** An avatar with the user's chosen frame drawn around it. */
export default function FramedAvatar({ user, frame, size = 34 }: { user: { username: string; avatar?: string | null }; frame?: string | null; size?: number }) {
  const art = frame ? ART[frame] : null;
  if (!art) return <Avatar user={user} size={size} />;
  return (
    <span className="framed" style={{ width: size, height: size }}>
      <Avatar user={user} size={size} />
      <svg className="frame-art" viewBox="0 0 120 120" aria-hidden="true">{art}</svg>
    </span>
  );
}

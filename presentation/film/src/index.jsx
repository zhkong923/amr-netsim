import React from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  interpolate,
  registerRoot,
  Sequence,
  Track,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/latin-500.css";
import D from "./data.json";

const mint = "#52edca",
  sky = "#8ebaff",
  warm = "#ff9864",
  white = "#f4f7f1",
  fog = "#abbfd1",
  dim = "#284359",
  ink = "#091622";
const mono = "IBM Plex Mono",
  sans = "Inter Variable";
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const clip = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const ramp = (t, a, b) => interpolate(t, [a, b], [0, 1], clip);
const ease = (t, a, b) =>
  interpolate(t, [a, b], [0, 1], { ...clip, easing: Easing.bezier(0.22, 0.85, 0.28, 1) });
const pct = (x) => (100 * x).toFixed(2) + "%";
function useTime() {
  const f = useCurrentFrame(),
    { fps } = useVideoConfig();
  return f / fps;
}
const T = ({
  x,
  y,
  size = 34,
  c = white,
  weight = 550,
  code = false,
  align = "start",
  children,
  ...rest
}) => (
  <text
    x={x}
    y={y}
    fill={c}
    fontSize={size}
    fontFamily={code ? mono : sans}
    fontWeight={code ? 500 : weight}
    letterSpacing={code ? 1 : -size * 0.025}
    textAnchor={align}
    {...rest}
  >
    {children}
  </text>
);
const Line = ({ x, y, X, Y, c = dim, w = 2, dash }) => (
  <line x1={x} y1={y} x2={X} y2={Y} stroke={c} strokeWidth={w} strokeDasharray={dash} />
);
function Rise({ at = 0, children }) {
  const k = ease(useTime(), at, at + 0.75);
  return (
    <g opacity={k} transform={`translate(0 ${28 * (1 - k)})`}>
      {children}
    </g>
  );
}
function Plate({ i, section, title, source, children }) {
  const t = useTime();
  return (
    <AbsoluteFill style={{ background: ink }}>
      <svg width="1920" height="1080" viewBox="0 0 1920 1080">
        <defs>
          <radialGradient id="back" cx=".72" cy=".42" r=".78">
            <stop stopColor="#112d40" />
            <stop offset="1" stopColor={ink} />
          </radialGradient>
          <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1.25" fill="#7299b0" opacity=".2" />
          </pattern>
        </defs>
        <rect width="1920" height="1080" fill="url(#back)" />
        <rect width="1920" height="1080" fill="url(#dots)" />
        <g transform="translate(106 75)">
          {[12, 24, 38, 24, 12].map((h, j) => (
            <rect key={j} x={j * 10} y={-h / 2} width="6" height={h} fill={mint} rx="3" />
          ))}
        </g>
        <T x={175} y={86} size={33} weight={730}>
          AMRNetSim
        </T>
        <T x={1810} y={85} size={26} code align="end" c={mint}>
          0{i} / 08 {section}
        </T>
        {title && (
          <Rise>
            <T x={104} y={220} size={73} weight={690}>
              {title}
            </T>
          </Rise>
        )}
        {children}
        <Line x={108} y={960} X={1812} Y={960} />
        <Line x={108} y={960} X={108 + 1704 * ease(t, 0, 1)} Y={960} c={mint} w={2} />
        <T x={108} y={1016} size={25} code c={fog}>
          {source}
        </T>
      </svg>
    </AbsoluteFill>
  );
}
// Oblique projection of the 30 m by 20 m warehouse. Heights are illustrative.
const iso = (x, y, z = 0) => [1185 + (x - y) * 22, 225 + (x + y) * 11 - z * 23];
const points = (arr) => arr.map((p) => iso(...p).join(",")).join(" ");
function Box({ x, y, z = 0, w, h, d, colors }) {
  const a = [x, y, z + d],
    b = [x + w, y, z + d],
    c = [x + w, y + h, z + d],
    e = [x, y + h, z + d];
  return (
    <g stroke={ink} strokeWidth="1.4" strokeLinejoin="round">
      {[
        [e, c, [x + w, y + h, z], [x, y + h, z]],
        [c, b, [x + w, y, z], [x + w, y + h, z]],
        [a, b, c, e],
      ].map((face, j) => (
        <polygon key={j} points={points(face)} fill={colors[j]} />
      ))}
    </g>
  );
}
function Intro() {
  const t = useTime(),
    shift = interpolate(t, [0, 0.5, 2.5, 3, 5, 8], [0, 0, 2, 2, 0, 0], clip);
  return (
    <Plate
      i={1}
      section="THE PROBLEM"
      source="WAREHOUSE   /   30 × 20 m   /   12 mobile robots   /   schematic view"
    >
      <g transform={`translate(${70 * (1 - ease(t, 0, 2))} 30)`}>
        <Box x={0} y={0} w={30} h={20} d={0.45} z={-0.45} colors={["#233e52", "#182c41", "#12283a"]} />
        {list(31, (k) => (
          <polyline
            key={k}
            points={points([
              [k, 0],
              [k, 20],
            ])}
            stroke={dim}
          />
        ))}
        {list(21, (k) => (
          <polyline
            key={k}
            points={points([
              [0, k],
              [30, k],
            ])}
            stroke={dim}
          />
        ))}
        {[2, 8, 14, 18].map((y, j) => (
          <g key={y}>
            <polyline
              points={points([
                [0.3, y],
                [29.7, y],
              ])}
              stroke={sky}
              opacity=".5"
              strokeWidth="2"
              strokeDasharray="11 11"
            />
            {j < 3 &&
              [4, 18].map((x) => (
                <g key={x}>
                  {list(5, (k) => (
                    <Box
                      key={k}
                      x={x + 1.6 * k}
                      y={[4, 10, 15.5][j]}
                      w={1.56}
                      h={j === 2 ? 1 : 2}
                      d={2.4 * ease(t, 0.12 * j, 0.85 + 0.12 * j)}
                      colors={["#355977", "#213e5b", "#7b99b6"]}
                    />
                  ))}
                </g>
              ))}
            {[3, 12, 21].map((a, k) => {
              const x = a + shift * (j % 2 ? -1 : 1),
                [u, v] = iso(x, y, 1),
                r = (t * 0.67 + j * 0.19 + k * 0.22) % 1;
              return (
                <g key={a}>
                  <ellipse
                    cx={u}
                    cy={v + 22}
                    rx={24 + 54 * r}
                    ry={12 + 27 * r}
                    fill="none"
                    stroke={mint}
                    opacity={1 - r}
                    strokeWidth={3}
                  />
                  <Box
                    x={x - 0.48}
                    y={y - 0.48}
                    w={0.96}
                    h={0.96}
                    d={0.67}
                    colors={["#309c93", "#197671", mint]}
                  />
                  <circle cx={u} cy={v + 7} r={6} fill={white} />
                </g>
              );
            })}
          </g>
        ))}
      </g>
      <Rise>
        <T x={100} y={330} size={102} weight={760}>
          When robots
        </T>
        <T x={100} y={444} size={102} weight={760} c={mint}>
          block radio
        </T>
        <T x={100} y={558} size={102} weight={760} c={mint}>
          links
        </T>
      </Rise>
      <Rise at={1.1}>
        <T x={108} y={717} size={41}>
          Can we skip geometry checks
        </T>
        <T x={108} y={774} size={41}>
          and keep every packet outcome?
        </T>
      </Rise>
      <T x={108} y={902} code size={26} c={fog}>
        ZHENGHAO KONG / COMPUTER NETWORKS
      </T>
    </Plate>
  );
}
function Bot({ x, y, n, c = mint, r = 35 }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r + 8} fill={ink} stroke={c} strokeWidth="2" />
      <circle r={r} fill={c} />
      <T x={0} y={11} align="middle" size={32} weight={800} c={ink}>
        {n}
      </T>
    </g>
  );
}
function Crossing() {
  const t = useTime(),
    s = interpolate(t, [0, 1, 5, 6.7, 9, 12, 14], [0, 0, 1.8, 1.8, 2.1, 4.1, 4.1], clip);
  const n = Math.min(40, Math.floor(s * 10 + 1e-6)),
    [time, power, ok] = D.events[n],
    c = ok ? mint : warm;
  const x = 640 + 176 * ramp(time, 3, 4),
    y = 510 - 352 * (ramp(time, 1, 3) - 0.5);
  return (
    <Plate
      i={2}
      section="PACKET TRACE"
      title="One crossing interrupts four packets"
      source="CROSSING   /   seed 42   /   256 B every 100 ms   /   binary loss   /   positions at transmission"
    >
      <polyline
        points="640,686 640,334 816,334"
        stroke={fog}
        fill="none"
        strokeWidth="3"
        strokeDasharray="10 10"
      />
      <Line x={200} y={510} X={1080} Y={510} c={c} w={6} dash={ok ? undefined : "16 10"} />
      <circle cx={200 + (ok ? 880 : 440) * ((t * 1.5) % 1)} cy={510} r="11" fill={white} />
      <Bot x={200} y={510} n={0} />
      <Bot x={1080} y={510} n={1} />
      <Bot x={x} y={y} n={2} c={ok ? sky : warm} />
      <T x={200} y={615} align="middle" c={fog} code size={26}>
        TX
      </T>
      <T x={1080} y={615} align="middle" c={fog} code size={26}>
        RX
      </T>
      <T x={1250} y={365} size={32} code c={fog}>
        PACKET {String(n).padStart(2, "0")} / {time.toFixed(3)} s
      </T>
      <T x={1244} y={507} size={119} weight={720} c={c}>
        {power} dBm
      </T>
      <T x={1250} y={581} size={37}>
        Threshold −50 dBm
      </T>
      <T x={1250} y={668} size={42} c={c}>
        {ok ? "Received" : "Below threshold"}
      </T>
      {D.events.map((e, k) => (
        <rect
          key={k}
          x={112 + k * 41.4}
          y={790}
          width={33}
          height={54}
          rx={5}
          fill={k <= n ? (e[2] ? mint : warm) : dim}
        />
      ))}
      <T x={110} y={905} code size={26} c={fog}>
        0 s
      </T>
      <T x={1810} y={905} align="end" code size={26} c={fog}>
        4 s
      </T>
      <g opacity={ease(t, 5, 5.6)}>
        <T x={940} y={905} align="middle" size={33} c={warm}>
          Packets 18–21 / 15 dB of mobile loss
        </T>
      </g>
    </Plate>
  );
}
function Certificate() {
  const t = useTime(),
    p = 0.5 * ramp(t, 2, 6),
    x = 240 + 1370 * p;
  return (
    <Plate
      i={3}
      section="ALGORITHM  /  1"
      title="Give each obstruction test its own expiry"
      source="BINARY MODEL   /   illustrative bounds   /   T = 0.5 × max(0, margin − tolerance) ÷ speed bound"
    >
      <Rise at={0.3}>
        <T x={110} y={343} size={38} c={fog}>
          Example with fixed endpoints and a moving obstacle
        </T>
      </Rise>
      <T x={110} y={461} code size={28} c={sky}>
        STATIC SHELVES
      </T>
      <T x={110} y={639} code size={28} c={mint}>
        MOBILE ROBOTS
      </T>
      {[sky, mint].map((c, i) => (
        <g key={i}>
          <rect x={240} y={492 + i * 174} width={1370} height={48} fill={dim} rx={5} />
          <rect
            x={240}
            y={492 + i * 174}
            width={1370 * (i ? 0.5 : 1) * ease(t, 0.6, 1.8)}
            height={48}
            fill={c}
            rx={5}
          />
        </g>
      ))}
      <Line x={925} y={608} X={925} Y={753} c={warm} w={4} dash="8 7" />
      <Line x={x} y={480} X={x} Y={742} c={white} w={5} />
      {["0", "100 ms", "200 ms"].map((l, i) => (
        <T key={l} x={240 + 685 * i} y={795} size={30} code align="middle" c={i === 1 ? warm : fog}>
          {l}
        </T>
      ))}
      <T x={1650} y={528} size={30} c={sky}>
        Valid
      </T>
      <T x={1650} y={701} size={30} c={p < 0.5 ? mint : warm}>
        {p < 0.5 ? "Reuse" : "Recheck"}
      </T>
      <T x={108} y={905} size={40}>
        {p < 0.5
          ? "0.4 m clearance at 2 m/s gives about 100 ms of safe reuse."
          : "Only the mobile result expires here. Check it again."}
      </T>
    </Plate>
  );
}
function Witness() {
  const t = useTime(),
    u = ease(t, 3.6, 5.6),
    a = ease(t, 5.8, 6.6),
    b = ease(t, 7, 8.2);
  return (
    <Plate
      i={4}
      section="ALGORITHM  /  2"
      title="Test the last blocker first"
      source="WITNESS REVALIDATION   /   schematic binary query   /   BVH = bounding volume hierarchy"
    >
      <T x={108} y={331} size={34} c={fog}>
        One intersecting robot is enough to prove blockage.
      </T>
      <Line x={185} y={625} X={1110} Y={625} c={warm} w={6} dash="19 8" />
      <Line x={480} y={625} X={480} Y={440} dash="8 8" w={3} c={fog} />
      <Bot x={185} y={625} n="TX" />
      <Bot x={1110} y={625} n="RX" />
      <Bot x={480} y={625 - u * 185} n="A" c={u < 0.8 ? warm : sky} r={46} />
      <Bot x={810} y={765 - 140 * ease(t, 2.4, 3.6)} n="B" c={b > 0.5 ? warm : sky} r={46} />
      <circle
        cx={480}
        cy={625 - u * 185}
        r={72 + 8 * Math.sin(t * 4)}
        stroke={warm}
        strokeWidth={3}
        fill="none"
        opacity={1 - a}
      />
      <g opacity={a}>
        <rect
          x="360"
          y="365"
          width="560"
          height="362"
          stroke={sky}
          strokeWidth="3"
          fill="none"
          strokeDasharray="14 10"
        />
        <rect x="405" y="375" width="150" height="140" stroke={sky} strokeWidth="3" fill="none" />
        <rect
          x="730"
          y="550"
          width="160"
          height="150"
          stroke={warm}
          strokeWidth="4"
          fill="none"
          opacity={b}
        />
      </g>
      <Line x={1260} y={386} X={1260} Y={842} />
      {["Recheck A", "Search the BVH", "Store B"].map((l, i) => (
        <g key={l} opacity={i === 0 ? 1 : i === 1 ? 0.3 + 0.7 * a : 0.3 + 0.7 * b}>
          <T x={1340} y={454 + i * 158} code size={28} c={i === 2 ? warm : mint}>
            0{i + 1}
          </T>
          <T x={1340} y={518 + i * 158} size={42}>
            {l}
          </T>
        </g>
      ))}
      <T x={108} y={911} size={38} c={warm}>
        {t < 4
          ? "A still blocks the link. Skip the tree."
          : t < 7.4
            ? "A moved away. Another robot may still block the link."
            : "B now blocks the link. It becomes the next witness."}
      </T>
    </Plate>
  );
}
function Check() {
  const t = useTime(),
    n = Math.floor(41 * ramp(t, 0.7, 6.5));
  return (
    <Plate
      i={5}
      section="VERIFICATION"
      title="Does every packet still agree?"
      source="CROSSING   /   seed 42   /   amr_scenario --indexed   /   trace comparison and schedule check"
    >
      {["BVH baseline", "Certificates + witness"].map((label, i) => (
        <g key={i} transform={`translate(0 ${i * 198})`}>
          <T x={112} y={350} size={39}>
            {label}
          </T>
          {D.events.map((e, k) => (
            <rect
              key={k}
              x={112 + k * 41.4}
              y={392}
              height={78}
              width={32}
              rx={3}
              fill={k < n ? (e[2] ? mint : warm) : dim}
            />
          ))}
        </g>
      ))}
      <T x={108} y={775} size={34} code c={fog}>
        {n} / 41 CHECKED
      </T>
      <T x={1808} y={775} size={34} code align="end" c={warm}>
        4 WEAK SIGNALS IN EACH TRACE
      </T>
      <Rise at={6.5}>
        <T x={105} y={900} size={68} c={mint} weight={720}>
          0 mismatches
        </T>
        <T x={806} y={900} size={56}>
          Same transmission schedule
        </T>
      </Rise>
    </Plate>
  );
}
function Speed() {
  const t = useTime();
  return (
    <Plate
      i={6}
      section="PERFORMANCE"
      title="Less time for the same workload"
      source="AUTHOR PC   /   i7-13650HX   /   Release   /   seeds 42–44 × 2   /   median of six paired speedups vs. BVH"
    >
      <T x={110} y={311} size={36} c={fog}>
        200 robots · reliable local unicast · binary loss · 5 s simulated
      </T>
      {D.times.map(([v, r], i) => {
        const c = [fog, mint, sky][i],
          u = ease(t, 0.6 + i * 2.2, 2.4 + i * 2.2);
        return (
          <g key={i} transform={`translate(0 ${i * 156})`}>
            <T x={110} y={447} size={37}>
              {["BVH baseline", "Certificates + witness", "Full combination"][i]}
            </T>
            <rect x={560} y={400} width={720} height={64} rx={4} fill={dim} />
            <rect x={560} y={400} width={(720 * u * v) / D.times[0][0]} height={64} rx={4} fill={c} />
            <T x={1508} y={448} size={38} code align="end" opacity={u}>
              {v.toFixed(3)} s
            </T>
            <T x={1802} y={459} size={72} weight={740} align="end" c={c} opacity={u}>
              {r.toFixed(2)}×
            </T>
          </g>
        );
      })}
      <Rise at={7}>
        <T x={110} y={894} size={37} c={sky}>
          The full combination adds faster bounds, shared sums and power caching.
        </T>
      </Rise>
    </Plate>
  );
}
function Scale() {
  const t = useTime();
  return (
    <Plate
      i={7}
      section="SCALE"
      title="At 500 robots, workload matters"
      source="CI 50856279423   /   separate hosts   /   seeds 42–44   /   30 s run budget   /   300 ms message deadline"
    >
      <T x={108} y={334} code size={29} c={fog}>
        RUNS COMPLETED
      </T>
      <T x={1110} y={334} code size={29} c={fog}>
        BINARY UNICAST / MEDIANS
      </T>
      <Line x={1010} y={306} X={1010} Y={880} />
      {D.completion.map((s, i) => (
        <g key={i} transform={`translate(0 ${i * 172})`}>
          <T x={108} y={429} size={38}>
            {["Binary  /  reliable unicast", "Material  /  broadcast", "Material  /  reliable unicast"][i]}
          </T>
          {list(+s[2], (j) => (
            <rect
              key={j}
              x={112 + j * 88}
              y={462}
              width={76}
              height={24}
              stroke={i === 2 ? warm : mint}
              strokeWidth={3}
              fill={i === 2 ? ink : mint}
              opacity={ease(t, 0.35 + i * 1.3 + j * 0.1, 1.3 + i * 1.3 + j * 0.1)}
              rx={4}
            />
          ))}
          <T
            x={909}
            y={473}
            size={66}
            align="end"
            weight={740}
            c={i === 2 ? warm : mint}
            opacity={ease(t, 0.5 + i * 1.3, 1.5 + i * 1.3)}
          >
            {s}
          </T>
        </g>
      ))}
      <Rise at={3.9}>
        <T x={108} y={905} size={34} c={warm}>
          All three material unicast runs timed out.
        </T>
      </Rise>
      {D.binary.map((p, i) => (
        <Rise at={4.5 + i * 1.3} key={i}>
          <T x={1104} y={511 + i * 235} c={i ? warm : mint} size={103} weight={720}>
            {pct(p)}
          </T>
          <T x={1110} y={576 + i * 235} size={37}>
            {i ? "Delivered within 300 ms" : "Delivered to local peers"}
          </T>
        </Rise>
      ))}
    </Plate>
  );
}
function External() {
  const t = useTime();
  return (
    <Plate
      i={8}
      section="EXTERNAL CHECK"
      title="High delivery can hide missed deadlines"
      source="CI 51301242873   /   hidden terminals   /   synchronous unicast   /   7 attempts max   /   mean over seeds 42–51"
    >
      <T x={108} y={321} size={37} c={fog}>
        Two hidden senders offer traffic in sync. Both models allow up to seven attempts.
      </T>
      {D.paired.map((row, i) => (
        <g key={i} transform={`translate(${108 + i * 890} 0)`}>
          <T x={0} y={447} size={45} weight={670}>
            {i ? "Delivered within 5 ms" : "Eventually delivered"}
          </T>
          {row.map((p, j) => {
            const c = j ? sky : mint,
              u = ease(t, 1 + i * 3 + j * 0.3, 2.5 + i * 3 + j * 0.3);
            return (
              <g key={j} transform={`translate(0 ${j * 153})`}>
                <T x={0} y={534} size={32}>
                  {j ? "ns-3.41" : "AMRNetSim  /  DCF option"}
                </T>
                <T x={782} y={534} size={41} align="end" code c={c} opacity={u}>
                  {pct(p)}
                </T>
                <rect x={0} y={564} width={782} height={39} fill={dim} />
                <rect x={0} y={564} width={782 * p * u} height={39} fill={c} />
              </g>
            );
          })}
        </g>
      ))}
      <Rise at={6.4}>
        <T x={108} y={884} c={warm} size={42}>
          The models disagree on timing. Real warehouses still need RF calibration.
        </T>
      </Rise>
    </Plate>
  );
}
function Film() {
  const { fps } = useVideoConfig();
  return (
    <Track name="Research film">
      <Sequence name="Warehouse" from={0} durationInFrames={8 * fps}>
        <Intro />
      </Sequence>
      <Sequence name="Crossing" from={8 * fps} durationInFrames={14 * fps}>
        <Crossing />
      </Sequence>
      <Sequence name="Independent expiry" from={22 * fps} durationInFrames={11 * fps}>
        <Certificate />
      </Sequence>
      <Sequence name="Witness" from={33 * fps} durationInFrames={11 * fps}>
        <Witness />
      </Sequence>
      <Sequence name="Trace check" from={44 * fps} durationInFrames={10 * fps}>
        <Check />
      </Sequence>
      <Sequence name="Runtime" from={54 * fps} durationInFrames={13 * fps}>
        <Speed />
      </Sequence>
      <Sequence name="Scale" from={67 * fps} durationInFrames={11 * fps}>
        <Scale />
      </Sequence>
      <Sequence name="External comparison" from={78 * fps} durationInFrames={12 * fps}>
        <External />
      </Sequence>
    </Track>
  );
}
registerRoot(() => (
  <Composition id="AMRNetSim" component={Film} width={1920} height={1080} fps={24} durationInFrames={2160} />
));

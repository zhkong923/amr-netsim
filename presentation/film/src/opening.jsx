import React, { useMemo } from "react";
import {
  AbsoluteFill,
  Composition,
  OffthreadVideo,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  staticFile,
  registerRoot,
} from "remotion";
import { ThreeCanvas } from "@remotion/three";
import * as T from "three";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/latin-500.css";
import { warehouse, robot } from "./warehouse";
import data from "./data.json";
const w = 1920,
  h = 1080,
  mono = "IBM Plex Mono",
  ice = "#92fcff",
  fire = "#ff9c52";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" };
const u = (v, a, b) => interpolate(v, [a, b], [0, 1], clamp);
const smooth = (v, a, b) => {
  const x = u(v, a, b);
  return x * x * (3 - 2 * x);
};
const abs = { position: "absolute" };
function useSeconds() {
  return useCurrentFrame() / useVideoConfig().fps;
}
function Tag({ children }) {
  return (
    <div
      style={{
        ...abs,
        top: 60,
        left: 72,
        fontFamily: mono,
        fontSize: 25,
        letterSpacing: 3,
        textShadow: "0 1px 6px black",
        display: "flex",
        alignItems: "center",
        gap: 16,
      }}
    >
      <span style={{ background: fire, width: 34, height: 4 }} />
      {children}
    </div>
  );
}
function Field({ split = false }) {
  const t = useSeconds();
  return (
    <AbsoluteFill>
      {(split ? ["stack", "aisle", "turn"] : ["fleet"]).map((name, i) => (
        <div
          key={name}
          style={{
            ...abs,
            top: 0,
            left: i * 642,
            width: split ? 636 : w,
            height: h,
            overflow: "hidden",
            clipPath: split
              ? "inset(0 0 " + 100 * (1 - smooth(t, i * 0.1, i * 0.1 + 0.42)) + "% 0)"
              : undefined,
          }}
        >
          <OffthreadVideo
            src={staticFile("reference/" + name + ".mp4")}
            muted
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              filter: "saturate(.74) contrast(1.07)",
            }}
          />
        </div>
      ))}
      <AbsoluteFill style={{ background: "linear-gradient(0deg,#071116de,transparent 49%)" }} />
      <div
        style={{
          ...abs,
          bottom: 92,
          left: 85,
          fontSize: 74,
          fontWeight: 520,
          letterSpacing: -3,
          opacity: smooth(t, 0.3, 0.85) * (1 - smooth(t, 2.78, 3.05)),
        }}
      >
        {split ? "They can also block a link." : "Robots exchange status updates."}
      </div>
      {!split && (
        <AbsoluteFill style={{ opacity: 1 - smooth(t, 2.78, 3) }}>
          <Tag>WAREHOUSE AUTOMATION</Tag>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
}
function CameraShot({ wide = false }) {
  const t = useSeconds();
  const model = useMemo(() => warehouse(wide), [wide]);
  const units = useMemo(() => [0, 1, 2].map(robot), []);
  const cam = useMemo(() => new T.PerspectiveCamera(wide ? 40 : 41, w / h, 0.05, 90), [wide]);
  const p = smooth(t, 0, 4);
  const sim = interpolate(
    t,
    [0, 1.4, 2.6, 3.65, 5, 6.5, 7.5],
    [0, 1, 1.800144, 1.800144, 2.2, 3, 4.1],
    clamp,
  );
  const idx = Math.max(0, data.events.filter((e) => e[0] <= sim + 0.00000001).length - 1);
  const [stamp, power, ok] = data.events[idx],
    accent = ok ? ice : fire;
  const rz = 2 - 4 * u(sim, 1, 3),
    rx = 2 * u(sim, 3, 4);
  const mover = wide ? [-2.6 + t * 1.1, 0, 0.35] : [rx, 0, rz];
  if (wide) {
    cam.position.set(mover[0] + 2.48 - 0.85 * p, 0.58 + 0.95 * p, 1.75 + 0.66 * p);
    cam.lookAt(mover[0] - 0.24, 0.29, 0.35);
  } else {
    cam.position.set(3.1 * (1 - p), 6.1 + 5 * p, 8.5 - 5.8 * p);
    cam.lookAt(0, 0.15, 0);
  }
  cam.updateMatrixWorld();
  const proj = (x, y, z) => {
    const v = new T.Vector3(x, y, z).project(cam);
    return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2];
  };
  const a = proj(-5, 0.52, 0),
    b = proj(5, 0.52, 0),
    c = proj(rx, 0.58, rz);
  const sweep = smooth(t, 0.12, 1.15),
    progress = (t * 1.8) % 1;

  return (
    <AbsoluteFill>
      <ThreeCanvas
        width={w}
        height={h}
        camera={cam}
        gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        dpr={1}
      >
        <color attach="background" args={["#bccada"]} />
        <fog attach="fog" args={["#b5c4d0", 7, wide ? 35 : 62]} />
        <hemisphereLight args={["#eaf6ff", "#a58f80", 1.7]} />
        <directionalLight position={[3, 8, 2]} intensity={1.9} />
        <directionalLight position={[-3, 2, -5]} color="#bef1ff" intensity={1.2} />
        <primitive object={model} />
        {units.map((obj, i) => (
          <primitive
            key={i}
            object={obj}
            scale={wide ? 1 : 0.945}
            position={i === 2 ? mover : wide ? [i === 0 ? -7 - t * 0.3 : -4.85, 0, -1.1] : [i ? 5 : -5, 0, 0]}
            rotation={[
              0,
              i === 2 ? (wide ? 0 : (Math.PI / 2) * (1 - u(sim, 2.96, 3.04))) : i ? Math.PI : 0,
              0,
            ]}
          />
        ))}
      </ThreeCanvas>
      <AbsoluteFill
        style={{ background: "radial-gradient(ellipse at 50% 45%,transparent 32%,#00101a66 100%)" }}
      />
      {!wide && (
        <>
          <AbsoluteFill style={{ background: "#02121f", opacity: sweep * 0.6 }} />
          <svg width={w} height={h} style={abs} opacity={sweep}>
            <g stroke={accent} strokeWidth={3}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={11} opacity={0.18} />
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeDasharray={ok ? "none" : "12 10"} />
              {ok && (
                <circle
                  cx={a[0] + (b[0] - a[0]) * progress}
                  cy={a[1] + (b[1] - a[1]) * progress}
                  r={7}
                  fill="white"
                />
              )}
            </g>
            {[a, b, c].map(([x, y], i) => (
              <g key={i}>
                <circle
                  cx={x}
                  cy={y}
                  r={i === 2 ? 61 : 58}
                  stroke={i === 2 ? fire : ice}
                  fill="none"
                  strokeWidth="2"
                />
                <text
                  x={x + (i === 2 ? 166 : 0)}
                  y={y + (i === 2 ? 68 : -80)}
                  stroke="#15232d"
                  strokeWidth="6"
                  paintOrder="stroke"
                  fill="white"
                  fontFamily={mono}
                  fontSize="28"
                  textAnchor="middle"
                >
                  {["TX  00", "RX  01", "AMR  02"][i]}
                </text>
              </g>
            ))}
          </svg>
          <div style={{ ...abs, left: 81, bottom: 72, opacity: sweep }}>
            <div style={{ fontFamily: mono, fontSize: 26, letterSpacing: 2 }}>
              PACKET {String(idx).padStart(2, "0")} / {stamp.toFixed(3)} s
            </div>
            <div style={{ fontSize: 78, fontWeight: 630, color: accent, letterSpacing: -3 }}>{power} dBm</div>
          </div>
          <div style={{ ...abs, right: 80, bottom: 80, opacity: sweep, textAlign: "right" }}>
            <div style={{ fontSize: 42, letterSpacing: -1, fontWeight: 510, color: accent }}>
              {ok ? "Received" : "Below threshold"}
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 18 }}>
              {data.events.map((e, i) => (
                <div
                  key={i}
                  style={{ width: 17, height: 24, background: i > idx ? "#ffffff38" : e[2] ? ice : fire }}
                />
              ))}
            </div>
            <div style={{ fontFamily: mono, fontSize: 23, marginTop: 16 }}>RX THRESHOLD −50 dBm</div>
          </div>
        </>
      )}
      <Tag>{wide ? "3D ILLUSTRATION" : "SIMULATION   /   CROSSING"}</Tag>
    </AbsoluteFill>
  );
}
function Reveal() {
  const x = -32 + 165 * smooth(useSeconds(), 0, 0.45);
  return (
    <AbsoluteFill style={{ clipPath: "polygon(0 0," + (x + 30) + "% 0," + x + "% 100%,0 100%)" }}>
      <CameraShot wide />
    </AbsoluteFill>
  );
}
function Opening() {
  const t = useSeconds(),
    { fps } = useVideoConfig();
  return (
    <AbsoluteFill
      style={{ background: "#091217", color: "white", fontFamily: "Inter Variable", overflow: "hidden" }}
    >
      <Sequence durationInFrames={4 * fps}>
        <Field />
      </Sequence>
      <Sequence from={3 * fps} durationInFrames={3 * fps + 14}>
        <Field split />
      </Sequence>
      <Sequence from={6 * fps} durationInFrames={4 * fps}>
        <Reveal />
      </Sequence>
      <Sequence from={10 * fps} durationInFrames={8 * fps}>
        <CameraShot />
      </Sequence>
      <AbsoluteFill style={{ background: "#091217", opacity: smooth(t, 17, 18) }} />
      <div
        style={{
          ...abs,
          bottom: 64,
          width: "100%",
          textAlign: "center",
          fontSize: 24,
          lineHeight: 1.55,
          color: "#b0c0cb",
          opacity: smooth(t, 18.1, 18.7),
        }}
      >
        Warehouse footage · Usman AbdulrasheedGambo / Pexels · Marc Auledas Noguera / Wikimedia Commons
        <br />
        EAE 212a &amp; ERC 213a / 217a · edited excerpts · CC BY 4.0 · creativecommons.org/licenses/by/4.0
      </div>
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          opacity: smooth(t, 17.4, 18.25),
          transform: "scale(" + (0.94 + 0.06 * smooth(t, 17.35, 18.6)) + ")",
        }}
      >
        <div style={{ fontSize: 148, fontWeight: 650, letterSpacing: -9 }}>
          AMR<span style={{ color: fire }}>Net</span>Sim
        </div>
        <div style={{ fontSize: 37, letterSpacing: 1, color: "#dee8ee" }}>
          Dynamic obstruction in warehouse wireless networks
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
registerRoot(() => (
  <Composition id="Opening" component={Opening} width={w} height={h} fps={30} durationInFrames={660} />
));

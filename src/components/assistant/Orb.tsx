export type OrbState = "idle" | "listening" | "thinking" | "speaking";
export function Orb({ state = "idle", size = 96 }: { state?: OrbState; size?: number }) {
  return (
    <div className="orb shrink-0" data-state={state} style={{ width: size, height: size }} aria-hidden>
      <span className="ring r1" /><span className="ring r2" /><span className="ring r3" /><span className="core" />
    </div>
  );
}

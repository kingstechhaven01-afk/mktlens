import { Calculators } from "./Calculators";

export default function Tools() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Calculators</h1>
        <p className="page-sub">Quick money maths for planning a trade. Nothing here is saved or sent anywhere.</p>
      </div>
      <Calculators />
    </div>
  );
}

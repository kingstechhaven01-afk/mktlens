"use client";
import { useState } from "react";

const f2 = (v: number) => (Number.isFinite(v) ? v.toLocaleString("en-NG", { maximumFractionDigits: 2 }) : "—");

function Field({ label, value, set, hint }: { label: string; value: string; set: (v: string) => void; hint?: string }) {
  return (
    <label className="block text-xs text-muted space-y-1">
      <span>{label}</span>
      <input className="input num" inputMode="decimal" value={value} onChange={(e) => set(e.target.value)} />
      {hint && <span className="block text-[0.65rem]">{hint}</span>}
    </label>
  );
}
const Out = ({ k, v, tone }: { k: string; v: string; tone?: string }) => (
  <div className="flex justify-between text-sm py-1 border-b border-line last:border-0"><span className="text-muted">{k}</span><span className={`num ${tone ?? ""}`}>{v}</span></div>
);

function PositionSize() {
  const [acct, setAcct] = useState("1000000"), [risk, setRisk] = useState("2"), [entry, setEntry] = useState("250"), [stop, setStop] = useState("230");
  const a = +acct, r = +risk, e = +entry, s = +stop;
  const perShare = Math.abs(e - s), riskAmt = (a * r) / 100, shares = perShare > 0 ? Math.floor(riskAmt / perShare) : 0;
  return (
    <div className="card space-y-3">
      <div className="panel-h"><h2>Position size</h2></div>
      <p className="text-xs text-muted">How many shares to buy so that, if the price falls to your exit point, you lose no more than the share of your money you chose.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Money in account (₦ or $)" value={acct} set={setAcct} />
        <Field label="Most you'll risk (%)" value={risk} set={setRisk} hint="1–2% is common" />
        <Field label="Buy price" value={entry} set={setEntry} />
        <Field label="Exit if it falls to" value={stop} set={setStop} />
      </div>
      <div>
        <Out k="Amount at risk" v={f2(riskAmt)} />
        <Out k="Loss per share" v={f2(perShare)} />
        <Out k="Shares to buy" v={shares.toLocaleString()} tone="text-accent" />
        <Out k="Cost of position" v={f2(shares * e)} />
        <Out k="Share of account" v={`${f2(a ? (shares * e / a) * 100 : NaN)}%`} />
      </div>
    </div>
  );
}

function Growth() {
  const [start, setStart] = useState("500000"), [monthly, setMonthly] = useState("50000"), [rate, setRate] = useState("15"), [years, setYears] = useState("5");
  const m = +rate / 100 / 12, n = Math.round(+years * 12);
  let v = +start; for (let i = 0; i < n; i++) v = v * (1 + m) + +monthly;
  const put = +start + +monthly * n;
  return (
    <div className="card space-y-3">
      <div className="panel-h"><h2>Growth (compounding)</h2></div>
      <p className="text-xs text-muted">What regular investing could grow to at a steady yearly return. Real returns go up and down; this is only a what-if.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Starting amount" value={start} set={setStart} />
        <Field label="Added each month" value={monthly} set={setMonthly} />
        <Field label="Yearly return (%)" value={rate} set={setRate} />
        <Field label="Years" value={years} set={setYears} />
      </div>
      <div>
        <Out k="You put in" v={f2(put)} />
        <Out k="Could grow to" v={f2(v)} tone="text-accent" />
        <Out k="Growth" v={f2(v - put)} tone="text-up" />
      </div>
    </div>
  );
}

function TradeResult() {
  const [qty, setQty] = useState("1000"), [buy, setBuy] = useState("30"), [sell, setSell] = useState("36"), [feePct, setFeePct] = useState("1.5"), [divs, setDivs] = useState("0");
  const cost = +qty * +buy, proceeds = +qty * +sell, fees = ((cost + proceeds) * +feePct) / 100;
  const profit = proceeds - cost - fees + +divs;
  const breakeven = +qty ? (cost + (cost * +feePct) / 100) / (+qty * (1 - +feePct / 100)) : NaN;
  return (
    <div className="card space-y-3">
      <div className="panel-h"><h2>Profit, fees and break-even</h2></div>
      <p className="text-xs text-muted">Nigerian brokers often charge about 1.5% each way (brokerage, SEC and NGX fees, stamp duty). Check your broker’s fee sheet.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Shares" value={qty} set={setQty} />
        <Field label="Fees each way (%)" value={feePct} set={setFeePct} />
        <Field label="Buy price" value={buy} set={setBuy} />
        <Field label="Sell price" value={sell} set={setSell} />
        <Field label="Dividends received" value={divs} set={setDivs} />
      </div>
      <div>
        <Out k="Fees (both ways)" v={f2(fees)} />
        <Out k="Profit after fees" v={f2(profit)} tone={profit >= 0 ? "text-up" : "text-down"} />
        <Out k="Return" v={`${f2(cost ? (profit / cost) * 100 : NaN)}%`} tone={profit >= 0 ? "text-up" : "text-down"} />
        <Out k="Break-even sell price" v={f2(breakeven)} tone="text-accent" />
      </div>
    </div>
  );
}

function DividendYield() {
  const [price, setPrice] = useState("40"), [dps, setDps] = useState("2.5"), [qty, setQty] = useState("1000"), [wht, setWht] = useState("10");
  const yld = +price ? (+dps / +price) * 100 : NaN, gross = +dps * +qty, net = gross * (1 - +wht / 100);
  return (
    <div className="card space-y-3">
      <div className="panel-h"><h2>Dividend yield</h2></div>
      <p className="text-xs text-muted">How much cash a dividend pays compared with the share price. Nigeria deducts 10% withholding tax on dividends.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Share price" value={price} set={setPrice} />
        <Field label="Dividend per share (yearly)" value={dps} set={setDps} />
        <Field label="Shares you hold" value={qty} set={setQty} />
        <Field label="Withholding tax (%)" value={wht} set={setWht} />
      </div>
      <div>
        <Out k="Dividend yield" v={`${f2(yld)}%`} tone="text-accent" />
        <Out k="Cash before tax" v={f2(gross)} />
        <Out k="Cash after tax" v={f2(net)} tone="text-up" />
      </div>
    </div>
  );
}

export function Calculators() {
  return <div className="grid md:grid-cols-2 gap-4"><PositionSize /><TradeResult /><DividendYield /><Growth /></div>;
}

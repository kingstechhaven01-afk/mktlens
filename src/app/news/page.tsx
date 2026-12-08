export default function News() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">News</h1>
      <div className="card text-sm text-muted">
        The linked news feed is the next part being built. Each story will be tagged with the companies it affects and labelled
        <span className="text-up"> Confirmed</span>, <span className="text-warn">Unverified (be careful)</span> or <span className="text-down">Contradicted</span>.
      </div>
    </div>
  );
}

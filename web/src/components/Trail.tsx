export function Trail({ names }: { names: string[] }) {
  return (
    <nav className="trail" aria-label="Your route so far">
      <ol>
        {names.map((n, i) => (
          <li key={i} className={i === names.length - 1 ? "here" : ""} aria-current={i === names.length - 1 ? "step" : undefined}>{n}</li>
        ))}
      </ol>
    </nav>
  );
}

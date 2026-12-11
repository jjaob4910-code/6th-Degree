export function Credits({ onBack }: { onBack: () => void }) {
  return (
    <main className="page credits">
      <button className="btn" onClick={onBack}>Back to the game</button>
      <h1>Credits and sources</h1>
      <p>The Sixth Degree is a free hobby project. It is not affiliated with any search engine or with the Wikimedia Foundation.</p>
      <h2>Facts</h2>
      <p>Names, dates, places and family or teacher relations come from <a href="https://www.wikidata.org" target="_blank" rel="noreferrer">Wikidata</a>, available under CC0.</p>
      <h2>Biographies</h2>
      <p>Short biographies are taken from the opening of each person's article on <a href="https://en.wikipedia.org" target="_blank" rel="noreferrer">English Wikipedia</a> and are available under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>. Each bio links to its source article.</p>
      <h2>Photos</h2>
      <p>Photos come from <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a> and are used only when they are public domain, CC0, CC BY or CC BY-SA. The author and licence for each photo are shown with the info button on the photo, with a link to its Commons page. People without a usable photo get a placeholder with their initials.</p>
      <h2>Connections</h2>
      <p>Connections are built from Wikidata relations and from pairs of Wikipedia articles that link to each other. Reason labels are generated from the article text and may be imperfect.</p>
    </main>
  );
}

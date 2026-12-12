export const INSTAGRAM = "https://www.instagram.com/thesixthdegree.io/";

export function Privacy({ onBack }: { onBack: () => void }) {
  return (
    <main className="page credits">
      <button className="btn" onClick={onBack}>Back to the game</button>
      <h1>Privacy</h1>
      <p>The Sixth Degree has no accounts, no ads and no tracking cookies.</p>
      <h2>What is stored</h2>
      <p>Your progress, streak and stats are saved in your own browser (local storage). They never leave your device unless the game is running on its online server, described below. Clearing your browser data deletes them.</p>
      <h2>What is sent</h2>
      <p>When the game runs on its online server, a finished game sends a random player ID made by your browser, the date, the route you took and how long it took. This is used only to count results for each puzzle. It contains no name, email or other personal details.</p>
      <h2>Results inside Claude</h2>
      <p>When the game is played inside Claude, each finished puzzle's result (solved or not, and the number of moves) is saved with your Claude sign-in so the game's maker can see how each day ranks. Only the maker can read these results.</p>
      <h2>Feedback</h2>
      <p>If you rate a puzzle or suggest a target person, your answer is saved with the puzzle date. In the online version it is stored with your random player ID. When the game is played inside Claude, it is stored with your Claude sign-in, so the game's maker can see who sent it. Feedback is optional.</p>
      <h2>Photos and links</h2>
      <p>Photos are bundled with the game. Links to Wikipedia and Wikimedia Commons open those sites, which have their own privacy policies.</p>
      <h2>Contact</h2>
      <p>Questions, corrections or a photo you'd like removed: message us on Instagram at <a href={INSTAGRAM} target="_blank" rel="noreferrer">@thesixthdegree.io</a>.</p>
    </main>
  );
}

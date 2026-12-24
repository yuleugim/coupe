export function HomeIntro() {
  return (
    <div className="home-intro">
      <p className="eyebrow">Your home bar</p>
      <h1 id="suggestions-title">What cocktails can I make?</h1>
      <p>
        Add the bottles and mixers you have at home. Coupe shows the cocktail recipes you can make
        right now, and what you're missing for the rest. It's free, and you don't need an account.
      </p>
    </div>
  );
}

// What a visitor sees until Coupe is ready. index.html contains the same markup,
// so it shows before any JavaScript runs, also to search engines and AI tools.
export function HomePlaceholder() {
  return (
    <div className="app-shell home-placeholder">
      <header className="app-header"><a className="brand" href="/">Coupe</a></header>
      <main className="app-main"><HomeIntro /></main>
    </div>
  );
}

/** Why the planner's defense is the full-armor value: measured in-game numbers for empty armor slots. */
const ROWS: [string, number, number, string][] = [
  ['Nothing', 66, 74, '59%'],
  ['Hands only', 69, 78, '63%'],
  ['Head only', 73, 82, '66%'],
  ['Legs only', 75, 85, '68%'],
  ['Chest only', 82, 92, '74%'],
  ['Hands and legs', 79, 89, '71%'],
  ['Head and chest', 91, 103, '82%'],
  ['All four', 111, 125, '100%'],
];

export function DefenseInfoPage() {
  return (
    <div class="info-page">
      <a class="back" href="#" onClick={(e) => { e.preventDefault(); history.back(); }}>← Back</a>
      <h2>Defense with empty armor slots</h2>
      <p>
        The game shows defense in two places, and they can disagree. The level-up screen shows defense from your stats
        alone. The status screen shows less while any armor slot is empty, and the full value once all four slots are
        filled.
      </p>
      <p>
        Every armor piece restores the same share of defense for its slot; which piece you wear only changes
        absorption, poise and resistances. The planner shows the full value, the one you have when wearing all four
        pieces, which is also what the level-up screen shows. Absorption, poise and resistances always use the pieces
        you picked.
      </p>

      <h3>Measured in game</h3>
      <p>
        Status screen, no rings, soul level 71 (Vigor 40, Intelligence 30, Faith 30, every other stat 10). Fire and
        lightning showed the same value as physical, dark the same as magic. Shares are approximate (the game rounds
        down).
      </p>
      <table class="credits-table">
        <thead>
          <tr><th>Armor worn</th><th>Physical</th><th>Magic</th><th>Share of full defense</th></tr>
        </thead>
        <tbody>
          {ROWS.map(([worn, phys, magic, share]) => (
            <tr key={worn}><td>{worn}</td><td>{phys}</td><td>{magic}</td><td>{share}</td></tr>
          ))}
        </tbody>
      </table>

      <h3>Not known yet</h3>
      <ul>
        <li>
          The shares do not simply add up: head and chest together give more than the two alone. The rule is not in
          the game files, so the planner does not calculate defense for empty slots.
        </li>
        <li>The table was measured on one character; other stats may give slightly different shares.</li>
      </ul>
    </div>
  );
}

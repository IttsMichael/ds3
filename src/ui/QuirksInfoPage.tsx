export function QuirksInfoPage() {
  return (
    <section id="quirks" class="info-page page-section">
      <h2>Game quirks</h2>
      <p>Oddities found while reading the game files and checking them in game.</p>

      <h3>Game files</h3>
      <ul>
        <li>
          The table of scaling curves is named <code>CACL_CORRECT_GRAPH_ST</code>, misspelled in the game itself.
        </li>
        <li>
          The weapon fields named like curve ids hold 15.0 on every weapon. The real curve ids sit in unnamed fields.
        </li>
        <li>
          The weapon category field is too broad (Long Sword and Zweihander share one). The menu's weapon types come
          from the sort order instead.
        </li>
        <li>
          Vitality is stored in a field named "durability". This was matched from known class stats and is not checked
          in game.
        </li>
      </ul>

      <h3>Attack rating</h3>
      <ul>
        <li>
          Club +10 at 30 Strength calculates to 332.99997 and the game shows 332: values are rounded down, even when
          they miss a whole number by a hair.
        </li>
        <li>
          Twin weapons get no Strength bonus when two-handed (Sellsword Twinblades: 259 both ways). Whether Friede's
          Great Scythe counts as a twin weapon is not checked in game.
        </li>
        <li>
          The two screens round differently: the status screen rounds the total once, the weapon menu rounds each
          damage type and then adds them up. Long Sword 122.12 plus Crystal Magic Weapon 122.44 shows 244, not 245.
        </li>
        <li>A damage type scaling with a stat you don't meet drops to 60% of its base, with no scaling.</li>
      </ul>

      <h3>Weapon buffs</h3>
      <ul>
        <li>
          The common formula, base × spell buff / 100, does not match in-game values. The buffs on this site use a
          formula fitted to in-game readings instead.
        </li>
        <li>
          With a clutch ring, Lightning Blade from Yorshka's Chime showed 256, not the 257 that ×1.15 on the buff
          gives. Applying ×1.15 to the base and rounding down before scaling fits both catalysts tested. Rings are
          not yet part of the buff values.
        </li>
      </ul>

      <h3>Elsewhere</h3>
      <ul>
        <li>
          Heavy weapons start their next attack 2–4 frames late by a rule not in the game files, and two-handed R1
          can loop back to two different attacks: see <a href="#/info/dps">DPS inaccuracy</a>.
        </li>
        <li>
          Defense with empty armor slots does not add up per slot: see{' '}
          <a href="#/info/defense">Defense with empty armor slots</a>.
        </li>
      </ul>
    </section>
  );
}

/** How DPS is calculated, why some values are estimates (~) and by how much they can be off. */
export function DpsInfoPage() {
  return (
    <div class="info-page">
      <a class="back" href="#" onClick={(e) => { e.preventDefault(); history.back(); }}>← Back</a>
      <h2>DPS inaccuracy</h2>
      <p>
        Damage per second when you repeat an attack chain as fast as the game allows, with every next attack
        buffered, against the enemy chosen above the table (default: a typical enemy with defense 110 for every
        damage type and no absorption). The weapon list shows the highest of the weapon's chains; the weapon page
        shows each chain.
      </p>

      <h3>Data sources</h3>
      <ul>
        <li>Attack order (which attack follows which): the game's behavior script.</li>
        <li>Animations each attack plays: the game's behavior graph.</li>
        <li>Frames per attack and hit timing: the game's animation events.</li>
        <li>Motion values and each hit's physical type (slash, strike, thrust): the game's attack parameters.</li>
        <li>
          Enemy defense and absorption: the game's enemy parameters, with the area scaling of NG. Damage after defense
          uses the Dark Souls attack/defense curve as published in heyobi/ds3-frame-dps, with the unrounded attack
          power.
        </li>
        <li>
          Everything is read from the game files and checked against community frame data and motion values. It is
          not tested in game.
        </li>
      </ul>

      <h3>Known limitations</h3>
      <ul>
        <li>
          <strong>Heavy weapons</strong> (weight above 8.5): the next attack can start up to 4 frames earlier
          depending on weapon weight. The game decides how much internally; that rule is not in the game files. We
          use the middle.
        </li>
        <li>
          <strong>Two-handed R1</strong>: after the third attack the game continues with the second (most likely) or
          the first. We assume the second.
        </li>
        <li>
          <strong>Exact values</strong> (no ~) follow fully from the game files. For the 11 weapons with measured
          frame data they matched; in rare cases they can still be one game step (2 frames) off.
        </li>
        <li>
          <strong>Enemy defense</strong>: the defense formula matched in-game damage exactly in every hit tested (11
          hits on two bosses: low to high attack power, slash, strike, thrust, fire, two-handed, multi-hit and dual
          attacks). Enemies in NG+ or with buffs and debuffs have other values, which are not included.
        </li>
      </ul>

      <h3>Possible deviation</h3>
      <table class="credits-table">
        <thead>
          <tr>
            <th>Cause</th>
            <th>Usually</th>
            <th>At most</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Heavy weapon</td>
            <td>2–3%</td>
            <td>about 4%</td>
          </tr>
          <tr>
            <td>Two-handed R1 order</td>
            <td>about 1.5%</td>
            <td>10%</td>
          </tr>
          <tr>
            <td>Both together</td>
            <td>about 5%</td>
            <td>about 8%</td>
          </tr>
        </tbody>
      </table>
      <p>Hover a ~ value to see its possible range.</p>
    </div>
  );
}

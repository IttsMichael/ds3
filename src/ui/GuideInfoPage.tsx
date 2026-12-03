export function GuideInfoPage() {
  return (
    <section id="guide" class="info-page page-section">
      <h2>How it works</h2>
      <p>
        Everything is calculated in your browser from data read out of the game files (version 1.15.2). Your settings
        stay on this device, and each tab reopens the page you last had open in it. Hover a column header or a button
        for a short explanation.
      </p>

      <h3>Weapons</h3>
      <ul>
        <li>
          <strong>Stats and upgrade:</strong> enter Strength, Dexterity, Intelligence, Faith and Luck, and pick the
          upgrade level. Unique weapons (max +5) use half: +10 becomes +5.
        </li>
        <li>
          <strong>Table:</strong> attack power per damage type and in total, bleed, poison and frost buildup, scaling
          grades (hover one for its exact value), requirements, spell buff for catalysts and DPS. Each row is one
          weapon with one infusion. Click a header to sort; unmet requirements show in red.
        </li>
        <li>
          <strong>Filters:</strong> infusions and weapon classes on the left, and search by any words in any order
          (e.g. "sharp uchi").
        </li>
        <li>
          <strong>Toggles:</strong> Two-handed (Strength × 1.5, not for paired weapons), Requirements met (hide
          weapons you can't wield properly), Buffable only (can take resins and buff spells), Best infusion only (one
          row per weapon: highest DPS when sorted by DPS, otherwise highest total attack power) and Group by class
          (sort inside each weapon class).
        </li>
        <li>
          <strong>Enemy:</strong> the target for DPS. Pick a boss or enemy (NG values), the typical enemy (defense 110,
          no absorption), no defense, or enter defense and absorption yourself under Advanced. Tick Affect attack
          power to show the damage of one hit against that enemy instead of the menu value.
        </li>
        <li>
          <strong>Optimize stats:</strong> choose a starting class and the points you still have for Strength,
          Dexterity, Intelligence, Faith and Luck, then a weapon. It lists the best stat split per infusion, with the
          best resin or buff spell if you want it. Use applies those stats, Plan opens them in the build planner.
        </li>
        <li>
          <strong>Weapon page:</strong> click a weapon for its key numbers, a short summary with location and
          skill where there is one, every
          infusion with your stats, and DPS per attack chain (one- and two-handed R1 and R2, dual L1) with frames,
          motion values and the attacks that repeat. Optimize stats opens right on the page.
        </li>
        <li>
          Plan in a row opens the build planner with that weapon in the right hand.
        </li>
      </ul>

      <h3>Buffs, spells and rings</h3>
      <ul>
        <li>
          Lists of every weapon buff (resins and buff spells), every spell and every ring, with filters, search and
          sortable columns.
        </li>
        <li>
          Each item has its own page with its stats and effects. Buff pages show example values by catalyst and stat,
          spell pages the catalysts that cast them, ring pages every NG+ version.
        </li>
        <li>
          An i next to a value means it is simplified in the list; click it for the full effects. Rings: tick Show NG+
          versions to also list the +1, +2 and +3 rings.
        </li>
      </ul>

      <h3>Build planner</h3>
      <ul>
        <li>
          <strong>Character:</strong> class, gender, covenant, every attribute and Hollowing. The table shows each
          attribute's start value, levels added, ring bonus and total; a value on a soft cap of an equipped weapon is
          marked. Optimal picks the starting class with the lowest soul level for these stats.
        </li>
        <li>
          <strong>Equipment:</strong> three weapons per hand, grip, four rings, armor, spells (FP, slots and
          requirements; red when you can't cast it), quick items and ammunition.
        </li>
        <li>
          <strong>Results:</strong> attack rating of every equipped weapon, also with the rings' damage effects; soul
          level, HP, weight, poise and attunement slots; defense and absorption (also with the
          rings' damage-taken effects) and resistances.
          Low HP and Full HP switch on the rings that need them (Tearstone and Lloyd's rings).
        </li>
        <li>
          <strong>Optimize rings:</strong> fills all four ring slots for the highest damage or the highest defense,
          using base (NG) versions, and lists alternatives with their attack rating, damage taken and HP.
        </li>
        <li>
          <strong>Sharing:</strong> the build is saved on this device and in the page link; copy the link to share it.
          Reset starts a new build.
        </li>
        <li>Stamina, equip load, weapon skills and optimal armor are not calculated yet.</li>
      </ul>
    </section>
  );
}

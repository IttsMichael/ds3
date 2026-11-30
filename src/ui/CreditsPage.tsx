import { Icon, ICON_CHANGES, ICON_CREDITS, ICON_OWNER } from '../icons';

/** Credits for third-party assets used on the site. */
export function CreditsPage() {
  return (
    <div class="credits-page">
      <h2>Credits</h2>
      <p>
        Damage and status icons: original Dark Souls III interface icons, © {ICON_OWNER}. They are not openly licensed
        and are used only to identify the damage types. Dark Souls is a trademark of FromSoftware / Bandai Namco. This
        site is not affiliated with them.
      </p>
      <p>Changes: {ICON_CHANGES}</p>
      <p>
        Fonts: Inter (Rasmus Andersson) and Cinzel (Natanael Gama), both under the{' '}
        <a href="https://openfontlicense.org">SIL Open Font License 1.1</a>.
      </p>
      <p>
        DPS method, defense formula, main boss list, game archive and animation reading: ported from{' '}
        <a href="https://github.com/heyobi/ds3-frame-dps">heyobi/ds3-frame-dps</a> (MIT license). Animation event names:{' '}
        <a href="https://github.com/Meowmaritus/DSAnimStudio">DSAnimStudio</a> TAE template. Param layouts and enemy
        names: <a href="https://github.com/soulsmods/Paramdex">soulsmods/Paramdex</a>.
      </p>
      <p>
        GitHub icon in the header: "mark-github" from <a href="https://github.com/primer/octicons">GitHub Octicons</a>{' '}
        (MIT license), unchanged.
      </p>
      <table class="credits-table">
        <thead>
          <tr>
            <th>Icon</th>
            <th>Used for</th>
            <th>Original file</th>
            <th>Rights</th>
          </tr>
        </thead>
        <tbody>
          {ICON_CREDITS.map((c) => (
            <tr key={c.file}>
              <td><Icon name={c.file} label={c.usedFor} /></td>
              <td>{c.usedFor}</td>
              <td>{c.original}</td>
              <td>© {ICON_OWNER}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

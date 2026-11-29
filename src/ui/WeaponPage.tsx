import { useMemo } from 'preact/hooks';
import type { Weapon, Stats, LookupTables } from '../calc/types';
import { calculateAR, levelForWeapon } from '../calc/ar';
import { navigate } from './Router';

interface WeaponPageProps {
  weapon: Weapon;
  stats: Stats;
  upgradeLevel: number;
  twoHanding: boolean;
  tables: LookupTables;
}

export function WeaponPage({ weapon, stats, upgradeLevel, twoHanding, tables }: WeaponPageProps) {
  const level = levelForWeapon(weapon, upgradeLevel);
  const infusionResults = useMemo(() => {
    return Object.keys(weapon.infusions).map((name) => ({
      name,
      ar: calculateAR(weapon, name, stats, level, twoHanding, tables),
    }));
  }, [weapon, stats, level, twoHanding, tables]);

  return (
    <div class="weapon-page">
      <button class="back-btn" onClick={() => navigate('')}>
        ← Back
      </button>

      <h2>{weapon.name}</h2>

      <div class="weapon-info">
        <dl>
          <dt>Type</dt><dd>{weapon.weaponType}</dd>
          <dt>Weight</dt><dd>{weapon.weight}</dd>
          <dt>Requirements</dt>
          <dd>
            STR {weapon.requirements.str} / DEX {weapon.requirements.dex}
            {weapon.requirements.int > 0 && ` / INT ${weapon.requirements.int}`}
            {weapon.requirements.fth > 0 && ` / FTH ${weapon.requirements.fth}`}
          </dd>
        </dl>
      </div>

      <h3>Attack Rating at +{level}{weapon.maxUpgrade === 5 && ' (max +5: half the selected level)'}</h3>
      <table class="infusion-table">
        <thead>
          <tr>
            <th>Infusion</th>
            <th>Total</th>
            <th>Phys</th>
            <th>Mag</th>
            <th>Fire</th>
            <th>Ltn</th>
            <th>Dark</th>
          </tr>
        </thead>
        <tbody>
          {infusionResults.map(({ name, ar }) => (
            <tr key={name}>
              <td>{name}</td>
              <td class="ar-col">{ar.total}</td>
              <td>{ar.perType.physical || ''}</td>
              <td>{ar.perType.magic || ''}</td>
              <td>{ar.perType.fire || ''}</td>
              <td>{ar.perType.lightning || ''}</td>
              <td>{ar.perType.dark || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

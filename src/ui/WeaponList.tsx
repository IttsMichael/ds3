import { useState, useMemo } from 'preact/hooks';
import type { Weapon, Stats, LookupTables } from '../calc/types';
import { calculateAR, levelForWeapon, type ARResult } from '../calc/ar';
import { navigate } from './Router';

interface WeaponListProps {
  weapons: Weapon[];
  stats: Stats;
  upgradeLevel: number;
  twoHanding: boolean;
  tables: LookupTables;
}

interface RankedWeapon {
  weapon: Weapon;
  bestInfusion: string;
  level: number;
  ar: ARResult;
}

const WEAPON_TYPES = [
  'All',
  'Dagger',
  'Straight Sword',
  'Greatsword',
  'Ultra Greatsword',
  'Curved Sword',
  'Curved Greatsword',
  'Katana',
  'Thrusting Sword',
  'Hammer',
  'Great Hammer',
  'Fist',
  'Claw',
  'Axe',
  'Greataxe',
  'Spear',
  'Pike',
  'Halberd',
  'Reaper',
  'Whip',
  'Bow',
  'Greatbow',
  'Crossbow',
  'Staff',
  'Flame',
  'Talisman',
  'Chime',
];

export function WeaponList({ weapons, stats, upgradeLevel, twoHanding, tables }: WeaponListProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [infusionFilter, setInfusionFilter] = useState('Best');

  const ranked = useMemo(() => {
    const results: RankedWeapon[] = [];

    for (const weapon of weapons) {
      const level = levelForWeapon(weapon, upgradeLevel);
      let bestInfusion = '';
      let bestAR: ARResult = { total: 0, perType: { physical: 0, magic: 0, fire: 0, lightning: 0, dark: 0 } };

      const infusionNames = Object.keys(weapon.infusions);
      if (infusionFilter !== 'Best') {
        // Filter to specific infusion
        if (infusionNames.includes(infusionFilter)) {
          bestAR = calculateAR(weapon, infusionFilter, stats, level, twoHanding, tables);
          bestInfusion = infusionFilter;
        } else {
          continue; // weapon doesn't have this infusion
        }
      } else {
        // Find best infusion by total AR
        for (const name of infusionNames) {
          const ar = calculateAR(weapon, name, stats, level, twoHanding, tables);
          if (ar.total > bestAR.total) {
            bestAR = ar;
            bestInfusion = name;
          }
        }
      }

      if (bestAR.total > 0) {
        results.push({ weapon, bestInfusion, level, ar: bestAR });
      }
    }

    results.sort((a, b) => b.ar.total - a.ar.total);
    return results;
  }, [weapons, stats, upgradeLevel, twoHanding, tables, infusionFilter]);

  const filtered = useMemo(() => {
    let list = ranked;
    if (typeFilter !== 'All') {
      list = list.filter((r) => r.weapon.weaponType === typeFilter);
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((r) => r.weapon.name.toLowerCase().includes(q));
    }
    return list;
  }, [ranked, typeFilter, search]);

  // Collect available infusions from weapons
  const infusionNames = useMemo(() => {
    const names = new Set<string>();
    for (const w of weapons) {
      for (const name of Object.keys(w.infusions)) {
        names.add(name);
      }
    }
    return ['Best', ...Array.from(names).sort()];
  }, [weapons]);

  return (
    <div class="weapon-list">
      <div class="filters">
        <input
          type="text"
          class="search-input"
          placeholder="Search weapons..."
          value={search}
          onInput={(e) => setSearch((e.target as HTMLInputElement).value)}
        />
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter((e.target as HTMLSelectElement).value)}
        >
          {WEAPON_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <select
          value={infusionFilter}
          onChange={(e) => setInfusionFilter((e.target as HTMLSelectElement).value)}
        >
          {infusionNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>

      <table class="weapon-table">
        <thead>
          <tr>
            <th class="rank-col">#</th>
            <th class="name-col">Weapon</th>
            <th class="type-col">Type</th>
            <th class="infusion-col">Infusion</th>
            <th class="ar-col">AR</th>
            <th class="phys-col">Phys</th>
            <th class="mag-col">Mag</th>
            <th class="fire-col">Fire</th>
            <th class="ltn-col">Ltn</th>
            <th class="dark-col">Dark</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((r, i) => (
            <tr
              key={r.weapon.id}
              class="weapon-row"
              onClick={() => navigate(`weapon/${r.weapon.slug}`)}
            >
              <td class="rank-col">{i + 1}</td>
              <td class="name-col">{r.weapon.name} +{r.level}</td>
              <td class="type-col">{r.weapon.weaponType}</td>
              <td class="infusion-col">{r.bestInfusion}</td>
              <td class="ar-col">{r.ar.total}</td>
              <td class="phys-col">{r.ar.perType.physical || ''}</td>
              <td class="mag-col">{r.ar.perType.magic || ''}</td>
              <td class="fire-col">{r.ar.perType.fire || ''}</td>
              <td class="ltn-col">{r.ar.perType.lightning || ''}</td>
              <td class="dark-col">{r.ar.perType.dark || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {filtered.length === 0 && (
        <p class="no-results">No weapons found. {weapons.length === 0 ? 'Run the extraction scripts to load weapon data.' : ''}</p>
      )}
    </div>
  );
}

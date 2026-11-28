import type {
  Weapon,
  Ring,
  CalcCorrectGraphEntry,
  ReinforceEntry,
  AttackElementCorrectEntry,
  LookupTables,
} from './calc/types';

// JSON imports — these are bundled by Vite at build time.
// The files must exist before building; during development with
// placeholder data, `npm run dev` will hot-reload when they change.
import weaponsData from '../data/weapons.json';
import ringsData from '../data/rings.json';
import calcCorrectGraphData from '../data/calcCorrectGraph.json';
import reinforceData from '../data/reinforceParamWeapon.json';
import attackElementCorrectData from '../data/attackElementCorrect.json';

export const weapons: Weapon[] = weaponsData as Weapon[];
export const rings: Ring[] = ringsData as Ring[];

export const lookupTables: LookupTables = {
  calcCorrectGraph: calcCorrectGraphData as Record<string, CalcCorrectGraphEntry>,
  reinforceParamWeapon: reinforceData as Record<string, ReinforceEntry>,
  attackElementCorrect: attackElementCorrectData as Record<string, AttackElementCorrectEntry>,
};

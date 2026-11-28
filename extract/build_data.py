#!/usr/bin/env python3
"""
Transform raw extracted param tables into UI-ready JSON files.

Reads from data/raw/*.json (output of extract_params.py) plus Paramdex
name files, and produces:
  - data/weapons.json       (denormalized weapon data with all infusions)
  - data/rings.json          (ring data with parsed effects)
  - data/calcCorrectGraph.json
  - data/reinforceParamWeapon.json
  - data/attackElementCorrect.json

Usage:
    python extract/build_data.py <paramdex_dir>

Example:
    python extract/build_data.py ~/Paramdex
"""

import json
import sys
from pathlib import Path

RAW_DIR = Path(__file__).parent.parent / "data" / "raw"
OUT_DIR = Path(__file__).parent.parent / "data"

# Infusion types by offset from base weapon ID
INFUSION_OFFSETS = {
    0: "Normal",
    100: "Heavy",
    200: "Sharp",
    300: "Refined",
    400: "Simple",
    500: "Crystal",
    600: "Fire",
    700: "Chaos",
    800: "Lightning",
    900: "Deep",
    1000: "Dark",
    1100: "Poison",
    1200: "Blood",
    1300: "Raw",
    1400: "Blessed",
    1500: "Hollow",
}

# Weapon category ID -> display name
WEAPON_CATEGORIES = {
    0: "Dagger",
    1: "Straight Sword",
    2: "Greatsword",
    3: "Ultra Greatsword",
    4: "Curved Sword",
    5: "Curved Greatsword",
    6: "Katana",
    7: "Thrusting Sword",
    8: "Hammer",
    9: "Great Hammer",
    10: "Fist",
    11: "Spear",
    12: "Halberd",
    13: "Reaper",
    14: "Whip",
    15: "Axe",
    16: "Greataxe",
    17: "Dagger",  # duplicate? Some sources list differently
    18: "Bow",
    19: "Greatbow",
    20: "Crossbow",
    21: "Staff",
    22: "Pyromancy Flame",
    23: "Talisman",
    24: "Sacred Chime",
    # Shields
    25: "Small Shield",
    26: "Shield",
    27: "Greatshield",
    28: "Torch",
}


def load_raw(name: str) -> dict:
    path = RAW_DIR / f"{name}.json"
    if not path.exists():
        print(f"Error: {path} not found. Run extract_params.py first.")
        sys.exit(1)
    with open(path) as f:
        return json.load(f)


def load_names(paramdex_dir: Path, table_name: str) -> dict[int, str]:
    """Load name mappings from Paramdex Names directory."""
    names_path = paramdex_dir / "DS3" / "Names" / f"{table_name}.txt"
    names = {}
    if names_path.exists():
        for line in names_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            # Format: "id name" (space-separated, ID first)
            parts = line.split(" ", 1)
            if len(parts) == 2:
                try:
                    names[int(parts[0])] = parts[1]
                except ValueError:
                    continue
    return names


def build_calc_correct_graph(raw: dict) -> dict:
    """Build lookup table for CalcCorrectGraph."""
    result = {}
    for row_id, row in raw.items():
        entry = {
            "maxVal": [
                row.get("stageMaxVal0", 0),
                row.get("stageMaxVal1", 0),
                row.get("stageMaxVal2", 0),
                row.get("stageMaxVal3", 0),
                row.get("stageMaxVal4", 0),
            ],
            "maxGrowVal": [
                row.get("stageMaxGrowVal0", 0),
                row.get("stageMaxGrowVal1", 0),
                row.get("stageMaxGrowVal2", 0),
                row.get("stageMaxGrowVal3", 0),
                row.get("stageMaxGrowVal4", 0),
            ],
            "adjPt": [
                row.get("adjPt_maxGrowVal0", 0),
                row.get("adjPt_maxGrowVal1", 0),
                row.get("adjPt_maxGrowVal2", 0),
                row.get("adjPt_maxGrowVal3", 0),
                row.get("adjPt_maxGrowVal4", 0),
            ],
        }
        result[row_id] = entry
    return result


def build_reinforce_param(raw: dict) -> dict:
    """Build lookup table for ReinforceParamWeapon."""
    result = {}
    for row_id, row in raw.items():
        entry = {
            "atkRates": {
                "physical": row.get("physicsAtkRate", 1.0),
                "magic": row.get("magicAtkRate", 1.0),
                "fire": row.get("fireAtkRate", 1.0),
                "lightning": row.get("thunderAtkRate", 1.0),
                "dark": row.get("darkAtkRate", 1.0),
            },
            "scalingRates": {
                "str": row.get("correctStrengthRate", 1.0),
                "dex": row.get("correctAgilityRate", 1.0),
                "int": row.get("correctMagicRate", 1.0),
                "fth": row.get("correctFaithRate", 1.0),
            },
        }
        result[row_id] = entry
    return result


def build_attack_element_correct(raw: dict) -> dict:
    """Build lookup table for AttackElementCorrectParam.

    The first 32 fields are single-bit boolean flags packed into a u32.
    After deduplication in extraction, they're named: 0x00, 0x00_1, ..., 0x00_31
    The first 25 bits form a 5x5 matrix:
      Rows = damage types: physical, magic, fire, lightning, dark
      Cols = stats: str, dex, int, fth, lck
    Bit index = damageType * 5 + stat

    NOTE: This ordering needs verification against in-game values.
    If AR calculations don't match, this is the likely culprit (see plan risks).
    """
    DAMAGE_TYPES = ["physical", "magic", "fire", "lightning", "dark"]
    STATS = ["str", "dex", "int", "fth", "lck"]

    result = {}
    for row_id, row in raw.items():
        # Read the 25 boolean flags from the deduplicated field names
        flags = []
        for i in range(25):
            key = "0x00" if i == 0 else f"0x00_{i}"
            flags.append(bool(row.get(key, 0)))

        entry = {}
        for d_idx, dmg in enumerate(DAMAGE_TYPES):
            stat_flags = {}
            for s_idx, stat in enumerate(STATS):
                bit_idx = d_idx * 5 + s_idx
                stat_flags[stat] = flags[bit_idx] if bit_idx < len(flags) else False
            entry[dmg] = stat_flags
        result[row_id] = entry
    return result


def build_weapons(
    raw_weapons: dict,
    weapon_names: dict[int, str],
) -> list[dict]:
    """Build denormalized weapons.json.

    Groups infusion variants under their base weapon. Each base weapon
    has an ID that's a multiple of 1000000 + a weapon index. Infused
    variants are at base + infusion_offset.
    """
    # First, group weapons by base ID
    # Base weapon IDs: the originEquipWep fields or we can detect by pattern
    # A weapon row is a "base" if its ID modulo 100 == 0 and it has base damage
    # Actually, we should use originEquipWep to find infusion relationships

    # Collect all weapons, keyed by ID
    all_weapons = {}
    for row_id_str, row in raw_weapons.items():
        row_id = int(row_id_str)
        all_weapons[row_id] = row

    # Find base weapons: those whose IDs are referenced by origin fields,
    # or which have a "normal" infusion pattern.
    # Base weapon IDs typically end in 00 within their range (e.g., 3000000 for Long Sword)
    # Infused variants are base_id + infusion_offset

    # Strategy: iterate all weapon IDs, find those that look like base weapons
    # (ID % 10000 < 100), then look for infused variants at known offsets
    weapons = []
    seen_ids = set()

    for row_id in sorted(all_weapons.keys()):
        # Skip if already processed as an infusion variant
        if row_id in seen_ids:
            continue

        row = all_weapons[row_id]

        # Skip weapons with no base physical damage and no other damage
        # (usually dummy/unused entries)
        has_damage = any(
            row.get(f, 0) > 0
            for f in ["atkBasePhysics", "atkBaseMagic", "atkBaseFire",
                       "atkBaseThunder", "atkBaseDark"]
        )
        if not has_damage:
            continue

        # Skip if not a real weapon (check for valid category)
        wep_cat = row.get("weaponCategory", -1)
        if wep_cat not in WEAPON_CATEGORIES:
            continue

        name = weapon_names.get(row_id, f"Weapon {row_id}")

        # Build infusions dict
        infusions = {}
        base_offset = row_id % 10000

        # Check this weapon and known infusion offsets
        for inf_offset, inf_name in INFUSION_OFFSETS.items():
            variant_id = row_id + inf_offset - base_offset + base_offset
            # Actually, infused variants are at base_id + offset
            # where base_id = row_id for the Normal variant
            variant_id = row_id + inf_offset
            if inf_offset == 0:
                variant_id = row_id

            variant = all_weapons.get(variant_id)
            if variant is None:
                continue

            # Only include if this variant has the same weapon category
            if variant.get("weaponCategory", -1) != wep_cat:
                continue

            seen_ids.add(variant_id)
            infusions[inf_name] = _extract_infusion_data(variant)

        if not infusions:
            continue

        weapon = {
            "id": row_id,
            "name": name,
            "weaponType": WEAPON_CATEGORIES.get(wep_cat, f"Unknown ({wep_cat})"),
            "weight": round(row.get("weight", 0), 1),
            "requirements": {
                "str": row.get("properStrength", 0),
                "dex": row.get("properAgility", 0),
                "int": row.get("properMagic", 0),
                "fth": row.get("properFaith", 0),
            },
            "infusions": infusions,
        }
        weapons.append(weapon)

    return weapons


def _extract_infusion_data(row: dict) -> dict:
    """Extract damage/scaling/link data for one weapon infusion variant."""
    return {
        "baseDamage": {
            "physical": row.get("atkBasePhysics", 0),
            "magic": row.get("atkBaseMagic", 0),
            "fire": row.get("atkBaseFire", 0),
            "lightning": row.get("atkBaseThunder", 0),
            "dark": row.get("atkBaseDark", 0),
        },
        "scaling": {
            "str": row.get("correctStrength", 0),
            "dex": row.get("correctAgility", 0),
            "int": row.get("corretMagic", 0),  # Paramdex typo preserved
            "fth": row.get("corretFaith", 0),   # Paramdex typo preserved
            "lck": row.get("correctLuck", 0),
        },
        "reinforceId": row.get("reinforceTypeId", 0),
        "calcCorrectGraphIds": {
            "physical": row.get("CalcCorrectVal0", 0),
            "magic": row.get("CalcCorrectVal1", 0),
            "fire": row.get("CalcCorrectVal2", 0),
            "lightning": row.get("CalcCorrectVal3", 0),
            "dark": row.get("CalcCorrectVal4", 0),
        },
        "attackElementCorrectId": row.get("attackElementCorrectId", 0),
    }


def build_rings(
    raw_accessories: dict,
    raw_sp_effects: dict,
    ring_names: dict[int, str],
) -> list[dict]:
    """Build rings.json with parsed effects."""
    rings = []

    for row_id_str, row in raw_accessories.items():
        row_id = int(row_id_str)

        sp_id = row.get("refId0", -1)
        if sp_id <= 0:
            continue

        name = ring_names.get(row_id, f"Ring {row_id}")

        effects = {}
        sp = raw_sp_effects.get(str(sp_id), {})
        if sp:
            effects = _parse_ring_effects(sp)

        ring = {
            "id": row_id,
            "name": name,
            "weight": round(row.get("weight", 0), 1),
            "spEffectId": sp_id,
            "effects": effects,
        }
        rings.append(ring)

    return rings


def _parse_ring_effects(sp: dict) -> dict:
    """Parse SpEffectParam fields into human-readable ring effects."""
    effects = {}

    # Stat boosts (flat additions)
    stat_fields = {
        "str": "Strength",
        "dex": "Dexterity",
        "int": "Intelligence",
        "fth": "Faith",
        "lck": "Luck",
        "vig": "Vigor",
        "att": "Attunement",
        "end": "Endurance",
        "vit": "Vitality",
    }
    for short, field in stat_fields.items():
        val = sp.get(field, 0)
        if val and val != 0:
            effects[short] = val

    # Attack rate multipliers
    atk_rate_fields = {
        "physAtkRate": "physAtkRate",
        "magAtkRate": "magicAtkRate",
        "fireAtkRate": "fireAtkRate",
        "ltnAtkRate": "thunderAtkRate",
        "darkAtkRate": "darkAttackPowerRate",
    }
    for key, field in atk_rate_fields.items():
        val = sp.get(field, 1.0)
        if val and val != 1.0:
            effects[key] = round(val, 4)

    return effects


def slugify(name: str) -> str:
    """Convert weapon/ring name to URL slug."""
    return name.lower().replace("'", "").replace(" ", "-").replace("---", "-")


def main():
    if len(sys.argv) < 2:
        print("Usage: python extract/build_data.py <paramdex_dir>")
        sys.exit(1)

    paramdex_dir = Path(sys.argv[1]).expanduser()

    print("Loading raw param tables...")
    raw_weapons = load_raw("EquipParamWeapon")
    raw_reinforce = load_raw("ReinforceParamWeapon")
    raw_calc_correct = load_raw("CalcCorrectGraph")
    raw_atk_elem = load_raw("AttackElementCorrectParam")
    raw_sp_effects = load_raw("SpEffectParam")
    raw_accessories = load_raw("EquipParamAccessory")

    print("Loading names from Paramdex...")
    weapon_names = load_names(paramdex_dir, "EquipParamWeapon")
    ring_names = load_names(paramdex_dir, "EquipParamAccessory")
    print(f"  {len(weapon_names)} weapon names, {len(ring_names)} ring names")

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print("Building lookup tables...")
    calc_graph = build_calc_correct_graph(raw_calc_correct)
    with open(OUT_DIR / "calcCorrectGraph.json", "w") as f:
        json.dump(calc_graph, f, indent=2)
    print(f"  calcCorrectGraph.json: {len(calc_graph)} entries")

    reinforce = build_reinforce_param(raw_reinforce)
    with open(OUT_DIR / "reinforceParamWeapon.json", "w") as f:
        json.dump(reinforce, f, indent=2)
    print(f"  reinforceParamWeapon.json: {len(reinforce)} entries")

    atk_elem = build_attack_element_correct(raw_atk_elem)
    with open(OUT_DIR / "attackElementCorrect.json", "w") as f:
        json.dump(atk_elem, f, indent=2)
    print(f"  attackElementCorrect.json: {len(atk_elem)} entries")

    print("Building weapons.json...")
    weapons = build_weapons(raw_weapons, weapon_names)
    # Add slug for URL routing
    for w in weapons:
        w["slug"] = slugify(w["name"])
    with open(OUT_DIR / "weapons.json", "w") as f:
        json.dump(weapons, f, indent=2, ensure_ascii=False)
    print(f"  weapons.json: {len(weapons)} weapons")

    print("Building rings.json...")
    rings = build_rings(raw_accessories, raw_sp_effects, ring_names)
    for r in rings:
        r["slug"] = slugify(r["name"])
    with open(OUT_DIR / "rings.json", "w") as f:
        json.dump(rings, f, indent=2, ensure_ascii=False)
    print(f"  rings.json: {len(rings)} rings")

    print("Done!")


if __name__ == "__main__":
    main()

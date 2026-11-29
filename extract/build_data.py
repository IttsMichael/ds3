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

# displayTypeId values of paired weapons (fists, claws, twin weapons).
# These ids are the menu weapon-type entries; the set matches every weapon
# soulsplanner treats as paired, and the in-game reading that two-handing
# Sellsword Twinblades does not change its AR. 121 (Friede's Great Scythe
# only) is not paired there; that is unverified in game.
PAIRED_DISPLAY_TYPES = {35, 37, 101, 103, 105, 107, 109, 111, 113, 115, 117, 119, 133}

# Weapon type derived from sortId prefix (sortId // 10000).
# More reliable than weaponCategory which uses broad groupings.
SORT_PREFIX_TO_TYPE = {
    4: "Dagger",
    5: "Straight Sword",
    6: "Greatsword",
    7: "Ultra Greatsword",
    8: "Curved Sword",
    9: "Piercing Sword",
    10: "Curved Greatsword",
    11: "Thrusting Sword",
    12: "Katana",
    13: "Axe",
    14: "Greataxe",
    15: "Hammer",
    16: "Great Hammer",
    17: "Spear",
    18: "Pike",
    19: "Halberd",
    20: "Reaper",
    21: "Whip",
    22: "Fist",
    23: "Claw",
    24: "Bow",
    25: "Greatbow",
    26: "Crossbow",
    27: "Staff",
    28: "Flame",
    29: "Talisman",
    30: "Chime",
    31: "Torch",
    # Shields (50-52) are excluded from phase 1.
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
                # Paramdex names this field "StabilityAtkRate", but it is the
                # luck scaling multiplier: it fits soulsplanner on every
                # luck-scaling weapon (1.5 for Hollow +10, 1.4 for unique +5).
                "lck": row.get("StabilityAtkRate", 1.0),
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


def max_upgrade(reinforce_id: int, raw_reinforce: dict) -> int:
    """Highest upgrade level that has a ReinforceParamWeapon row."""
    level = 0
    while str(reinforce_id + level + 1) in raw_reinforce and level < 10:
        level += 1
    return level


def build_weapons(
    raw_weapons: dict,
    weapon_names: dict[int, str],
    raw_reinforce: dict,
    raw_sp_effects: dict,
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

        # Classify weapon type from sortId prefix
        sort_id = row.get("sortId", 0)
        sort_prefix = sort_id // 10000
        weapon_type = SORT_PREFIX_TO_TYPE.get(sort_prefix)
        if weapon_type is None:
            continue

        name = weapon_names.get(row_id, f"Weapon {row_id}")

        # Build infusions dict
        infusions = {}

        # Check this weapon and known infusion offsets
        for inf_offset, inf_name in INFUSION_OFFSETS.items():
            variant_id = row_id + inf_offset
            if inf_offset == 0:
                variant_id = row_id

            variant = all_weapons.get(variant_id)
            if variant is None:
                continue

            seen_ids.add(variant_id)
            infusions[inf_name] = _extract_infusion_data(variant, raw_reinforce, raw_sp_effects)

        if not infusions:
            continue

        levels = {max_upgrade(i["reinforceId"], raw_reinforce) for i in infusions.values()}
        if len(levels) != 1:
            raise ValueError(f"{name}: infusions have different max levels {levels}")

        weapon = {
            "id": row_id,
            "name": name,
            "weaponType": weapon_type,
            "sortId": sort_id,  # in-game menu order
            "weight": round(row.get("weight", 0), 1),
            "maxUpgrade": levels.pop(),
            "paired": row.get("displayTypeId") in PAIRED_DISPLAY_TYPES,
            # isEnhance: can take resins and weapon buff spells. Matches
            # soulsplanner's "Buffable only" filter (e.g. Butcher Knife no,
            # Dragonslayer's Axe yes despite its lightning damage).
            "buffable": bool(row.get("isEnhance")),
            "castsSpells": bool(
                row.get("enableMagic") or row.get("enableMiracle") or row.get("enablePyromancy")
            ),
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


STATUS_FIELDS = {"bleed": "registBlood", "poison": "registPoison", "frost": "registFrost"}


def _status_by_level(row: dict, raw_reinforce: dict, raw_sp_effects: dict) -> list[dict]:
    """Base status buildup per upgrade level, before luck scaling.

    Each spEffectBehaviorId slot plus the reinforce row's spEffectId offset
    points to a SpEffectParam row. For each status the first slot that has
    it counts (Great Corvian Scythe has a second bleed slot that soulsplanner
    ignores).
    """
    out = []
    reinforce_id = row.get("reinforceTypeId", 0)
    for level in range(max_upgrade(reinforce_id, raw_reinforce) + 1):
        rp = raw_reinforce[str(reinforce_id + level)]
        status = {}
        for slot in range(3):
            effect_id = row.get(f"spEffectBehaviorId{slot}", -1)
            if effect_id <= 0:
                continue
            sp = raw_sp_effects.get(str(effect_id + rp.get(f"spEffectId{slot + 1}", 0)), {})
            for key, field in STATUS_FIELDS.items():
                if key not in status and sp.get(field, 0) > 0:
                    status[key] = sp[field]
        out.append(status)
    return out


def _extract_infusion_data(row: dict, raw_reinforce: dict, raw_sp_effects: dict) -> dict:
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
        # CalcCorrectGraph id per damage type. Paramdex names only the
        # physical one (correctType); the others are unnamed u8 fields.
        # Mapping fits soulsplanner on every weapon/infusion (e.g. Chaos sets
        # Unk22 = fire curve 4, Dark sets Unk26 = dark curve 4). The
        # CalcCorrectVal* f32 fields are NOT curve ids (15.0 on every row).
        # Spell buff uses the magic curve for Int and lightning curve for Fth.
        "calcCorrectGraphIds": {
            "physical": row.get("correctType", 0),
            "magic": row.get("Unk21", 0),
            "fire": row.get("Unk22", 0),
            "lightning": row.get("Unk23", 0),
            "dark": row.get("Unk26", 0),
        },
        "attackElementCorrectId": row.get("attackElementCorrectId", 0),
        "statusByLevel": _status_by_level(row, raw_reinforce, raw_sp_effects),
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
    weapons = build_weapons(raw_weapons, weapon_names, raw_reinforce, raw_sp_effects)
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

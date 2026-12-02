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
  - data/classes.json         (starting classes: soul level and damage stats)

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
            # default physical damage type (0 standard, 1 slash, 2 strike, 3 thrust)
            "physType": _phys_type(4, row),
            # isEnhance: can take resins and weapon buff spells. Matches
            # soulsplanner's "Buffable only" filter (e.g. Butcher Knife no,
            # Dragonslayer's Axe yes despite its lightning damage).
            "buffable": bool(row.get("isEnhance")),
            "castsSpells": bool(
                row.get("enableMagic") or row.get("enableMiracle") or row.get("enablePyromancy")
            ),
            # spell kinds this catalyst casts (for buff spells cast from the other hand)
            "casts": [k for k, f in SPELL_KINDS if row.get(f)],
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
        # isEnhance differs per infusion: elemental infusions can't take buffs
        "buffable": bool(row.get("isEnhance")),
        "statusByLevel": _status_by_level(row, raw_reinforce, raw_sp_effects),
    }


SPELL_KINDS = [("sorcery", "enableMagic"), ("miracle", "enableMiracle"), ("pyromancy", "enablePyromancy")]

# Weapon buffs: (name, SpEffectParam id, Magic param id or None for consumables).
# Names from Paramdex EquipParamGoods; SpEffect ids from Paramdex SpEffectParam
# names (spells: 100000000 + goods id). Status buffs build up per hit through
# atkOccurenceSpEffectId; Hidden Weapon only makes the weapon invisible.
WEAPON_BUFFS = [
    ("Charcoal Pine Resin", 2100, None),
    ("Charcoal Pine Bundle", 2110, None),
    ("Gold Pine Resin", 2120, None),
    ("Gold Pine Bundle", 2130, None),
    ("Pale Pine Resin", 2190, None),
    ("Human Pine Resin", 2170, None),
    ("Rotten Pine Resin", 2150, None),
    ("Carthus Rouge", 2180, None),
    ("Magic Weapon", 101310000, 1310000),
    ("Great Magic Weapon", 101311000, 1311000),
    ("Crystal Magic Weapon", 101312000, 1312000),
    ("Frozen Weapon", 101313000, 1313000),
    ("Hidden Weapon", 101340000, 1340000),
    ("Carthus Flame Arc", 102435000, 2435000),
    ("Lightning Blade", 103590000, 3590000),
    ("Darkmoon Blade", 103591000, 3591000),
    ("Dark Blade", 103640000, 3640000),
    ("Blessed Weapon", 103760000, 3760000),
]

# Magic ezStateBehaviorType: 0 sorcery, 1 miracle, 2 pyromancy (fits every spell above)
MAGIC_KINDS = {0: "sorcery", 1: "miracle", 2: "pyromancy"}

BUFF_STATUS = [("poison", "registPoison"), ("bleed", "registBlood"), ("frost", "registFrost")]

BUFF_ELEMENTS = [("magic", "magicAtkPower"), ("fire", "fireAtkPower"), ("lightning", "thunderAtkPower"), ("dark", "darkAtkPower")]


def build_weapon_buffs(raw_sp_effects: dict, raw_magic: dict) -> list[dict]:
    """weaponBuffs.json. Added AR = base × (1 + INT part/100 if scalesInt)
    × (1 + FTH part/100 if scalesFth), parts = the catalyst's spell buff terms
    (fitted to in-game readings, see src/calc/weaponBuff.ts)."""
    out = []
    for name, sp_id, magic_id in WEAPON_BUFFS:
        sp = raw_sp_effects[str(sp_id)]
        assert sp["wepParamChange"] == 1, name
        elements = [(e, sp[f]) for e, f in BUFF_ELEMENTS if sp[f]]
        assert len(elements) <= 1, name
        status = None
        if sp["atkOccurenceSpEffectId"] > 0:
            hit = raw_sp_effects[str(sp["atkOccurenceSpEffectId"])]
            found = [(t, hit[f]) for t, f in BUFF_STATUS if hit[f]]
            assert len(found) == 1, name
            status = {"type": found[0][0], "buildup": found[0][1]}
        buff = {
            "name": name,
            "slug": slugify(name),
            "spEffectId": sp_id,
            "kind": "consumable",
            "element": elements[0][0] if elements else None,
            "base": elements[0][1] if elements else 0,
            "physRate": round(sp["physAtkPowerRate"], 4),
            "scalesInt": bool(sp["bAdjustMagicAbility"]) and bool(elements),
            "scalesFth": bool(sp["bAdjustFaithAbility"]) and bool(elements),
            "duration": sp["effectEndurance"],
            "requirements": {"int": 0, "fth": 0},
            # buildup per hit for status buffs
            "status": status,
            # spells: FP cost and attunement slots
            "fpCost": None,
            "slots": None,
        }
        if magic_id is not None:
            m = raw_magic[str(magic_id)]
            buff["kind"] = MAGIC_KINDS[m["ezStateBehaviorType"]]
            buff["requirements"] = {"int": m["requirementIntellect"], "fth": m["requirementFaith"]}
            buff["fpCost"] = m["refIdFpCost1"]
            buff["slots"] = m["slotLength"]
        out.append(buff)
    return out


# Other buffs for the Buffs info page only (never the calculator):
# (name, SpEffectParam id, kind, Magic or EquipParamGoods id, category, skill).
# Spells: SpEffect 100000000 + Magic id. Items: EquipParamGoods refId1.
# Weapon arts: SpEffect named after the art in Paramdex; skill = the skill name
# in weaponNotes.json (the page lists those weapons), or the weapon's own name.
OTHER_BUFFS = [
    # damage
    ("Power Within", 102440000, "pyromancy", 2440000, "damage", None),
    ("Sacred Oath", 103563000, "miracle", 3563000, "damage", None),
    ("Carthus Beacon", 102650000, "pyromancy", 2650000, "damage", None),
    ("Deep Protection", 103770000, "miracle", 3770000, "damage", None),
    ("Warcry", 1062301, "weapon art", None, "damage", "Warcry"),
    ("Sharpen (Butcher Knife)", 130070720, "weapon art", None, "damage", "Butcher Knife"),
    ("Sharpen (Great Machete)", 130160501, "weapon art", None, "damage", "Great Machete"),
    ("Steady Chant", 120500, "weapon art", None, "damage", "Steady Chant"),
    ("Steady Chant (Sage's Crystal Staff)", 130131601, "weapon art", None, "damage", "Sage's Crystal Staff"),
    ("Chant from the Depths", 130134201, "weapon art", None, "damage", "Chant from the Depths"),
    ("Awakening", 130120701, "weapon art", None, "damage", "Awakening"),
    ("Oath of Sunlight", 130021100, "weapon art", None, "damage", "Oath of Sunlight"),
    ("Lothric War Banner", 130092510, "weapon art", None, "damage", "Lothric War Banner"),
    # weapon buffs from weapon arts
    ("Stance of Judgment", 130061702, "weapon art", None, "weapon", "Stance of Judgment"),
    ("Profaned Flame", 130061801, "weapon art", None, "weapon", "Profaned Flame"),
    ("Elfriede's Blackflame", 130022401, "weapon art", None, "weapon", "Elfriede's Blackflame"),
    ("Falling Bolt", 130091601, "weapon art", None, "weapon", "Dragonslayer Swordspear"),
    ("Ember (Firelink Greatsword)", 130063401, "weapon art", None, "weapon", "Firelink Greatsword"),
    ("Ember (Ringed Knight Spear)", 1092401, "weapon art", None, "weapon", "Ringed Knight Spear"),
    ("Flame of Lorian", 130069501, "weapon art", None, "weapon", "Flame of Lorian"),
    # defense
    ("Magic Shield", 101330000, "sorcery", 1330000, "defense", None),
    ("Great Magic Shield", 101331000, "sorcery", 1331000, "defense", None),
    ("Iron Flesh", 102430000, "pyromancy", 2430000, "defense", None),
    ("Flash Sweat", 102431000, "pyromancy", 2431000, "defense", None),
    ("Profuse Sweat", 102562000, "pyromancy", 2562000, "defense", None),
    ("Magic Barrier", 103560000, "miracle", 3560000, "defense", None),
    ("Great Magic Barrier", 103561000, "miracle", 3561000, "defense", None),
    ("Tears of Denial", 103520000, "miracle", 3520000, "defense", None),
    ("Blue Bug Pellet", 3910, "item", 458, "defense", None),
    ("Red Bug Pellet", 3920, "item", 459, "defense", None),
    ("Yellow Bug Pellet", 3930, "item", 460, "defense", None),
    ("Black Bug Pellet", 3940, "item", 461, "defense", None),
    ("Perseverance", 120700, "weapon art", None, "defense", "Perseverance"),
    ("Mad King's Folly", 130092600, "weapon art", None, "defense", "Mad King's Folly"),
    # regen
    ("Replenishment", 103504000, "miracle", 3504000, "regen", None),
    ("Bountiful Light", 103507000, "miracle", 3507000, "regen", None),
    ("Bountiful Sunlight", 103505000, "miracle", 3505000, "regen", None),
    ("Warmth", 102470000, "pyromancy", 2470000, "regen", None),
    ("Green Blossom", 3040, "item", 260, "regen", None),
    ("Budding Green Blossom", 3042, "item", 261, "regen", None),
    ("Galvanize", 130082401, "weapon art", None, "regen", "Galvanize"),
    ("Gentle Prayer", 150001001, "weapon art", None, "regen", "Gentle Prayer"),
    ("Pray for Favor", 150004001, "weapon art", None, "regen", "Pray for Favor"),
    # utility
    ("Rusted Coin", 3880, "item", 455, "utility", None),
    ("Rusted Gold Coin", 3890, "item", 457, "utility", None),
    ("Hidden Body", 101341000, "sorcery", 1341000, "utility", None),
    ("Chameleon", 101355000, "sorcery", 1355000, "utility", None),
    ("Young White Branch", 3870, "item", 454, "utility", None),
    ("Spook", 101354000, "sorcery", 1354000, "utility", None),
    ("Aural Decoy", 101356000, "sorcery", 1356000, "utility", None),
    ("Cast Light", 101350000, "sorcery", 1350000, "utility", None),
    ("Rapport", 102436000, "pyromancy", 2436000, "utility", None),
    ("Atonement", 103780000, "miracle", 3780000, "utility", None),
    ("Vow of Silence", 103581000, "miracle", 3581000, "utility", None),
    ("Seek Guidance", 103540000, "miracle", 3540000, "utility", None),
    ("Seed of a Giant Tree", 3700, "item", 440, "utility", None),
]

ELEMENTS = ["physical", "magic", "fire", "lightning", "dark"]


def _rates(sp: dict, fields: list[str]) -> dict | None:
    """Per-element rates; None if all are 1 (no effect)."""
    values = dict(zip(ELEMENTS, (round(sp[f], 4) for f in fields)))
    return None if all(v == 1 for v in values.values()) else values


def _buff_effects(sp: dict) -> list[dict]:
    """Effects readable from a SpEffectParam row, as typed fields.

    *DamageRate2 / *DefCutRate2 are the normal values and *UnkRate /
    *DefCutRateMP the multiplayer ones: Sacred Oath (1.1 / 1.05) and Deep
    Protection match the wiki's "halved in PvP" (not verified in game).
    """
    out = []
    dealt = _rates(sp, [f"{e}DamageRate2" for e in ["phys", "magic", "fire", "thunder", "dark"]])
    if dealt:
        out.append({"kind": "damageDealt", "rates": dealt,
                    "multiplayer": _rates(sp, [f"{e}UnkRate" for e in ["phys", "magic", "fire", "thunder", "dark"]])})
    atk = _rates(sp, ["physAtkPowerRate", "magicAtkPowerRate", "fireAtkPowerRate", "thunderAtkPowerRate", "darkAttackPowerRate"])
    if atk:
        out.append({"kind": "attackRate", "rates": atk})
    for e, f in [("magic", "magicAtkPower"), ("fire", "fireAtkPower"), ("lightning", "thunderAtkPower"), ("dark", "darkAtkPower")]:
        if sp[f]:
            out.append({"kind": "flatAttack", "element": e, "value": sp[f]})
    taken = _rates(sp, [f"{e}DefCutRate2" for e in ["Phys", "Magic", "Fire", "Thunder", "Dark"]])
    if taken:
        out.append({"kind": "damageTaken", "rates": taken,
                    "multiplayer": _rates(sp, [f"{e}DefCutRateMP" for e in ["Phys", "Magic", "Fire", "Thunder", "Dark"]])})
    # slash/strike/thrust/standard share one physical value in every buff here
    cut = _rates(sp, ["slashDamageCutRate", "magicDamageCutRate", "fireDamageCutRate", "thunderDamageCutRate", "darkDamageCutRate"])
    if cut:
        # wepParamChange 2: shield buff, the cut applies to blocked hits
        out.append({"kind": "guardTaken" if sp["wepParamChange"] == 2 else "damageTaken", "rates": cut, "multiplayer": None})
    if sp["wepParamChange"] == 2 and sp["guardStaminaCutRate"] != 1:
        out.append({"kind": "guardStability", "rate": round(sp["guardStaminaCutRate"], 4)})
    if sp["changeHpPoint"] < 0 and sp["motionInterval"] > 0:
        out.append({"kind": "hpRegen", "amount": -sp["changeHpPoint"], "interval": round(sp["motionInterval"], 3)})
    if sp["changeHpRate"] > 0 and sp["motionInterval"] > 0 and sp["changeHpPoint"] >= 0:
        out.append({"kind": "hpDrain", "percent": round(sp["changeHpRate"], 3), "interval": round(sp["motionInterval"], 3)})
    if sp["staminaRecoverChangeSpeed"]:
        out.append({"kind": "staminaRegen", "value": sp["staminaRecoverChangeSpeed"]})
    if sp["dropRate"]:
        out.append({"kind": "itemDiscovery", "value": round(sp["dropRate"] * 100)})
    if sp["sightSearchEnemyCut"]:
        out.append({"kind": "sight", "value": sp["sightSearchEnemyCut"]})
    if sp["hearingSearchEnemyCut"] == 0:
        out.append({"kind": "silent"})
    return out


def build_other_buffs(raw_sp_effects: dict, raw_magic: dict) -> list[dict]:
    """otherBuffs.json: body, defense, regen and utility buffs for the info page."""
    out = []
    for name, sp_id, kind, ref, category, skill in OTHER_BUFFS:
        sp = raw_sp_effects[str(sp_id)]
        buff = {
            "name": name,
            # no brackets in URLs: "Ember (Firelink Greatsword)" -> ember-firelink-greatsword
            "slug": slugify(name.replace("(", "").replace(")", "")),
            "spEffectId": sp_id,
            "kind": kind,
            "category": category,
            "skill": skill,
            # -1: until cancelled; 0: one-off (Tears of Denial triggers on death)
            "duration": sp["effectEndurance"],
            "effects": _buff_effects(sp),
            "requirements": {"int": 0, "fth": 0},
            "fpCost": None,
            "slots": None,
        }
        if kind in ("sorcery", "miracle", "pyromancy"):
            m = raw_magic[str(ref)]
            assert MAGIC_KINDS[m["ezStateBehaviorType"]] == kind, name
            buff["requirements"] = {"int": m["requirementIntellect"], "fth": m["requirementFaith"]}
            buff["fpCost"] = m["refIdFpCost1"]
            buff["slots"] = m["slotLength"]
        out.append(buff)
    return out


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


# Ring fields beyond the buff ones (_buff_effects), as typed effects.
RING_STATS = ["Vigor", "Attunement", "Endurance", "Vitality", "Strength", "Dexterity", "Intelligence", "Faith", "Luck"]
RING_RATES = [  # (kind, field): multiplier fields, 1 = no effect
    ("maxHp", "maxHpRate"), ("maxStamina", "maxStaminaCutRate"), ("equipLoad", "equipWeightChangeRate"),
    ("buffDuration", "effectEnduranceRate"), ("souls", "soulRate"), ("estusHp", "subHpRestoreRate"),
    ("estusFp", "subMpRestoreRate"), ("guardStaminaDamage", "staminaAttackRate"), ("artCost", "swordArtMpChangeRate"),
]


def _ring_effects(sp: dict, raw_sp_effects: dict) -> list[dict]:
    out = []
    for stat in RING_STATS:
        if sp[stat]:
            out.append({"kind": "stat", "stat": stat, "value": sp[stat]})
    for kind, field in RING_RATES:
        if round(sp[field], 4) != 1:
            out.append({"kind": kind, "rate": round(sp[field], 4)})
    spell_cost = {round(sp[f], 4) for f in ("magicMpChangeRate", "PyroMpChangeRate", "MiracleMpChangeRate")}
    if spell_cost != {1}:
        out.append({"kind": "spellCost", "rate": min(spell_cost)})
    # poiseRate 0.96 = +4 poise (Wolf Ring: wiki +4 / +6 / +8 / +9)
    if round(sp["poiseRate"], 4) != 1:
        out.append({"kind": "poise", "value": round((1 - sp["poiseRate"]) * 100)})
    # maxDurability (Wood Grain Ring 3 / 6 / 10) is left out: its unit is unclear,
    # the page uses the known +20% / +30% / +40% from ringNotes.json instead
    for kind, field in [("castSpeed", "fakeDexterity_castSpeed"), ("slots", "changeMagicSlot"), ("bowRange", "bowDistRate")]:
        if sp[field]:
            out.append({"kind": kind, "value": sp[field]})
    if sp["targetPriority"] not in (0, 1) and sp["targetPriority"] > 0:
        out.append({"kind": "aggro"})
    if sp["DeathOccurenceSpEffectId"] > 0:
        on_kill = raw_sp_effects[str(sp["DeathOccurenceSpEffectId"])]
        out.append({"kind": "killHeal", "amount": -on_kill["changeHpPoint"]})
    buff = _buff_effects(sp)
    # wepParamChange 3: spell rings, the attack rates apply to spells of their school
    if sp["wepParamChange"] == 3:
        buff = [{"kind": "spellDamage", "rate": e["rates"]["physical"]} if e["kind"] == "attackRate" else e for e in buff]
    return out + buff


# Rings whose SpEffect row doesn't say when it applies. Dragonscale Ring's row
# holds a general 0.7 damage cut, but it only reduces backstab damage (wiki:
# backstabs, Sacred Flame and Dark Hand grabs; owner's call 2026-12-01).
RING_EFFECT_OVERRIDES = {
    "Dragonscale Ring": lambda effects: [
        {"kind": "backstabTaken", "rate": e["rates"]["physical"]} if e["kind"] == "damageTaken" else e for e in effects
    ],
}


def _ring_condition(sp: dict) -> str | None:
    """When a conditional ring works (conditionHp / conditionMaxHp: % of max HP)."""
    if sp["conditionHp"] > 0:
        return f"HP below {round(sp['conditionHp'])}%"
    if sp["conditionMaxHp"] > 0:
        return f"HP above {round(sp['conditionMaxHp'])}%"
    return None


def build_ring_info(raw_accessories: dict, raw_sp_effects: dict, ring_names: dict[int, str]) -> list[dict]:
    """ringInfo.json for the Rings page: each ring (ids 20000-29999, covenants and
    test rows left out) with its NG+ versions (same name + "+1".."+3")."""
    rings: dict[str, dict] = {}
    for row_id in sorted(int(k) for k in raw_accessories):
        if not 20000 <= row_id < 30000 or row_id not in ring_names:
            continue
        row = raw_accessories[str(row_id)]
        name = ring_names[row_id]
        base, _, plus = name.partition("+")
        base = base.strip()
        sp = raw_sp_effects[str(row["refId0"])]
        version = {
            "id": row_id,
            "name": name,
            "level": int(plus) if plus else 0,
            "weight": round(row["weight"], 1),
            "spEffectId": row["refId0"],
            "condition": _ring_condition(sp),
            "effects": RING_EFFECT_OVERRIDES.get(base, lambda e: e)(_ring_effects(sp, raw_sp_effects)),
        }
        ring = rings.setdefault(base, {"name": base, "slug": slugify(base), "sortId": row["sortId"], "versions": []})
        ring["versions"].append(version)
    out = sorted(rings.values(), key=lambda r: r["sortId"])
    for r in out:
        r["versions"].sort(key=lambda v: v["level"])
    return out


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


ARMOR_SLOTS = {0: "head", 1: "chest", 2: "hands", 3: "legs"}  # protectorCategory
CUT_RATE_FIELDS = {  # damage multiplier per type: 0.84 = 16% absorbed (display conversion unverified)
    "physical": "PhysDamageCutRate", "strike": "StrikeDamageCutRate", "slash": "SlashDamageCutRate",
    "thrust": "ThrustDamageCutRate", "magic": "MagicDamageCutRate", "fire": "FireDamageCutRate",
    "lightning": "ThunderDamageCutRate", "dark": "DarkDamageCutRate",
}
# resistToxic is equal to resistPoison on every real piece, so only poison is kept
RESIST_FIELDS = {"bleed": "resistBlood", "poison": "resistPoison", "frost": "resistFrost", "curse": "resistCurse"}


def build_armor(raw_protectors: dict, raw_sp_effects: dict, names: dict[int, str]) -> list[dict]:
    """armor.json: obtainable armor pieces. Real pieces have isDeposit 1 and an
    icon; the rows left out are unnamed, prototypes, load checks and stat-less
    copies of real pieces under the same name (e.g. Iron Leggings 163000)."""
    out = []
    for row_id in sorted(int(k) for k in raw_protectors):
        row = raw_protectors[str(row_id)]
        if row_id not in names or row["isDeposit"] != 1 or row["iconIdM"] <= 0:
            continue
        effects = []
        for i in (1, 2, 3):
            sp_id = row[f"residentSpEffectId{i}"]
            if sp_id > 0 and str(sp_id) in raw_sp_effects:
                effects += _ring_effects(raw_sp_effects[str(sp_id)], raw_sp_effects)
        out.append({
            "id": row_id,
            "name": names[row_id],
            "slot": ARMOR_SLOTS[row["protectorCategory"]],
            "sortId": row["sortId"],
            "weight": round(row["weight"], 1),
            # Poise field as stored (0.792); the menu value is likely (1 - x) * 100, unverified
            "poiseRate": round(row["Poise"], 4),
            "cutRates": {k: round(row[f], 4) for k, f in CUT_RATE_FIELDS.items()},
            "resist": {k: row[f] for k, f in RESIST_FIELDS.items()},
            "durability": row["durabilityMax"],
            "spEffectIds": [row[f"residentSpEffectId{i}"] for i in (1, 2, 3) if row[f"residentSpEffectId{i}"] > 0],
            "effects": effects,
        })
    return out


# displayTypeId of arrows (weaponCategory 13): 81 arrow, 83 greatarrow; bolts are category 14
def build_ammo(raw_weapons: dict, raw_sp_effects: dict, names: dict[int, str]) -> list[dict]:
    """ammo.json: arrows, greatarrows and bolts (test, debug and load-check rows left out)."""
    out = []
    for row_id in sorted(int(k) for k in raw_weapons):
        row = raw_weapons[str(row_id)]
        name = names.get(row_id, "")
        if row["weaponCategory"] not in (13, 14) or not name or name.startswith("(") or name.startswith("TestData") or row["iconId"] <= 0:
            continue
        kind = "bolt" if row["weaponCategory"] == 14 else "greatarrow" if row["displayTypeId"] == 83 else "arrow"
        status = {}
        for slot in range(3):
            sp = raw_sp_effects.get(str(row[f"spEffectBehaviorId{slot}"]), {})
            for key, field in STATUS_FIELDS.items():
                if key not in status and sp.get(field, 0) > 0:
                    status[key] = sp[field]
        out.append({
            "id": row_id,
            "name": name,
            "kind": kind,
            "sortId": row["sortId"],
            "weight": round(row["weight"], 1),
            "damage": {
                "physical": row["atkBasePhysics"], "magic": row["atkBaseMagic"], "fire": row["atkBaseFire"],
                "lightning": row["atkBaseThunder"], "dark": row["atkBaseDark"],
            },
            "physType": next((t for t, f in [("standard", "isNormalAttackType"), ("strike", "isBlowAttackType"), ("slash", "isSlashAttackType"), ("thrust", "isThrustAttackType")] if row[f]), None),
            "status": status,
            "dragonslayer": bool(row["isDragonSlayer"]),
            "maxCount": row["MaxNum"],
        })
    return out


def build_covenants(raw_accessories: dict, raw_sp_effects: dict, names: dict[int, str]) -> list[dict]:
    """covenants.json: the covenant items (EquipParamAccessory 10000-10999)."""
    out = []
    for row_id in sorted(int(k) for k in raw_accessories):
        if not 10000 <= row_id < 11000 or row_id not in names:
            continue
        row = raw_accessories[str(row_id)]
        sp = raw_sp_effects.get(str(row["refId0"]))
        out.append({
            "id": row_id,
            "name": names[row_id],
            "sortId": row["sortId"],
            "spEffectId": row["refId0"],
            "effects": _ring_effects(sp, raw_sp_effects) if sp else [],
        })
    return out


SPELL_SCHOOLS = {0: "sorcery", 1: "miracle", 2: "pyromancy"}  # Magic ezStateBehaviorType


def build_spells(raw_goods: dict, raw_magic: dict, names: dict[int, str]) -> list[dict]:
    """spells.json: every spell item (EquipParamGoods goodsType 5) with its Magic row:
    FP cost (refIdFpCost1, Soul Arrow 7 as in game), attunement slots and stat requirements."""
    out = []
    for row_id in sorted(int(k) for k in raw_goods):
        g = raw_goods[str(row_id)]
        if g["goodsType"] != 5 or row_id not in names or str(row_id) not in raw_magic:
            continue
        m = raw_magic[str(row_id)]
        out.append({
            "id": row_id,
            "name": names[row_id],
            "school": SPELL_SCHOOLS[m["ezStateBehaviorType"]],
            "sortId": g["sortId"],
            "fp": m["refIdFpCost1"],
            "slots": m["slotLength"],
            "int": m["requirementIntellect"],
            "fth": m["requirementFaith"],
        })
    return out


# Quick items the game marks as not storable (isDeposit 0) that are still real quick items
QUICK_ITEMS_NOT_STORABLE = {150: "Estus Flask", 190: "Ashen Estus Flask", 117: "Darksign", 103: "Black Separation Crystal", 115: "Black Eye Orb", 119: "Way of White Circlet"}


def build_items(raw_goods: dict, names: dict[int, str]) -> list[dict]:
    """items.json: quick items (EquipParamGoods goodsType 0). Storable rows with an icon, plus
    QUICK_ITEMS_NOT_STORABLE. Left out: soul items and boss souls (their use effect,
    refVirtualWepId, is 304000-304999; owner's call 2026-12-02) and covenant offerings
    (menuAdhocType 1 without a use effect: Pale Tongue, Sunlight Medal, ...). Duplicate names
    (Budding Green Blossom, Young White Branch) are kept once."""
    out, seen = [], set()
    for row_id in sorted(int(k) for k in raw_goods):
        g = raw_goods[str(row_id)]
        name = names.get(row_id)
        if g["goodsType"] != 0 or not name or g["iconId"] <= 0 or name in seen:
            continue
        use = g["refVirtualWepId"]
        if 304000 <= use < 305000 or (g["menuAdhocType"] == 1 and use <= 0):
            continue
        if g["isDeposit"] != 1 and row_id not in QUICK_ITEMS_NOT_STORABLE:
            continue
        seen.add(name)
        out.append({"id": row_id, "name": name, "sortId": g["sortId"], "weight": round(g["weight"], 1), "maxCount": g["maxNum"]})
    return out


def slugify(name: str) -> str:
    """Convert weapon/ring name to URL slug."""
    return name.lower().replace("'", "").replace(" ", "-").replace("---", "-")


# Attack chains for DPS. Sources:
#  - Which attack follows which: the behavior script (c0000.hks), whose attack
#    states pass their follow-up states to AttackCommonFunction: R1 goes
#    Light1 -> Light2 -> Light3 -> Light2 (loop 2-3), dual L1 likewise
#    (BothLeft 1 -> 2 -> 3 -> 2), R2 alternates Heavy1 <-> Heavy2. For 2H R1
#    the script's 3rd attack is not decoded with certainty (loop 2-3 assumed,
#    1-2-3 kept as the alternative).
#  - Which animation a state plays: the behavior graph (c0000.hkx): a tapped
#    R2 is HeavyNStart (anim 30320/30340, 2H 34320/34340) then HeavyNEnd
#    (30321/30341, 34321/34341).
#  - Timing: TAE events (extract_frames.py). A step ends at its cancel: the
#    cancel flag, or earlier where an ActivateJumpTableEarly event opens it
#    early by "weapon weight rate". The R2 start animation switches to its end
#    animation where the charge window (event 67) opens.
# Motion values: behavior judge id -> BehaviorParam_PC (the weapon's
# behaviorVariationId, then its base variation rounded down to hundreds, then
# the motion category's variation) -> AtkParam_Pc. The middle step is checked
# against community motion values (e.g. Sellsword Twinblades 1H R2 = 70 + 85).
# Method (cancel windows, dual L1 hits) after heyobi/ds3-frame-dps (MIT).
CHAINS = {
    # key: (steps: [start anim or None, swing anim], cancel kinds, two-handed, loop, alternative loops)
    "oneHandR1": ([(None, 30000), (None, 30010), (None, 30020)], ("rh", "r1"), False, [1, 2], []),
    "oneHandR2": ([(30320, 30321), (30340, 30341)], ("rh", "r2"), False, [0, 1], []),
    "twoHandR1": ([(None, 34000), (None, 34010), (None, 34020)], ("rh", "r1"), True, [1, 2], [[0, 1, 2]]),
    "twoHandR2": ([(34320, 34321), (34340, 34341)], ("rh", "r2"), True, [0, 1], []),
    "dualL1": ([(None, 33000), (None, 33010), (None, 33020)], ("lh", "l1"), True, [1, 2], []),
}
# jump tables (cancel flags) per cancel kind, for ActivateJumpTableEarly
JUMP_TABLES = {"rh": 4, "lh": 16, "r1": 115, "r2": 116, "l1": 117}
MV_FIELDS = ["AtkPhysCorrection", "AtkMagCorrection", "AtkFireCorrection", "AtkThunCorrection", "atkDarkCorrection"]
# AttackBehavior attack types that deal normal damage (0 Standard, 2 ForwardR1);
# 62 (plunging) and 64 (parry) windows are not part of a chain
DAMAGE_ATTACK_TYPES = {0, 2}
# Early cancels by weapon weight rate: weapons up to this weight cancel at the
# earliest frame of the window. Measured frame data (11 weapons, 2-24 weight)
# shows this for every weapon of 8.5 or less; heavier ones land 2-4 frames
# later, by a game-internal rule we cannot read. For those the estimate is the
# middle of the window and the range the whole window.
EARLY_CANCEL_MAX_WEIGHT = 8.5


def _resolve_anim(tae: dict, files: list[int], anim: int) -> dict | None:
    """The animation as used by this weapon: weapon-specific TAE first, then
    the class TAE, following imports to other animations. None if no TAE has
    it (or only an empty stub)."""
    for f in files:
        e, depth = tae.get(str(f), {}).get(str(anim)), 0
        while e is not None and depth < 5:
            if e["hits"] or e["early"] or "charge" in e or any(e[k] for k in JUMP_TABLES):
                return e
            ref = e.get("ref")
            if not ref:
                break
            e = tae.get(str(ref // 1000000), {}).get(str(ref % 1000000))
            depth += 1
    return None


def _swing_hits(hits: list[list]) -> list[list[int]]:
    """R1/R2: hitbox events that overlap or touch are phases of one swing and
    damage a target once, with the strongest phase; an event that starts after
    the previous one ended is a separate hit (e.g. Scimitar 1H R2).
    hits: [start, end, motion values], sorted by start."""
    swings = []
    for start, end, mv in hits:
        if swings and start <= swings[-1][1]:
            last = swings[-1]
            swings[-1] = [last[0], max(last[1], end), max(last[2], mv, key=sum)]
        else:
            swings.append([start, end, mv])
    return [sw[2] for sw in swings]


def _phys_type(attribute: int, weapon_row: dict) -> int:
    """Physical damage type of a hit: 0 standard, 1 slash, 2 strike, 3 thrust.
    AtkParam_Pc AtkAttribute uses the same numbers; 4 means the weapon's own
    type, taken from its type flags in the order standard, slash, strike,
    thrust. Numbering as in heyobi/ds3-frame-dps; it fits the data (rapiers
    and spears 3, maces 2, scimitars and katanas 1). Checked in game on Vordt
    and Iudex: Club strike, Uchigatana/Scimitar/Sellsword slash, Long Sword R1
    (type 4) standard and R2 thrust (src/calc/defense.test.ts)."""
    if attribute in (0, 1, 2, 3):
        return attribute
    for t, flag in enumerate(("isNormalAttackType", "isSlashAttackType", "isBlowAttackType", "isThrustAttackType")):
        if weapon_row[flag]:
            return t
    return 0


def _cancel(e: dict, kinds: tuple, weight: float) -> tuple[int, int, int] | None:
    """(estimate, earliest, latest) cancel frame of an animation."""
    flag = min((e[k][0] for k in kinds if e[k]), default=None)
    jts = {JUMP_TABLES[k] for k in kinds}
    early = min((ev[0] for ev in e["early"] if ev[2] in jts and ev[3] == 2), default=None)
    if flag is None:
        return None
    if early is None or early >= flag:
        return flag, flag, flag
    if weight <= EARLY_CANCEL_MAX_WEIGHT:
        return early, early, early
    return (early + flag) // 2, early, flag


def build_attack_chains(raw_weapons: dict, raw_behavior: dict, raw_atk: dict, tae: dict, weapon_ids: list[int]) -> dict:
    """{weapon id: {chain: {twoHanded, steps, loop, altLoops, uncertain}}}.

    steps: [{frames, framesMin, framesMax, hits: [[phys, mag, fire, lightning, dark, physType]]}]
    for every attack of the chain, frames at 60 fps from the attack's start to
    the start of the next one; loop: the step indices repeated for sustained
    DPS; uncertain: reasons the timing is not exact ("weight": heavy weapon's
    early cancel, "loop": 2H R1 loop order, "hits": a step whose swing reads
    several separate hits).
    """
    behaviors = {}
    for row in raw_behavior.values():
        if row["refType"] == 0 and str(row["refId"]) in raw_atk:
            behaviors[(row["variationId"], row["behaviorJudgeId"])] = raw_atk[str(row["refId"])]

    out = {}
    for wid in weapon_ids:
        row = raw_weapons[str(wid)]
        cat, sp, var = row["wepmotionCategory"], row["spAtkCategory"], row["behaviorVariationId"]
        files = [f for f in (sp, cat) if f]
        weight = row["weight"]
        chains = {}
        for key, (anims, kinds, two_handed, loop, alt_loops) in CHAINS.items():
            steps, reasons = [], set()
            for start_anim, swing_anim in anims:
                e = _resolve_anim(tae, files, swing_anim)
                offset, raw_hits = 0, []
                if start_anim is not None:
                    st = _resolve_anim(tae, files, start_anim)
                    if st is None or "charge" not in st:
                        e = None
                    else:
                        # a tapped R2 leaves the start animation where the charge
                        # window opens; hits before that (e.g. Black Knight
                        # Greatsword's windup hit) belong to the attack
                        offset = st["charge"]
                        raw_hits = [h for h in st["hits"] if h[0] < offset]
                c = _cancel(e, kinds, weight) if e else None
                if c is None:
                    steps = []
                    break
                raw_hits += [[h[0] + offset, h[1] + offset, *h[2:]] for h in e["hits"]]
                hits = []
                for start, end, atk_type, judge in raw_hits:
                    if atk_type not in DAMAGE_ATTACK_TYPES or start >= offset + c[0]:
                        continue
                    atk = (behaviors.get((var, judge)) or behaviors.get((var // 100 * 100, judge))
                           or behaviors.get((cat * 100, judge)))
                    mv = [atk[f] for f in MV_FIELDS] if atk else None
                    if mv and any(mv):
                        hits.append([start, end, mv + [_phys_type(atk["AtkAttribute"], row)]])
                if not hits:
                    steps = []
                    break
                if key == "dualL1":
                    hits = [h[2] for h in hits]
                else:
                    hits = _swing_hits(hits)
                    if len(hits) > 1:
                        reasons.add("hits")
                if c[1] != c[2]:
                    reasons.add("weight")
                steps.append({"frames": offset + c[0], "framesMin": offset + c[1], "framesMax": offset + c[2], "hits": hits})
            if not steps:
                continue
            if alt_loops:
                reasons.add("loop")
            chains[key] = {"twoHanded": two_handed, "steps": steps, "loop": loop, "altLoops": alt_loops,
                           "uncertain": sorted(reasons)}
        if chains:
            out[str(wid)] = chains
    return out


# Main bosses: NpcParam id of the fight's main body and the boss's name, from
# heyobi/ds3-frame-dps (MIT, tools/ds3_params.py). Other enemies use Paramdex names.
BOSSES = {511000: "Iudex Gundyr", 224000: "Vordt of the Boreal Valley", 518000: "Curse-rotted Greatwood",
          132000: "Crystal Sage", 522000: "Deacons of the Deep", 304000: "Abyss Watchers",
          516000: "High Lord Wolnir", 305000: "Old Demon King", 514000: "Pontiff Sulyvahn",
          515000: "Aldrich, Devourer of Gods", 526000: "Yhorm the Giant", 527000: "Dancer of the Boreal Valley",
          316000: "Dragonslayer Armour", 209000: "Oceiros, the Consumed King", 511100: "Champion Gundyr",
          525000: "Lorian, Elder Prince", 525100: "Lothric, Younger Prince", 503000: "King of the Storm",
          501000: "Nameless King", 528000: "Soul of Cinder", 603000: "Gravetender's Greatwolf",
          601000: "Father Ariandel", 602000: "Sister Friede", 602001: "Blackflame Friede",
          502001: "Demon in Pain / from Below", 621100: "Darkeater Midir", 620000: "Slave Knight Gael"}
BOSS_IDS = list(BOSSES)
# Paramdex names of developer/test entries and objects, not enemies
NOT_ENEMY = ("--", "test", "Test", "Do not erase", "Atarisawari", "Bonfire", "Menu", "Start Game", "End of game",
             "ID Book", "patrol", "Sound character", "Production character", "Adjustment base", "dummy",
             "Treasure", "Base", "Ballista")
DEF_FIELDS = [("defPhys", "physDefRate"), ("defMag", "magicDefRate"), ("defFire", "fireDefRate"),
              ("defThunder", "thunderDefRate"), ("defDark", "darkDefRate")]
# damage multipliers (1 - absorption): standard, slash, strike, thrust, magic, fire, lightning, dark
MUL_FIELDS = ["regainRate_PhysNeutral", "regainRate_PhysSlash", "regainRate_PhysBlow", "regainRate_PhysThrust",
              "regainRate_Magic", "regainRate_Fire", "regainRate_Thunder", "regainRate_Dark"]


def build_enemies(raw_npc: dict, raw_sp_effects: dict, npc_names: dict[int, str]) -> list[dict]:
    """Enemies with defense after their area scaling (NG): [{name, boss,
    defense: [phys, magic, fire, lightning, dark], multiplier: [8 x damage
    taken rate]}]. Area scaling is the row's SpEffect 7000-7399 (as in
    heyobi/ds3-frame-dps). Rows with the same name and values are merged."""
    out, seen = [], set()
    others = [i for i in sorted(int(k) for k in raw_npc) if i not in BOSS_IDS]
    for rid in BOSS_IDS + others:
        row = raw_npc.get(str(rid))
        boss = rid in BOSSES
        name = BOSSES[rid] if boss else npc_names.get(rid)
        if not row or not name or row["Hp"] <= 1 or (not boss and any(x in name for x in NOT_ENEMY)):
            continue
        if not boss and name in BOSSES.values():
            continue  # another row of a boss (e.g. a second phase) under the same name: the main one is listed
        effects = [v for k, v in row.items() if k.startswith("spEffectId") and isinstance(v, int) and v > 0]
        area = next((raw_sp_effects[str(e)] for e in effects if str(e) in raw_sp_effects and 7000 <= e < 7400), {})
        defense = [round(row[d] * area.get(rate, 1.0), 1) for d, rate in DEF_FIELDS]
        mul = [round(row[f], 3) for f in MUL_FIELDS]
        key = (name, tuple(defense), tuple(mul))
        if key in seen:
            continue
        seen.add(key)
        out.append({"name": name, "boss": boss, "defense": defense, "multiplier": mul})
    return out


def build_classes(raw_chara_init: dict, names: dict) -> list[dict]:
    """Starting classes: CharaInitParam rows 3000-3009 (named "Class - X" in Paramdex)."""
    out = []
    for row_id in range(3000, 3010):
        r = raw_chara_init[str(row_id)]
        out.append({
            "name": names[row_id].removeprefix("Class - "),
            "soulLevel": r["soulLvl"],
            "stats": {"str": r["baseStr"], "dex": r["baseDex"], "int": r["baseMag"], "fth": r["baseFai"], "lck": r["baseLuc"]},
            # Field names from Paramdex; which is which is inferred from known class stats
            # (Knight 12/10/11/15) and needs an in-game check: baseDurability = Vitality.
            "otherStats": {"vig": r["baseVit"], "att": r["baseWil"], "end": r["baseEnd"], "vit": r["baseDurability"]},
        })
    return out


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

    buffs = build_weapon_buffs(raw_sp_effects, load_raw("Magic"))
    with open(OUT_DIR / "weaponBuffs.json", "w") as f:
        json.dump(buffs, f, indent=2)
    print(f"  weaponBuffs.json: {len(buffs)} buffs")

    other = build_other_buffs(raw_sp_effects, load_raw("Magic"))
    with open(OUT_DIR / "otherBuffs.json", "w") as f:
        json.dump(other, f, indent=2)
    print(f"  otherBuffs.json: {len(other)} buffs")

    print("Building rings.json...")
    rings = build_rings(raw_accessories, raw_sp_effects, ring_names)
    for r in rings:
        r["slug"] = slugify(r["name"])
    with open(OUT_DIR / "rings.json", "w") as f:
        json.dump(rings, f, indent=2, ensure_ascii=False)
    print(f"  rings.json: {len(rings)} rings")

    ring_info = build_ring_info(raw_accessories, raw_sp_effects, ring_names)
    with open(OUT_DIR / "ringInfo.json", "w") as f:
        json.dump(ring_info, f, indent=2, ensure_ascii=False)
    print(f"  ringInfo.json: {len(ring_info)} rings, {sum(len(r['versions']) for r in ring_info)} versions")

    print("Building armor.json, ammo.json, covenants.json...")
    armor = build_armor(load_raw("EquipParamProtector"), raw_sp_effects, load_names(paramdex_dir, "EquipParamProtector"))
    seen: dict[str, int] = {}
    for a in armor:  # Loincloth exists twice (two leg pieces): the second gets its id in the slug
        slug = slugify(a["name"])
        a["slug"] = slug if slug not in seen else f"{slug}-{a['id']}"
        seen[slug] = a["id"]
    with open(OUT_DIR / "armor.json", "w") as f:
        json.dump(armor, f, indent=2, ensure_ascii=False)
    print(f"  armor.json: {len(armor)} pieces")
    ammo = build_ammo(raw_weapons, raw_sp_effects, weapon_names)
    for a in ammo:
        a["slug"] = slugify(a["name"])
    with open(OUT_DIR / "ammo.json", "w") as f:
        json.dump(ammo, f, indent=2, ensure_ascii=False)
    print(f"  ammo.json: {len(ammo)} arrows and bolts")
    covenants = build_covenants(raw_accessories, raw_sp_effects, ring_names)
    for c in covenants:
        c["slug"] = slugify(c["name"])
    with open(OUT_DIR / "covenants.json", "w") as f:
        json.dump(covenants, f, indent=2, ensure_ascii=False)
    print(f"  covenants.json: {len(covenants)} covenants")

    print("Building spells.json, items.json...")
    goods_names = load_names(paramdex_dir, "EquipParamGoods")
    raw_goods = load_raw("EquipParamGoods")
    for fname, rows in [("spells.json", build_spells(raw_goods, load_raw("Magic"), goods_names)), ("items.json", build_items(raw_goods, goods_names))]:
        for r in rows:
            r["slug"] = slugify(r["name"])
        with open(OUT_DIR / fname, "w") as f:
            json.dump(rows, f, indent=2, ensure_ascii=False)
        print(f"  {fname}: {len(rows)}")

    print("Building enemies.json...")
    enemies = build_enemies(load_raw("NpcParam"), raw_sp_effects, load_names(paramdex_dir, "NpcParam"))
    with open(OUT_DIR / "enemies.json", "w") as f:
        json.dump(enemies, f, separators=(",", ":"), ensure_ascii=False)
    print(f"  enemies.json: {len(enemies)} entries ({sum(e['boss'] for e in enemies)} bosses)")

    classes = build_classes(load_raw("CharaInitParam"), load_names(paramdex_dir, "CharaInitParam"))
    with open(OUT_DIR / "classes.json", "w") as f:
        json.dump(classes, f, indent=2)
    print(f"  classes.json: {len(classes)} classes")

    print("Building attackChains.json...")
    chains = build_attack_chains(
        raw_weapons, load_raw("BehaviorParam_PC"), load_raw("AtkParam_Pc"), load_raw("TaeAttacks"),
        [w["id"] for w in weapons],
    )
    with open(OUT_DIR / "attackChains.json", "w") as f:
        json.dump(chains, f, separators=(",", ":"))
    print(f"  attackChains.json: {len(chains)} weapons")

    print("Done!")


if __name__ == "__main__":
    main()

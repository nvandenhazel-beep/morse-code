#!/usr/bin/env python3
"""
Valideert data/morse/worlds.json, data/morse/levels.json en data/morse/dictionary.json
op schema, sequentiële opvolging, geldige ITU-R M.1677-1 tekens en Koch-vrijgavevolgorde.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ITU_MORSE = {
    "A": ".-", "B": "-...", "C": "-.-.", "D": "-..", "E": ".", "F": "..-.",
    "G": "--.", "H": "....", "I": "..", "J": ".---", "K": "-.-", "L": ".-..",
    "M": "--", "N": "-.", "O": "---", "P": ".--.", "Q": "--.-", "R": ".-.",
    "S": "...", "T": "-", "U": "..-", "V": "...-", "W": ".--", "X": "-..-",
    "Y": "-.--", "Z": "--..",
    "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....",
    "6": "-....", "7": "--...", "8": "---..", "9": "----.", "0": "-----",
    ".": ".-.-.-", ",": "--..--", "?": "..--..", "/": "-..-.", "@": ".--.-.",
    "-": "-....-", "=": "-...-", ":": "---...", "+": ".-.-.",
    "<SOS>": "...---...", "<AR>": ".-.-.", "<SK>": "...-.-", "<KN>": "-.--.", "<BT>": "-...-",
}


def tokenize(text: str) -> list[str]:
    return re.findall(r"<[A-Z]+>|[^\s]", text.upper())


def main() -> int:
    worlds = json.loads((ROOT / "data/morse/worlds.json").read_text(encoding="utf-8"))
    levels = json.loads((ROOT / "data/morse/levels.json").read_text(encoding="utf-8"))
    dictionary = json.loads((ROOT / "data/morse/dictionary.json").read_text(encoding="utf-8"))

    errors: list[str] = []

    if len(worlds) != 5:
        errors.append(f"Verwacht 5 werelden, gevonden: {len(worlds)}")
    if len(levels) != 30:
        errors.append(f"Verwacht 30 campagnelevels (5x6), gevonden: {len(levels)}")

    world_ids = {w["id"] for w in worlds}
    seen_ids: set[str] = set()
    seen_step_ids: set[str] = set()
    unlocked_tokens: set[str] = set()
    practiced_tokens: set[str] = set()
    token_variations: dict[str, set[str]] = {}
    prev_id: str | None = None

    CORE_VARIATIONS = {"visual_read", "pattern_pick", "recognize", "build_code", "key_send"}

    for idx, lvl in enumerate(levels):
        lid = lvl.get("id", f"index-{idx}")
        if lid in seen_ids:
            errors.append(f"Dubbel level-id: {lid}")
        seen_ids.add(lid)

        if lvl.get("worldId") not in world_ids:
            errors.append(f"{lid}: onbekende worldId {lvl.get('worldId')}")

        if idx == 0:
            if lvl.get("requiresLevelId") is not None:
                errors.append(f"{lid}: eerste level moet requiresLevelId=null hebben")
        else:
            if lvl.get("requiresLevelId") != prev_id:
                errors.append(f"{lid}: requiresLevelId={lvl.get('requiresLevelId')}, verwacht {prev_id}")
        prev_id = lid

        for req in ("title", "missionGoal", "scenario", "completionEffect", "charWpm", "farnsworthWpm", "steps"):
            if not lvl.get(req):
                errors.append(f"{lid}: ontbrekend verplicht veld '{req}'")

        if lvl.get("farnsworthWpm", 0) > lvl.get("charWpm", 0):
            errors.append(f"{lid}: farnsworthWpm ({lvl.get('farnsworthWpm')}) mag niet hoger zijn dan charWpm ({lvl.get('charWpm')})")

        for tok in lvl.get("newTokens", []):
            if tok not in ITU_MORSE:
                errors.append(f"{lid}: ongeldig ITU-teken in newTokens: {tok}")
            unlocked_tokens.add(tok)

        steps = lvl.get("steps", [])
        if len(steps) < 14:
            errors.append(f"{lid}: te weinig opdrachten ({len(steps)}, minimaal 14 vereist)")

        for s_idx, step in enumerate(steps):
            sid = step.get("id", f"{lid}-s{s_idx}")
            if sid in seen_step_ids:
                errors.append(f"Dubbel step-id: {sid}")
            seen_step_ids.add(sid)

            stype = step.get("type")
            if stype not in ("recognize", "visual_read", "pattern_pick", "translate", "build_code", "key_send"):
                errors.append(f"{sid}: ongeldig staptype {stype}")

            target = str(step.get("target", ""))
            toks = tokenize(target)
            if not toks:
                errors.append(f"{sid}: lege target")
            for tok in toks:
                if tok not in ITU_MORSE:
                    errors.append(f"{sid}: ongeldig ITU-teken '{tok}' in target '{target}'")
                elif tok not in unlocked_tokens:
                    errors.append(f"{sid}: teken '{tok}' in target '{target}' nog niet vrijgespeeld bij {lid}")
                else:
                    practiced_tokens.add(tok)
                    if len(toks) == 1:
                        token_variations.setdefault(tok, set()).add(stype)

            if stype in ("recognize", "pattern_pick") or (stype == "visual_read" and step.get("choices") is not None):
                choices = step.get("choices", [])
                if len(choices) < 2:
                    errors.append(f"{sid}: {stype} vereist minstens 2 keuzes")
                if len(set(choices)) != len(choices):
                    errors.append(f"{sid}: dubbele keuzes in {choices}")
                if step.get("answer", target) not in choices:
                    errors.append(f"{sid}: antwoord ontbreekt in choices")
                for c in choices:
                    cu = str(c).upper()
                    if cu not in ITU_MORSE:
                        errors.append(f"{sid}: ongeldige keuze '{c}'")
                    elif cu not in unlocked_tokens:
                        errors.append(f"{sid}: keuze '{c}' nog niet vrijgespeeld bij {lid}")

            if stype == "build_code":
                exp = step.get("expectedMorse")
                real = ITU_MORSE.get(target.upper())
                if not exp or (real and exp != real):
                    errors.append(f"{sid}: expectedMorse '{exp}' komt niet overeen met ITU '{real}'")

    # Controleer dat alle 26 letters + 10 cijfers + leestekens + prosigns zijn vrijgespeeld én in ALLE 5 kernvariaties geoefend
    expected_core = set("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") | {".", ",", "?", "/", "@", "<SOS>", "<AR>", "<SK>", "<KN>", "<BT>"}
    missing_core = sorted(expected_core - unlocked_tokens)
    if missing_core:
        errors.append(f"Niet alle kerntekens vrijgespeeld over de 30 levels: {missing_core}")
    unpracticed = sorted(expected_core - practiced_tokens)
    if unpracticed:
        errors.append(f"Niet alle kerntekens actief geoefend in de 30 levels: {unpracticed}")

    for tok in sorted(expected_core):
        got_vars = token_variations.get(tok, set())
        missing_vars = sorted(CORE_VARIATIONS - got_vars)
        if missing_vars:
            errors.append(f"Teken '{tok}' mist verplichte variatie(s): {missing_vars}")

    if not dictionary.get("qCodes") or not dictionary.get("beacons"):
        errors.append("dictionary.json mist qCodes of beacons")

    if errors:
        print("VALIDATIE GEFAALD:")
        for e in errors[:40]:
            print("  -", e)
        if len(errors) > 40:
            print(f"  ... en nog {len(errors) - 40} fouten")
        return 1

    total_steps = sum(len(l["steps"]) for l in levels)
    print(f"OK: {len(worlds)} werelden, {len(levels)} levels, {total_steps} opdrachten, 46/46 tekens in alle 5 kernvariaties gevalideerd.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

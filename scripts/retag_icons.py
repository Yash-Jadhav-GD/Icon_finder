"""
Icon Re-tagging Script using Local Ollama (qwen2.5vl:7b)
========================================================
Reads icons.json, renders each SVG to PNG, sends to Ollama
for rich tag generation, and writes updated icons.json.

Usage:
    python scripts/retag_icons.py [--limit N] [--resume] [--gep-only] [--dry-run]
"""

import os
import sys
import json
import time
import base64
import argparse
import requests
from pathlib import Path

# Use svglib
from svglib.svglib import svg2rlg
from reportlab.graphics import renderPM
import io

# ── Config ──────────────────────────────────────────────────────────
SCRIPT_DIR = Path(__file__).parent
PROJECT_DIR = SCRIPT_DIR.parent
ICONS_JSON = PROJECT_DIR / "assets" / "icons.json"
ICONS_DIR = PROJECT_DIR / "assets" / "icons"
PROGRESS_FILE = SCRIPT_DIR / "retag_progress.json"
OUTPUT_FILE = SCRIPT_DIR / "icons_retagged.json"

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "qwen2.5-vl"  # Assuming standard tag, update if "qwen2.5vl:7b" specifically is used.
# Often Ollama tags are exactly what the user inputs, but qwen2.5-vl is standard for vlm. 
# We'll use the user specified tag exactly if we can't find it, but let's default to what they asked.
MODEL_NAME = "qwen2.5-vl" 

CATEGORIES = [
    "arrows", "people", "tech", "finance", "communication", "security",
    "data", "nature", "transport", "medical", "shopping", "food",
    "weather", "education", "legal", "logistics", "manufacturing",
    "energy", "sustainability", "general"
]

PROMPT_TEMPLATE = """You are an expert icon tagger for a corporate icon library.
Analyze this icon. Its current label is: "{label}"

Return a JSON object with exactly these fields:
{{
  "tags": ["tag1", "tag2", ...],
  "category": "one_category"
}}

Rules for tags:
- Generate 8-15 tags covering: literal objects, actions/functions, business domains, and abstract concepts.
- All tags must be lowercase, singular form (e.g., "document" not "documents")
- No duplicate tags.
- DO NOT just repeat the label. Add NEW meaning.

Rules for category:
- Pick exactly ONE from this list: {categories}

Return ONLY the valid JSON object, no markdown, no other text."""


def svg_to_base64_png(svg_path: Path, size: int = 256) -> str | None:
    """Convert SVG file to base64-encoded PNG."""
    try:
        drawing = svg2rlg(str(svg_path))
        if drawing is None:
            return None
        
        # Scale to approximate size
        scale_x = size / drawing.width
        scale_y = size / drawing.height
        drawing.scale(scale_x, scale_y)
        drawing.width *= scale_x
        drawing.height *= scale_y

        img_data = io.BytesIO()
        renderPM.drawToFile(drawing, img_data, fmt="PNG")
        return base64.b64encode(img_data.getvalue()).decode("utf-8")
    except Exception as e:
        print(f"  Warning: SVG render failed for {svg_path.name}: {e}")
        return None

def call_ollama(model: str, label: str, image_b64: str) -> dict | None:
    """Call Ollama API with image and prompt, return parsed JSON response."""
    prompt = PROMPT_TEMPLATE.format(
        label=label,
        categories=", ".join(CATEGORIES)
    )

    payload = {
        "model": model,
        "prompt": prompt,
        "images": [image_b64],
        "format": "json",
        "stream": False,
        "options": {
            "temperature": 0.2
        }
    }

    try:
        resp = requests.post(OLLAMA_URL, json=payload, timeout=120)
        
        if resp.status_code != 200:
            print(f"  Warning: Ollama API error {resp.status_code}: {resp.text[:200]}")
            return None
            
        result = resp.json()
        text = result.get("response", "")
        
        # Clean response (remove markdown fences if any)
        text = text.strip()
        if text.startswith("```"):
            text = text.split("\n", 1)[1]
        if text.endswith("```"):
            text = text.rsplit("```", 1)[0]
        text = text.strip()

        parsed = json.loads(text)
        return parsed

    except requests.exceptions.ConnectionError:
        print("  Warning: Connection error. Is Ollama running on http://localhost:11434 ?")
        return None
    except json.JSONDecodeError as e:
        print(f"  Warning: JSON parse error: {e}")
        print(f"    Raw: {text[:200]}")
        return None
    except Exception as e:
        print(f"  Warning: Request error: {e}")
        return None


def normalize_tags(tags: list[str]) -> list[str]:
    """Deduplicate, lowercase, strip, and singularize tags."""
    seen = set()
    result = []
    for tag in tags:
        tag = tag.strip().lower()
        if tag.endswith("ies") and len(tag) > 4:
            tag = tag[:-3] + "y"
        elif tag.endswith("ses") and len(tag) > 4:
            tag = tag[:-2]
        elif tag.endswith("s") and not tag.endswith("ss") and len(tag) > 4:
            tag = tag[:-1]

        if tag and tag not in seen:
            seen.add(tag)
            result.append(tag)
    return result


def main():
    parser = argparse.ArgumentParser(description="Re-tag icons using Local Ollama VLM")
    parser.add_argument("--limit", type=int, default=0, help="Process only N icons (0 = all)")
    parser.add_argument("--resume", action="store_true", help="Resume from last progress checkpoint")
    parser.add_argument("--gep-only", action="store_true", help="Only re-tag GEP icons (not external)")
    parser.add_argument("--dry-run", action="store_true", help="Process 5 icons and print results")
    parser.add_argument("--model", type=str, default="qwen2.5-vl:7b", help="Ollama model to use")
    args = parser.parse_args()

    # Load icons
    print(f"Loading {ICONS_JSON}...")
    with open(ICONS_JSON, "r", encoding="utf-8") as f:
        icons = json.load(f)
    print(f"   Found {len(icons)} icons")

    # Filter if needed
    if args.gep_only:
        process_indices = [i for i, icon in enumerate(icons) if icon.get("source", "") != "external"]
        print(f"   Filtering to {len(process_indices)} GEP icons")
    else:
        process_indices = list(range(len(icons)))

    if args.dry_run:
        args.limit = 5

    if args.limit > 0:
        process_indices = process_indices[:args.limit]
        print(f"   Limiting to {len(process_indices)} icons")

    # Load progress
    completed_ids = set()
    if args.resume and PROGRESS_FILE.exists():
        with open(PROGRESS_FILE, "r") as f:
            progress = json.load(f)
            completed_ids = set(progress.get("completed_ids", []))
        print(f"   Resuming: {len(completed_ids)} already done")

    # Process
    total = len(process_indices)
    success = 0
    failed = 0

    for idx, icon_idx in enumerate(process_indices):
        icon = icons[icon_idx]
        icon_id = icon.get("id", icon.get("file", ""))

        if icon_id in completed_ids:
            continue

        svg_file = ICONS_DIR / icon["file"]
        if not svg_file.exists():
            print(f"  [{idx+1}/{total}] Missing: {icon['file']}")
            failed += 1
            continue

        print(f"  [{idx+1}/{total}] {icon['label']}...", end=" ", flush=True)

        # PNG conversion required for Ollama
        png_b64 = svg_to_base64_png(svg_file)
        if not png_b64:
            print("Fail: PNG conversion failed")
            failed += 1
            continue

        # Call Ollama
        result = call_ollama(args.model, icon["label"], png_b64)

        if result and "tags" in result:
            # Merge existing tags with VLM tags
            existing_tags = icon.get("tags", [])
            merged = existing_tags + result["tags"]
            # Always keep old label parts just in case
            label_parts = icon.get("label", "").lower().split()
            merged.extend(label_parts)
            
            icon["tags"] = normalize_tags(merged)
            icon["category"] = result.get("category", "general")
            success += 1
            print(f"Success: {len(icon['tags'])} tags, cat={icon['category']}")

            if args.dry_run:
                print(f"    Old tags: {existing_tags}")
                print(f"    New tags: {icon['tags']}")
        else:
            failed += 1
            print("Fail")

        completed_ids.add(icon_id)

        # Save progress every 50 icons
        if (idx + 1) % 50 == 0:
            with open(PROGRESS_FILE, "w") as f:
                json.dump({"completed_ids": list(completed_ids)}, f)
            print(f"  Saved: Progress saved ({len(completed_ids)} done)")


    # Save final output
    if not args.dry_run:
        with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
            json.dump(icons, f, indent=4, ensure_ascii=False)
        print(f"\nDone! {success} tagged, {failed} failed")
        print(f"   Output: {OUTPUT_FILE}")
    else:
        print(f"\nDry run complete. {success} tagged, {failed} failed")

    # Save final progress
    with open(PROGRESS_FILE, "w") as f:
        json.dump({"completed_ids": list(completed_ids)}, f)


if __name__ == "__main__":
    main()

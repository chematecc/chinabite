# JadeBite Open Chinese Menu & Allergen Dataset

![License: CC BY 4.0](https://img.shields.io/badge/License-CC%20BY%204.0-6D28D9.svg)
![Dishes](https://img.shields.io/badge/Dishes-132-15803D.svg)
![Techniques](https://img.shields.io/badge/Cooking%20Techniques-14-B45309.svg)
![Format](https://img.shields.io/badge/Format-JSON-0F172A.svg)

An open-source, structured JSON dataset decoding **132 classic Chinese dishes** and **14 core Chinese cooking techniques** into clear English summaries, spice levels, Western allergen tags, and practical ordering tips for travelers, diners, and developers.

---

## License & Attribution (CC BY 4.0)

This dataset is licensed under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** license.

You are free to share, adapt, build upon, train AI/LLM models on, or use this dataset commercially, **provided you retain the following attribution link** in your application, documentation, or model card:

> **Powered by JadeBite (https://jadebite.otto-lux.com)**

---

## Files Included

1. **`data/dishes.json`** — 132 Chinese dishes with Western allergen mapping & ordering advice
2. **`data/techniques.json`** — 14 core Chinese cooking methods with heat, oil & texture comparisons

---

## JSON Field Dictionary

### `data/dishes.json`

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | URL-friendly slug (e.g. `"mapo-tofu"`) |
| `name_zh` | `string` | Simplified Chinese dish name (e.g. `"麻婆豆腐"`) |
| `pinyin` | `string` | Tone-marked Mandarin pinyin |
| `name_en_literal` | `string` | Literal English translation |
| `name_en_menu` | `string` | Common overseas/travel menu English name |
| `decoded_summary` | `string` | Concise plain-English explanation of ingredients & flavor |
| `category` | `string` | Cuisine or dish group (e.g. `"Sichuan"`, `"Dim Sum"`, `"Street Food"`) |
| `cooking_method` | `string` | Primary cooking technique (e.g. `"Stir-fry"`, `"Braise / Stew"`, `"Steam"`) |
| `spice_level` | `integer` | Heat scale from `0` (non-spicy) to `5` (extreme) |
| `allergens` | `string[]` | Standardized Western allergen tags: `"soy"`, `"peanut"`, `"tree_nut"`, `"gluten"`, `"sesame"`, `"shellfish"`, `"egg"`, `"dairy"` |
| `dietary_tags` | `string[]` | Dietary flags such as `"pork_free"`, `"vegan_friendly"`, `"vegan_option"`, `"halal_friendly"`, `"gluten_free_possible"` |
| `ordering_tip` | `string` | Practical allergen or ordering advice for non-Chinese speakers |

### `data/techniques.json`

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Technique identifier (e.g. `"chao"`, `"bao"`, `"baizhuo"`) |
| `name_zh` | `string` | Chinese character(s) |
| `pinyin` | `string` | Tone-marked pinyin |
| `name_en` | `string` | Accurate English equivalent |
| `heat_and_oil` | `string` | Wok temperature, oil volume & timing |
| `texture_and_flavor` | `string` | Resulting mouthfeel and flavor profile |
| `difference_note` | `string` | How it differs from closely related Chinese methods |
| `ordering_tip` | `string` | Hidden oil, starch/gluten, or broth notes |

---

## Quick Usage Examples

### JavaScript (`fetch`)

```js
const res = await fetch("https://jadebite.otto-lux.com/data/dishes.json");
const dishes = await res.json();

const peanutFreeSichuan = dishes.filter(
  (d) => d.category === "Sichuan" && !d.allergens.includes("peanut")
);
console.log(`Found ${peanutFreeSichuan.length} peanut-free Sichuan dishes.`);
```

### Python (`requests`)

```python
import requests

dishes = requests.get("https://jadebite.otto-lux.com/data/dishes.json", timeout=10).json()
halal_friendly = [d for d in dishes if "halal_friendly" in d["dietary_tags"]]
print(f"Halal-friendly dishes: {[d['name_en_menu'] for d in halal_friendly]}")
```

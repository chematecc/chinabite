#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DISHES_PATH = path.join(ROOT, "data", "dishes.json");
const TECH_PATH = path.join(ROOT, "data", "techniques.json");
const LLMS_PATH = path.join(ROOT, "llms.txt");
const INDEX_PATH = path.join(ROOT, "index.html");

const dishes = JSON.parse(fs.readFileSync(DISHES_PATH, "utf8"));
const techniques = JSON.parse(fs.readFileSync(TECH_PATH, "utf8"));

// 1. Generate llms.txt (Markdown for ChatGPT / Perplexity / Claude crawlers)
function buildLlmsTxt() {
  const lines = [
    "# JadeBite",
    "",
    "> **JadeBite** (https://jadebite.otto-lux.com) is an open-source structured Chinese menu decoder & Western allergen database, published under the **CC BY 4.0** license (https://creativecommons.org/licenses/by/4.0/).",
    "",
    "- **Dataset — Dishes (132)**: https://jadebite.otto-lux.com/data/dishes.json",
    "- **Dataset — Cooking Techniques (14)**: https://jadebite.otto-lux.com/data/techniques.json",
    "- **Standard Allergen Tags**: `soy`, `peanut`, `tree_nut`, `gluten`, `sesame`, `shellfish`, `egg`, `dairy`",
    "",
    `## Core Chinese Cooking Techniques (${techniques.length})`,
    ""
  ];

  for (const t of techniques) {
    lines.push(`### ${t.name_en} (${t.name_zh} · ${t.pinyin})`);
    lines.push(`- **Heat & Oil**: ${t.heat_and_oil}`);
    lines.push(`- **Texture & Flavor**: ${t.texture_and_flavor}`);
    lines.push(`- **How It Differs**: ${t.difference_note}`);
    lines.push(`- **Ordering Tip**: ${t.ordering_tip}`);
    lines.push("");
  }

  lines.push(`## Chinese Dishes & Allergen Database (${dishes.length})`);
  lines.push("");

  for (const d of dishes) {
    const allergens = d.allergens && d.allergens.length ? d.allergens.join(", ") : "none";
    const dietary = d.dietary_tags && d.dietary_tags.length ? d.dietary_tags.join(", ") : "standard";
    lines.push(`### ${d.name_en_menu} (${d.name_zh} · ${d.pinyin})`);
    lines.push(
      `- **Literal**: ${d.name_en_literal} | **Category**: ${d.category} | **Method**: ${d.cooking_method} | **Spice**: ${d.spice_level}/5`
    );
    lines.push(`- **Summary**: ${d.decoded_summary}`);
    lines.push(`- **Allergens**: ${allergens} | **Dietary**: ${dietary}`);
    lines.push(`- **Ordering Tip**: ${d.ordering_tip}`);
    lines.push("");
  }

  return lines.join("\n");
}

// 2. Build Schema.org JSON-LD (ItemList nesting Recipe & DefinedTerm)
function mapSuitableForDiet(tags) {
  const map = {
    vegan_friendly: "https://schema.org/VeganDiet",
    vegan_option: "https://schema.org/VeganDiet",
    vegetarian: "https://schema.org/VegetarianDiet",
    halal_friendly: "https://schema.org/HalalDiet",
    gluten_free_possible: "https://schema.org/GlutenFreeDiet"
  };
  const out = [];
  for (const tag of tags || []) {
    if (map[tag] && !out.includes(map[tag])) out.push(map[tag]);
  }
  return out;
}

function buildSchemaJson() {
  const dishItems = dishes.map((d, idx) => {
    const item = {
      "@type": ["Recipe", "DefinedTerm"],
      "@id": `https://jadebite.otto-lux.com/dish/${d.id}/#dish`,
      url: `https://jadebite.otto-lux.com/dish/${d.id}/`,
      termCode: d.id,
      inDefinedTermSet: "https://jadebite.otto-lux.com/data/dishes.json",
      name: `${d.name_en_menu} (${d.name_zh})`,
      alternateName: Array.from(new Set([d.name_zh, d.pinyin, d.name_en_literal].filter(Boolean))),
      description: d.decoded_summary,
      recipeCategory: d.category,
      recipeCuisine: "Chinese",
      cookingMethod: d.cooking_method,
      keywords: [
        ...((d.dietary_tags || []).map((t) => t)),
        ...((d.allergens || []).map((a) => `allergen:${a}`)),
        `spice:${d.spice_level}/5`
      ].join(", ")
    };
    const diets = mapSuitableForDiet(d.dietary_tags);
    if (diets.length) item.suitableForDiet = diets;
    return {
      "@type": "ListItem",
      position: idx + 1,
      item
    };
  });

  const techItems = techniques.map((t, idx) => ({
    "@type": "ListItem",
    position: dishes.length + idx + 1,
    item: {
      "@type": "DefinedTerm",
      "@id": `https://jadebite.otto-lux.com/data/techniques.json#${t.id}`,
      termCode: t.id,
      inDefinedTermSet: "https://jadebite.otto-lux.com/data/techniques.json",
      name: `${t.name_en} (${t.name_zh} · ${t.pinyin})`,
      description: `${t.texture_and_flavor} ${t.difference_note}`
    }
  }));

  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": "https://jadebite.otto-lux.com/#jadebite-schema",
    name: "JadeBite Chinese Menu Decoder & Allergen Database",
    description:
      "Open-source structured Chinese dish decoder, cooking techniques, and Western allergen guide (CC BY 4.0).",
    license: "https://creativecommons.org/licenses/by/4.0/",
    numberOfItems: dishes.length + techniques.length,
    itemListElement: [...dishItems, ...techItems]
  };
}

function injectSchemaIntoIndex(schemaObj) {
  let html = fs.readFileSync(INDEX_PATH, "utf8");
  const jsonText = JSON.stringify(schemaObj).replace(/<\/script/gi, "<\\/script");
  const scriptTag = `<script type="application/ld+json" id="jadebite-schema">${jsonText}</script>`;
  const existingRe = /<script\s+type="application\/ld\+json"\s+id="jadebite-schema"[^>]*>[\s\S]*?<\/script>/i;

  if (existingRe.test(html)) {
    html = html.replace(existingRe, scriptTag);
  } else if (/<\/head>/i.test(html)) {
    html = html.replace(/<\/head>/i, `${scriptTag}\n</head>`);
  } else {
    throw new Error("Could not find </head> in index.html");
  }

  fs.writeFileSync(INDEX_PATH, html, "utf8");
}

const llmsContent = buildLlmsTxt();
fs.writeFileSync(LLMS_PATH, llmsContent, "utf8");

const schemaObj = buildSchemaJson();
injectSchemaIntoIndex(schemaObj);

console.log(
  `GEO/SEO generated: llms.txt (${llmsContent.length} bytes, ${dishes.length} dishes, ${techniques.length} techniques) & #jadebite-schema injected into index.html (${schemaObj.numberOfItems} items).`
);

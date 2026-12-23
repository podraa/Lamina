/* Cosmetic display-copy catalogue. Stable IDs and all artwork/rules stay fixed. */
(function(global){
'use strict';
const fields=Object.freeze([
 {
  "id": "title.acuity-title.name",
  "group": "Titles & honours",
  "label": "Sage of Acuity",
  "default": "Sage of Acuity",
  "maxLength": 70
 },
 {
  "id": "title.verity-title.name",
  "group": "Titles & honours",
  "label": "Heart of Verity",
  "default": "Heart of Verity",
  "maxLength": 70
 },
 {
  "id": "title.valor-title.name",
  "group": "Titles & honours",
  "label": "Will of Valor",
  "default": "Will of Valor",
  "maxLength": 70
 },
 {
  "id": "title.guardian-title.name",
  "group": "Titles & honours",
  "label": "Guardian of the Three Lakes",
  "default": "Guardian of the Three Lakes",
  "maxLength": 70
 },
 {
  "id": "title.keeper.name",
  "group": "Titles & honours",
  "label": "Keeper of the Three Lakes",
  "default": "Keeper of the Three Lakes",
  "maxLength": 70
 },
 {
  "id": "title.first-victor.name",
  "group": "Titles & honours",
  "label": "First Victor of the Covenant",
  "default": "First Victor of the Covenant",
  "maxLength": 70
 },
 {
  "id": "honour.champion.name",
  "group": "Titles & honours",
  "label": "Champion emblem title",
  "default": "Champion",
  "maxLength": 70
 },
 {
  "id": "honour.guardian.name",
  "group": "Titles & honours",
  "label": "Guardian honour label",
  "default": "Covenant of Spirit · Guardian",
  "maxLength": 70
 },
 {
  "id": "reward.covenant-complete.name",
  "group": "Titles & honours",
  "label": "Covenant completion reveal title",
  "default": "Recognised by the Three",
  "maxLength": 70
 },
 {
  "id": "crest.spirit.name",
  "group": "Crests & frames",
  "label": "Spirit Crest",
  "default": "Spirit Crest",
  "maxLength": 70
 },
 {
  "id": "crest.spirit.description",
  "group": "Crests & frames",
  "label": "Spirit Crest description",
  "default": "Visible beside your coach identity.",
  "maxLength": 240
 },
 {
  "id": "collection.guardian.name",
  "group": "Crests & frames",
  "label": "Guardian profile collection",
  "default": "Guardian profile collection",
  "maxLength": 70
 },
 {
  "id": "collection.guardian.description",
  "group": "Crests & frames",
  "label": "Guardian collection description",
  "default": "Three exclusive lake banners and the Guardian frame for your public coach profile.",
  "maxLength": 240
 },
 {
  "id": "frame.standard.name",
  "group": "Crests & frames",
  "label": "Standard frame",
  "default": "Standard frame",
  "maxLength": 70
 },
 {
  "id": "frame.guardian.name",
  "group": "Crests & frames",
  "label": "Guardian frame",
  "default": "Guardian frame",
  "maxLength": 70
 },
 {
  "id": "accent.slate.name",
  "group": "Profile colours",
  "label": "Slate",
  "default": "Slate",
  "maxLength": 70
 },
 {
  "id": "accent.gold.name",
  "group": "Profile colours",
  "label": "Gold",
  "default": "Gold",
  "maxLength": 70
 },
 {
  "id": "accent.blue.name",
  "group": "Profile colours",
  "label": "Ocean",
  "default": "Ocean",
  "maxLength": 70
 },
 {
  "id": "accent.green.name",
  "group": "Profile colours",
  "label": "Forest",
  "default": "Forest",
  "maxLength": 70
 },
 {
  "id": "accent.rose.name",
  "group": "Profile colours",
  "label": "Rose",
  "default": "Rose",
  "maxLength": 70
 },
 {
  "id": "accent.violet.name",
  "group": "Profile colours",
  "label": "Amethyst",
  "default": "Amethyst",
  "maxLength": 70
 },
 {
  "id": "banner.auto.name",
  "group": "Banners",
  "label": "Equipped appearance",
  "default": "Equipped appearance",
  "maxLength": 70
 },
 {
  "id": "banner.arena.name",
  "group": "Banners",
  "label": "Arena",
  "default": "Arena",
  "maxLength": 70
 },
 {
  "id": "banner.spectrum.name",
  "group": "Banners",
  "label": "Spectrum",
  "default": "Spectrum",
  "maxLength": 70
 },
 {
  "id": "banner.summit.name",
  "group": "Banners",
  "label": "Summit",
  "default": "Summit",
  "maxLength": 70
 },
 {
  "id": "banner.midnight.name",
  "group": "Banners",
  "label": "Midnight",
  "default": "Midnight",
  "maxLength": 70
 },
 {
  "id": "banner.verdant.name",
  "group": "Banners",
  "label": "Verdant",
  "default": "Verdant",
  "maxLength": 70
 },
 {
  "id": "banner.champion-gilded.name",
  "group": "Banners",
  "label": "Gilded Arena",
  "default": "Gilded Arena",
  "maxLength": 70
},
 {
  "id": "banner.champion-platinum.name",
  "group": "Banners",
  "label": "Platinum Stage",
  "default": "Platinum Stage",
  "maxLength": 70
},
 {
  "id": "banner.champion-crimson.name",
  "group": "Banners",
  "label": "Crimson Court",
  "default": "Crimson Court",
  "maxLength": 70
},
 {
  "id": "banner.covenant-acuity.name",
  "group": "Banners",
  "label": "Lake Acuity",
  "default": "Lake Acuity",
  "maxLength": 70
 },
 {
  "id": "banner.covenant-verity.name",
  "group": "Banners",
  "label": "Lake Verity",
  "default": "Lake Verity",
  "maxLength": 70
 },
 {
  "id": "banner.covenant-valor.name",
  "group": "Banners",
  "label": "Lake Valor",
  "default": "Lake Valor",
  "maxLength": 70
 },
 {
  "id": "banner.covenant.name",
  "group": "Banners",
  "label": "Covenant banner",
  "default": "Covenant banner",
  "maxLength": 70
 },
 {
  "id": "banner.legacy.name",
  "group": "Banners",
  "label": "Covenant of the Lakes",
  "default": "Covenant of the Lakes",
  "maxLength": 70
 },
 {
  "id": "banner.covenant.description",
  "group": "Banners",
  "label": "Covenant banner description",
  "default": "Visible on your profile.",
  "maxLength": 240
 },
 {
  "id": "theme.threefold-spirit.name",
  "group": "Covenant themes",
  "label": "Onyx Black",
  "default": "Onyx Black",
  "maxLength": 70
 },
 {
  "id": "theme.threefold-spirit.description",
  "group": "Covenant themes",
  "label": "Onyx Black description",
  "default": "Azelf · Willpower. Obsidian, lapis-blue inlays and sharp, decisive geometry inspired by Lake Valor.",
  "maxLength": 240
 },
 {
  "id": "theme.threefold-spirit-amethyst.name",
  "group": "Covenant themes",
  "label": "Ivory White",
  "default": "Ivory White",
  "maxLength": 70
 },
 {
  "id": "theme.threefold-spirit-amethyst.description",
  "group": "Covenant themes",
  "label": "Ivory White description",
  "default": "Uxie · Knowledge. Porcelain, champagne-gold detailing and a quiet closed-eye seal inspired by Lake Acuity.",
  "maxLength": 240
 },
 {
  "id": "theme.threefold-spirit-jade.name",
  "group": "Covenant themes",
  "label": "Crimson Verity",
  "default": "Crimson Verity",
  "maxLength": 70
 },
 {
  "id": "theme.threefold-spirit-jade.description",
  "group": "Covenant themes",
  "label": "Crimson Verity description",
  "default": "Mesprit · Emotion. Deep wine, rose-quartz metallic accents and soft intersecting curves inspired by Lake Verity.",
  "maxLength": 240
 },
 {
  "id": "theme.amber.name",
  "group": "Standard themes",
  "label": "Amber",
  "default": "Amber",
  "maxLength": 70
 },
 {
  "id": "theme.slate.name",
  "group": "Standard themes",
  "label": "Slate",
  "default": "Slate",
  "maxLength": 70
 },
 {
  "id": "theme.onyx.name",
  "group": "Standard themes",
  "label": "Onyx",
  "default": "Onyx",
  "maxLength": 70
 },
 {
  "id": "theme.graphite.name",
  "group": "Standard themes",
  "label": "Graphite",
  "default": "Graphite",
  "maxLength": 70
 },
 {
  "id": "theme.monochrome.name",
  "group": "Standard themes",
  "label": "Monochrome",
  "default": "Monochrome",
  "maxLength": 70
 },
 {
  "id": "theme.ivory.name",
  "group": "Standard themes",
  "label": "Ivory",
  "default": "Ivory",
  "maxLength": 70
 },
 {
  "id": "theme.rose.name",
  "group": "Standard themes",
  "label": "Rose",
  "default": "Rose",
  "maxLength": 70
 },
 {
  "id": "theme.crimson.name",
  "group": "Standard themes",
  "label": "Crimson",
  "default": "Crimson",
  "maxLength": 70
 },
 {
  "id": "theme.ember.name",
  "group": "Standard themes",
  "label": "Ember",
  "default": "Ember",
  "maxLength": 70
 },
 {
  "id": "theme.orange.name",
  "group": "Standard themes",
  "label": "Orange",
  "default": "Orange",
  "maxLength": 70
 },
 {
  "id": "theme.gold.name",
  "group": "Standard themes",
  "label": "Gold",
  "default": "Gold",
  "maxLength": 70
 },
 {
  "id": "theme.emerald.name",
  "group": "Standard themes",
  "label": "Emerald",
  "default": "Emerald",
  "maxLength": 70
 },
 {
  "id": "theme.forest.name",
  "group": "Standard themes",
  "label": "Forest",
  "default": "Forest",
  "maxLength": 70
 },
 {
  "id": "theme.jade.name",
  "group": "Standard themes",
  "label": "Jade",
  "default": "Jade",
  "maxLength": 70
 },
 {
  "id": "theme.mint.name",
  "group": "Standard themes",
  "label": "Mint",
  "default": "Mint",
  "maxLength": 70
 },
 {
  "id": "theme.cyan.name",
  "group": "Standard themes",
  "label": "Cyan",
  "default": "Cyan",
  "maxLength": 70
 },
 {
  "id": "theme.teal.name",
  "group": "Standard themes",
  "label": "Teal",
  "default": "Teal",
  "maxLength": 70
 },
 {
  "id": "theme.aqua.name",
  "group": "Standard themes",
  "label": "Aqua",
  "default": "Aqua",
  "maxLength": 70
 },
 {
  "id": "theme.arctic.name",
  "group": "Standard themes",
  "label": "Arctic",
  "default": "Arctic",
  "maxLength": 70
 },
 {
  "id": "theme.deepsea.name",
  "group": "Standard themes",
  "label": "Deep Sea",
  "default": "Deep Sea",
  "maxLength": 70
 },
 {
  "id": "theme.sky.name",
  "group": "Standard themes",
  "label": "Sky Blue",
  "default": "Sky Blue",
  "maxLength": 70
 },
 {
  "id": "theme.azure.name",
  "group": "Standard themes",
  "label": "Azure",
  "default": "Azure",
  "maxLength": 70
 },
 {
  "id": "theme.cobalt.name",
  "group": "Standard themes",
  "label": "Cobalt",
  "default": "Cobalt",
  "maxLength": 70
 },
 {
  "id": "theme.navy.name",
  "group": "Standard themes",
  "label": "Navy",
  "default": "Navy",
  "maxLength": 70
 },
 {
  "id": "theme.ocean.name",
  "group": "Standard themes",
  "label": "Ocean",
  "default": "Ocean",
  "maxLength": 70
 },
 {
  "id": "theme.sapphire.name",
  "group": "Standard themes",
  "label": "Sapphire",
  "default": "Sapphire",
  "maxLength": 70
 },
 {
  "id": "theme.steelblue.name",
  "group": "Standard themes",
  "label": "Steel Blue",
  "default": "Steel Blue",
  "maxLength": 70
 },
 {
  "id": "theme.dusk.name",
  "group": "Standard themes",
  "label": "Dusk",
  "default": "Dusk",
  "maxLength": 70
 },
 {
  "id": "theme.midnight.name",
  "group": "Standard themes",
  "label": "Midnight",
  "default": "Midnight",
  "maxLength": 70
 },
 {
  "id": "theme.violet.name",
  "group": "Standard themes",
  "label": "Violet",
  "default": "Violet",
  "maxLength": 70
 },
 {
  "id": "theme.lavender.name",
  "group": "Standard themes",
  "label": "Lavender",
  "default": "Lavender",
  "maxLength": 70
 },
 {
  "id": "theme.indigo.name",
  "group": "Standard themes",
  "label": "Indigo",
  "default": "Indigo",
  "maxLength": 70
 },
 {
  "id": "theme.nebula.name",
  "group": "Standard themes",
  "label": "Nebula",
  "default": "Nebula",
  "maxLength": 70
 },
 {
  "id": "theme.rosepaper.name",
  "group": "Standard themes",
  "label": "Rose Paper",
  "default": "Rose Paper",
  "maxLength": 70
 },
 {
  "id": "theme.fuchsia.name",
  "group": "Standard themes",
  "label": "Fuchsia",
  "default": "Fuchsia",
  "maxLength": 70
 },
 {
  "id": "theme.paper.name",
  "group": "Standard themes",
  "label": "Paper",
  "default": "Paper",
  "maxLength": 70
 },
 {
  "id": "theme.porcelain.name",
  "group": "Standard themes",
  "label": "Porcelain",
  "default": "Porcelain",
  "maxLength": 70
 },
 {
  "id": "theme.snowfall.name",
  "group": "Standard themes",
  "label": "Snowfall",
  "default": "Snowfall",
  "maxLength": 70
 },
 {
  "id": "theme.cloud.name",
  "group": "Standard themes",
  "label": "Cloud",
  "default": "Cloud",
  "maxLength": 70
 },
 {
  "id": "theme.linen.name",
  "group": "Standard themes",
  "label": "Linen",
  "default": "Linen",
  "maxLength": 70
 },
 {
  "id": "theme.sage-light.name",
  "group": "Standard themes",
  "label": "Sage Light",
  "default": "Sage Light",
  "maxLength": 70
 },
 {
  "id": "theme.mint-light.name",
  "group": "Standard themes",
  "label": "Mint Light",
  "default": "Mint Light",
  "maxLength": 70
 },
 {
  "id": "theme.sky-light.name",
  "group": "Standard themes",
  "label": "Sky Light",
  "default": "Sky Light",
  "maxLength": 70
 },
 {
  "id": "theme.lavender-light.name",
  "group": "Standard themes",
  "label": "Lavender Light",
  "default": "Lavender Light",
  "maxLength": 70
 },
 {
  "id": "theme.rose-light.name",
  "group": "Standard themes",
  "label": "Rose Light",
  "default": "Rose Light",
  "maxLength": 70
 },
 {
  "id": "theme.pikachu.name",
  "group": "Standard themes",
  "label": "Pikachu",
  "default": "Pikachu",
  "maxLength": 70
 },
 {
  "id": "theme.charizard.name",
  "group": "Standard themes",
  "label": "Charizard",
  "default": "Charizard",
  "maxLength": 70
 },
 {
  "id": "theme.blastoise.name",
  "group": "Standard themes",
  "label": "Blastoise",
  "default": "Blastoise",
  "maxLength": 70
 },
 {
  "id": "theme.venusaur.name",
  "group": "Standard themes",
  "label": "Venusaur",
  "default": "Venusaur",
  "maxLength": 70
 },
 {
  "id": "theme.gengar.name",
  "group": "Standard themes",
  "label": "Gengar",
  "default": "Gengar",
  "maxLength": 70
 },
 {
  "id": "theme.umbreon.name",
  "group": "Standard themes",
  "label": "Umbreon",
  "default": "Umbreon",
  "maxLength": 70
 },
 {
  "id": "theme.lucario.name",
  "group": "Standard themes",
  "label": "Lucario",
  "default": "Lucario",
  "maxLength": 70
 },
 {
  "id": "theme.cyberpunk-neon.name",
  "group": "Standard themes",
  "label": "Cyberpunk Neon",
  "default": "Cyberpunk Neon",
  "maxLength": 70
 },
 {
  "id": "theme.synthwave.name",
  "group": "Standard themes",
  "label": "Synthwave",
  "default": "Synthwave",
  "maxLength": 70
 },
 {
  "id": "theme.vaporwave.name",
  "group": "Standard themes",
  "label": "Vaporwave",
  "default": "Vaporwave",
  "maxLength": 70
 },
 {
  "id": "theme.glitch.name",
  "group": "Standard themes",
  "label": "Glitch",
  "default": "Glitch",
  "maxLength": 70
 },
 {
  "id": "theme.crt.name",
  "group": "Standard themes",
  "label": "CRT",
  "default": "CRT",
  "maxLength": 70
 },
 {
  "id": "theme.galaxy.name",
  "group": "Standard themes",
  "label": "Galaxy",
  "default": "Galaxy",
  "maxLength": 70
 },
 {
  "id": "theme.sakura.name",
  "group": "Standard themes",
  "label": "Sakura",
  "default": "Sakura",
  "maxLength": 70
 },
 {
  "id": "theme.matcha.name",
  "group": "Standard themes",
  "label": "Matcha",
  "default": "Matcha",
  "maxLength": 70
 },
 {
  "id": "theme.copper.name",
  "group": "Standard themes",
  "label": "Copper",
  "default": "Copper",
  "maxLength": 70
 },
 {
  "id": "theme.wine.name",
  "group": "Standard themes",
  "label": "Wine",
  "default": "Wine",
  "maxLength": 70
 },
 {
  "id": "theme.terracotta.name",
  "group": "Standard themes",
  "label": "Terracotta",
  "default": "Terracotta",
  "maxLength": 70
 },
 {
  "id": "theme.pine.name",
  "group": "Standard themes",
  "label": "Pine",
  "default": "Pine",
  "maxLength": 70
 },
 {
  "id": "theme.olive.name",
  "group": "Standard themes",
  "label": "Olive",
  "default": "Olive",
  "maxLength": 70
 },
 {
  "id": "theme.lagoon.name",
  "group": "Standard themes",
  "label": "Lagoon",
  "default": "Lagoon",
  "maxLength": 70
 },
 {
  "id": "theme.denim.name",
  "group": "Standard themes",
  "label": "Denim",
  "default": "Denim",
  "maxLength": 70
 },
 {
  "id": "theme.plum.name",
  "group": "Standard themes",
  "label": "Plum",
  "default": "Plum",
  "maxLength": 70
 },
 {
  "id": "theme.peony.name",
  "group": "Standard themes",
  "label": "Peony",
  "default": "Peony",
  "maxLength": 70
 },
 {
  "id": "theme.aurora.name",
  "group": "Standard themes",
  "label": "Aurora",
  "default": "Aurora",
  "maxLength": 70
 },
 {
  "id": "theme.eclipse.name",
  "group": "Standard themes",
  "label": "Eclipse",
  "default": "Eclipse",
  "maxLength": 70
 },
 {
  "id": "theme.terminal.name",
  "group": "Standard themes",
  "label": "Terminal",
  "default": "Terminal",
  "maxLength": 70
 },
 {
  "id": "theme.paper-blue.name",
  "group": "Standard themes",
  "label": "Paper Blue",
  "default": "Paper Blue",
  "maxLength": 70
 },
 {
  "id": "theme.cream.name",
  "group": "Standard themes",
  "label": "Cream",
  "default": "Cream",
  "maxLength": 70
 },
 {
  "id": "theme.mist.name",
  "group": "Standard themes",
  "label": "Mist",
  "default": "Mist",
  "maxLength": 70
 },
 {
  "id": "artifact.layers.name",
  "group": "Museum rewards",
  "label": "The Hidden Layer",
  "default": "The Hidden Layer",
  "maxLength": 70
 },
 {
  "id": "artifact.layers.description",
  "group": "Museum rewards",
  "label": "The Hidden Layer description",
  "default": "The first seal of the Lamina archive. Found, never purchased.",
  "maxLength": 240
 },
 {
  "id": "artifact.anomaly.name",
  "group": "Museum rewards",
  "label": "Anomaly imprint",
  "default": "Anomaly imprint",
  "maxLength": 70
 },
 {
  "id": "artifact.anomaly.description",
  "group": "Museum rewards",
  "label": "Anomaly imprint description",
  "default": "A trace of a fleeting disturbance in the Lamina archive.",
  "maxLength": 240
 },
 {
  "id": "artifact.page.name",
  "group": "Museum rewards",
  "label": "The Lost Page",
  "default": "The Lost Page",
  "maxLength": 70
 },
 {
  "id": "artifact.page.description",
  "group": "Museum rewards",
  "label": "The Lost Page description",
  "default": "A recovered leaf of the archive, reconstructed from three separated impressions.",
  "maxLength": 240
 },
 {
  "id": "artifact.visitor.name",
  "group": "Museum rewards",
  "label": "Visitor’s calling card",
  "default": "Visitor’s calling card",
  "maxLength": 70
 },
 {
  "id": "artifact.visitor.description",
  "group": "Museum rewards",
  "label": "Visitor’s calling card description",
  "default": "A note left by an unnamed wanderer who briefly passed through the archive.",
  "maxLength": 240
 },
 {
  "id": "artifact.origin.name",
  "group": "Museum rewards",
  "label": "Covenant of the Lakes",
  "default": "Covenant of the Lakes",
  "maxLength": 70
 },
 {
  "id": "artifact.origin.description",
  "group": "Museum rewards",
  "label": "Covenant of the Lakes description",
  "default": "The three lake seals, united. Unlocks the Keeper of the Three Lakes title and exclusive profile banner.",
  "maxLength": 240
 },
 {
  "id": "artifact.acuity.name",
  "group": "Museum rewards",
  "label": "Seal of Acuity",
  "default": "Seal of Acuity",
  "maxLength": 70
 },
 {
  "id": "artifact.acuity.description",
  "group": "Museum rewards",
  "label": "Seal of Acuity description",
  "default": "Knowledge has recognised you. Unlocks the Sage of Acuity title.",
  "maxLength": 240
 },
 {
  "id": "artifact.verity.name",
  "group": "Museum rewards",
  "label": "Seal of Verity",
  "default": "Seal of Verity",
  "maxLength": 70
 },
 {
  "id": "artifact.verity.description",
  "group": "Museum rewards",
  "label": "Seal of Verity description",
  "default": "Emotion has recognised you. Unlocks the Heart of Verity title.",
  "maxLength": 240
 },
 {
  "id": "artifact.valor.name",
  "group": "Museum rewards",
  "label": "Seal of Valor",
  "default": "Seal of Valor",
  "maxLength": 70
 },
 {
  "id": "artifact.valor.description",
  "group": "Museum rewards",
  "label": "Seal of Valor description",
  "default": "Willpower has recognised you. Unlocks the Will of Valor title.",
  "maxLength": 240
 },
 {
  "id": "artifact.spirit.name",
  "group": "Museum rewards",
  "label": "Covenant of Spirit",
  "default": "Covenant of Spirit",
  "maxLength": 70
 },
 {
  "id": "artifact.spirit.description",
  "group": "Museum rewards",
  "label": "Covenant of Spirit description",
  "default": "The three lake seals united. Unlocks the Spirit Crest, Threefold Spirit theme, Covenant banner and Guardian of the Three Lakes title.",
  "maxLength": 240
 }
].map(Object.freeze));
const byId=new Map(fields.map(field=>[field.id,field]));
let overrides=Object.create(null);
function set(values){
 const next=Object.create(null);
 for(const [id,value] of Object.entries(values||{})){const field=byId.get(id);if(field&&typeof value==='string'&&value.trim()&&value.length<=field.maxLength)next[id]=value.trim();}
 overrides=next;
}
function label(id,fallback){return overrides[id]??fallback??byId.get(id)?.default??'';}
function palette(p){return {...p,name:label('theme.'+p.id+'.name',p.name),...(p.description?{description:label('theme.'+p.id+'.description',p.description)}:{})};}
global.LaminaCosmeticCopy={fields,set,label,palette,current:()=>({...overrides})};
})(globalThis);

const OUTFITS = [
  {
    id: 'ugly-sweater',
    name: 'Ugly Sweater',
    badge: 'Classic Knit',
    image: '/assets/outfits/ugly-sweater.png',
    neckX: 50,
    neckY: 9,
    headScale: 0.42,
    aiPrompt:
      'wearing an outrageous chunky knitted red and green Christmas ugly sweater decorated with colorful felt pompoms, a stitched reindeer, and tiny glowing holiday lights, cozy jeans, red mittens, and furry winter snow boots',
  },
  {
    id: 'fancy-tux',
    name: 'Fancy Gala Tux',
    badge: 'Dapper Velvet',
    image: '/assets/outfits/fancy-tux.png',
    neckX: 50,
    neckY: 8,
    headScale: 0.41,
    aiPrompt:
      'wearing a fancy holiday gala emerald green velvet tuxedo jacket with crimson lapel trim, crisp white pleated dress shirt, oversized shimmering gold satin bow tie, white gloves, tailored trousers, and shiny black dress shoes',
  },
  {
    id: 'fancy-gown',
    name: 'Fancy Velvet Gown',
    badge: 'Holiday Sparkle',
    image: '/assets/outfits/fancy-gown.png',
    neckX: 50,
    neckY: 8,
    headScale: 0.41,
    aiPrompt:
      'wearing a fancy crimson red velvet Christmas holiday party gown trimmed with fluffy white faux fur around the collar, cuffs, and skirt hem, a golden satin waist bow, white mittens, white tights, and shiny gold buckle shoes',
  },
  {
    id: 'elf',
    name: 'North Pole Elf',
    badge: 'Toy Workshop',
    image: '/assets/outfits/elf.png',
    neckX: 50,
    neckY: 8,
    headScale: 0.41,
    aiPrompt:
      'wearing a classic North Pole workshop elf felt tunic in forest green with a scalloped red collar tipped with tiny brass jingle bells, wide leather belt with gold buckle, candy-cane striped tights, green mittens, and curled-toe red felt elf boots',
  },
  {
    id: 'gingerbread',
    name: 'Gingerbread Suit',
    badge: 'Fresh Baked',
    image: '/assets/outfits/gingerbread.png',
    neckX: 50,
    neckY: 16,
    headScale: 0.41,
    aiPrompt:
      'wearing a whimsical plush cinnamon-brown felt gingerbread cookie costume decorated with piped white icing zig-zags, glossy colorful buttons, a red-and-white peppermint bow tie, brown mittens, and frosting-trimmed winter boots',
  },
  {
    id: 'cozy-pjs',
    name: 'Cocoa PJs',
    badge: 'Slumber Cozy',
    image: '/assets/outfits/cozy-pjs.png',
    neckX: 46,
    neckY: 8,
    headScale: 0.40,
    aiPrompt:
      'wearing cozy red-and-white candy-cane striped flannel Christmas pajamas with wooden buttons, holding a warm holiday mug of hot cocoa with fluffy marshmallows, and wearing adorable plush reindeer slippers',
  },
  {
    id: 'snowman',
    name: 'Frosty Suit',
    badge: 'Jolly & Snowy',
    image: '/assets/outfits/snowman.png',
    neckX: 50,
    neckY: 16,
    headScale: 0.43,
    aiPrompt:
      'wearing a plump fluffy white wool-felt snowman costume with a knitted red-and-green striped scarf, three shiny coal buttons, twig arms with red mittens, and tiny black winter boots',
  },
];

const HATS = [
  {
    id: 'none',
    name: 'No Hat',
    image: null,
    topOffset: 0,
    scale: 1,
    redNose: false,
    aiPrompt: '',
  },
  {
    id: 'santa-hat',
    name: 'Santa Hat',
    image: '/assets/hats/santa-hat.png',
    topOffset: -44,
    leftOffset: 6,
    scale: 1.24,
    redNose: false,
    aiPrompt: 'and wearing a plush crimson velvet Santa Claus hat with fluffy white trim and pom-pom',
  },
  {
    id: 'frosty-tophat',
    name: "Frosty's Top Hat",
    image: '/assets/hats/frosty-tophat.png',
    topOffset: -72,
    leftOffset: 2,
    scale: 1.12,
    redNose: false,
    aiPrompt: "and wearing Frosty the Snowman's tilted black wool-felt magician top hat with red ribbon and holly sprig",
  },
  {
    id: 'rudolph-antlers',
    name: 'Rudolph Antlers',
    image: '/assets/hats/rudolph-antlers.png',
    topOffset: -46,
    leftOffset: 0,
    scale: 1.44,
    redNose: true,
    aiPrompt: 'and wearing cute fuzzy felt Rudolph reindeer antlers with holly and brass jingle bells, plus a cute glowing bright red Rudolph nose',
  },
  {
    id: 'elf-cap',
    name: 'Elf Jingle Cap',
    image: '/assets/hats/elf-cap.png',
    topOffset: -98,
    leftOffset: 3,
    scale: 1.12,
    redNose: false,
    aiPrompt: 'and wearing a pointed forest-green felt North Pole elf hat with scalloped red cuff and gold jingle bells',
  },
  {
    id: 'gold-crown',
    name: 'Holiday Crown',
    image: '/assets/hats/gold-crown.png',
    topOffset: -58,
    leftOffset: 0,
    scale: 1.02,
    redNose: false,
    aiPrompt: 'and wearing a handcrafted vintage matte-gold felt royal holiday crown trimmed with crimson velvet and holly',
  },
  {
    id: 'knit-beanie',
    name: 'Pom Beanie',
    image: '/assets/hats/knit-beanie.png',
    topOffset: -86,
    leftOffset: 0,
    scale: 1.06,
    redNose: false,
    aiPrompt: 'and wearing a chunky Nordic knitted snowflake winter beanie with a fluffy white yarn pom-pom',
  },
];

const ZONES = [
  {
    id: 'courtyard',
    name: 'Snowy Courtyard',
    icon: '⛄',
    villageBounds: { xMin: 18, xMax: 56, yMin: 74, yMax: 89 },
    interiorBounds: { xMin: 24, xMax: 76, yMin: 81, yMax: 90 },
  },
  {
    id: 'porch',
    name: 'Gingerbread Porch',
    icon: '🏠',
    villageBounds: { xMin: 36, xMax: 54, yMin: 68, yMax: 77 },
    interiorBounds: { xMin: 30, xMax: 70, yMin: 82, yMax: 90 },
  },
  {
    id: 'pond',
    name: 'Skating Pond',
    icon: '⛸️',
    villageBounds: { xMin: 62, xMax: 78, yMin: 74, yMax: 84 },
    interiorBounds: { xMin: 15, xMax: 34, yMin: 78, yMax: 88 },
  },
  {
    id: 'tree',
    name: 'Christmas Tree',
    icon: '🎄',
    villageBounds: { xMin: 66, xMax: 80, yMin: 63, yMax: 72 },
    interiorBounds: { xMin: 65, xMax: 84, yMin: 76, yMax: 87 },
  },
  {
    id: 'lane',
    name: 'Candy-Cane Lane',
    icon: '🍬',
    villageBounds: { xMin: 10, xMax: 29, yMin: 67, yMax: 82 },
    interiorBounds: { xMin: 14, xMax: 33, yMin: 78, yMax: 88 },
  },
];

const QUICK_PHRASES = [
  'Merry Christmas! 🎄',
  'Ho Ho Ho! 🎅',
  'Snowball fight! ❄️',
  'Pass the cookies! 🍪',
  'Happy Birthday! 🎩',
  'Watch me dance! 💃',
  'Hot cocoa time! ☕',
  'My nose is glowing! 🔴',
];

function getOutfit(id) {
  return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
}

function getHat(id) {
  return HATS.find((h) => h.id === id) || HATS[0];
}

function getZone(id) {
  return ZONES.find((z) => z.id === id) || ZONES[0];
}

function pickPositionInZone(zoneId, existingChars = []) {
  const zone = getZone(zoneId);
  const b = zone.villageBounds;

  // Try several random spots and pick the one furthest from existing characters to avoid overlap
  let best = { x: (b.xMin + b.xMax) / 2, y: (b.yMin + b.yMax) / 2 };
  let bestDist = -1;

  for (let i = 0; i < 18; i++) {
    const x = +(b.xMin + Math.random() * (b.xMax - b.xMin)).toFixed(2);
    const y = +(b.yMin + Math.random() * (b.yMax - b.yMin)).toFixed(2);
    let minD = 999;
    for (const c of existingChars) {
      const dx = (c.x - x) * 1.4;
      const dy = (c.y - y) * 1.8;
      const d = Math.hypot(dx, dy);
      if (d < minD) minD = d;
    }
    if (minD > bestDist) {
      bestDist = minD;
      best = { x, y };
    }
  }
  return best;
}

module.exports = {
  OUTFITS,
  HATS,
  ZONES,
  QUICK_PHRASES,
  getOutfit,
  getHat,
  getZone,
  pickPositionInZone,
};

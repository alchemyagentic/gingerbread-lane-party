const OUTFITS = [
  {
    id: 'ugly-sweater',
    name: 'Ugly Sweater',
    emoji: '🧶',
    badge: 'Holiday Classic',
    preview: '/assets/outfits/ugly-sweater.png',
    prompt:
      'wearing a hilarious chunky hand-knitted red-and-green Christmas ugly sweater covered in colorful wool pompoms, a cute stitched reindeer face, and tiny glowing multicolored fairy bulbs, cozy cuffed denim jeans, knitted mittens, and cute brown felt cowboy snow boots',
  },
  {
    id: 'nashville-cowboy',
    name: 'Nashville Cowboy',
    emoji: '🤠',
    badge: 'Music City',
    preview: '/assets/outfits/ugly-sweater.png',
    prompt:
      'wearing a festive Nashville Music City Christmas western outfit: a crimson felt cowboy hat with a sprig of holly tucked in the band, a holiday plaid flannel shirt under a cozy shearling-lined fringed suede western vest, shiny gold star belt buckle, denim jeans, stitched red-and-gold holiday cowboy boots, and holding a miniature wooden acoustic guitar',
  },
  {
    id: 'opry-star',
    name: 'Opry Rhinestone Star',
    emoji: '🎸',
    badge: 'Grand Ole Opry',
    preview: '/assets/outfits/fancy-tux.png',
    prompt:
      'wearing a dazzling 1960s Grand Ole Opry Christmas Nudie-suit style holiday stage outfit: shimmering snow-white and holly-red velvet western jacket embroidered with golden music notes, snowflakes, and rhinestone sparkles, festive scarf tie, tailored trousers or sparkly skirt, festive holiday cowboy boots, and holding a tiny vintage acoustic guitar or chrome microphone',
  },
  {
    id: 'fancy-tux',
    name: 'Fancy Velvet Tux',
    emoji: '🤵',
    badge: 'Holiday Gala',
    preview: '/assets/outfits/fancy-tux.png',
    prompt:
      'wearing a dapper fancy holiday gala emerald green velvet tuxedo jacket with crimson satin lapel trim, crisp white pleated dress shirt, oversized shimmering gold satin bow tie, warm brass buttons, dark tailored trousers, white mittens, and polished black dress shoes',
  },
  {
    id: 'fancy-gown',
    name: 'Fancy Velvet Gown',
    emoji: '👗',
    badge: 'Winter Ball',
    preview: '/assets/outfits/fancy-gown.png',
    prompt:
      'wearing an enchanting crimson red velvet Christmas holiday party gown trimmed with fluffy white faux fur around the collar, cuffs, and puffed skirt hem, a shimmering gold satin waist sash and bow, cozy white tights, white mittens, and shiny gold buckle holiday shoes',
  },
  {
    id: 'elf',
    name: 'North Pole Elf',
    emoji: '🧝',
    badge: 'Toy Workshop',
    preview: '/assets/outfits/elf.png',
    prompt:
      'wearing a classic North Pole toy-workshop elf costume: forest-green wool felt tunic with a jagged crimson scalloped collar tipped with tiny gleaming brass jingle bells, wide leather belt with big gold buckle, candy-cane red-and-white striped tights, green mittens, and curled-toe red felt elf boots with jingle bells',
  },
  {
    id: 'gingerbread',
    name: 'Gingerbread Baker',
    emoji: '🍪',
    badge: 'Fresh Baked',
    preview: '/assets/outfits/gingerbread.png',
    prompt:
      'wearing an adorable plush baked-gingerbread felt holiday costume decorated with thick piped white royal-icing zig-zags, glossy colorful gumdrop buttons, a peppermint swirl bow tie, cute icing-trimmed snow boots, and holding a tiny frosted Christmas cookie',
  },
  {
    id: 'cozy-pjs',
    name: 'Cocoa & Candy PJs',
    emoji: '☕',
    badge: 'Fireside Cozy',
    preview: '/assets/outfits/cozy-pjs.png',
    prompt:
      'wearing cozy red-and-white candy-cane striped flannel Christmas pajamas with big wooden buttons, fuzzy plush Rudolph reindeer slippers, and holding a tiny steaming ceramic holiday mug of hot cocoa topped with fluffy marshmallows',
  },
  {
    id: 'snowman',
    name: 'Frosty Snowman',
    emoji: '⛄',
    badge: '1969 Classic',
    preview: '/assets/outfits/snowman.png',
    prompt:
      'wearing a plump fluffy white wool-felt snowman winter costume with a bright knitted red-and-green striped scarf, three shiny coal buttons, cozy red mittens, Frosty-style black silk top hat with holly, and tiny black winter boots',
  },
];

const PROPS = [
  {
    id: 'auto',
    name: 'Outfit Match',
    emoji: '✨',
    prompt: '',
  },
  {
    id: 'santa-hat',
    name: 'Santa Hat',
    emoji: '🎅',
    prompt: 'wearing a plush crimson velvet Santa hat with fluffy white trim and pom-pom',
  },
  {
    id: 'rudolph',
    name: 'Rudolph Antlers',
    emoji: '🦌',
    prompt: 'wearing fuzzy felt Rudolph reindeer antlers with holly and jingle bells plus a cute glowing bright red nose',
  },
  {
    id: 'frosty-hat',
    name: "Frosty's Top Hat",
    emoji: '🎩',
    prompt: "wearing Frosty the Snowman's jaunty black wool-felt magician top hat with red ribbon and holly",
  },
  {
    id: 'guitar',
    name: 'Nashville Guitar',
    emoji: '🎸',
    prompt: 'happily strumming a charming miniature wooden Nashville acoustic guitar with a festive red strap',
  },
  {
    id: 'crown',
    name: 'Holiday Crown',
    emoji: '👑',
    prompt: 'wearing a handcrafted vintage golden felt holiday crown trimmed with holly berries',
  },
  {
    id: 'beanie',
    name: 'Snowflake Beanie',
    emoji: '🧶',
    prompt: 'wearing a chunky knitted Nordic snowflake winter beanie with a big fluffy white yarn pom-pom',
  },
  {
    id: 'cocoa',
    name: 'Hot Cocoa Mug',
    emoji: '☕',
    prompt: 'holding a warm holiday mug of hot cocoa overflowing with fluffy miniature marshmallows',
  },
];

const STYLES = [
  {
    id: 'mix',
    name: 'Rudolph × Frosty Mix',
    desc: '1964 felt & clay stop-motion meets 1969 storybook animation',
    prompt:
      '1964 Rankin/Bass stop-motion miniature handcrafted wool-felt and warm clay puppet blended with charming 1969 Frosty the Snowman storybook holiday animation warmth',
  },
  {
    id: 'rudolph',
    name: '1964 Stop-Motion Clay',
    desc: 'Tactile wool felt, yarn knits, miniature diorama puppet',
    prompt:
      'authentic 1964 Rankin/Bass Rudolph the Red-Nosed Reindeer stop-motion handcrafted polymer clay and fuzzy wool-felt miniature holiday puppet with tactile yarn stitching and rosy painted cheeks',
  },
  {
    id: 'frosty',
    name: '1969 Frosty Cartoon',
    desc: 'Hand-painted gouache & classic ink-and-paint cel animation',
    prompt:
      'nostalgic 1969 Frosty the Snowman classic hand-painted cel-animation holiday cartoon character with warm ink outlines, soft gouache storybook coloring, and joyful expressive eyes',
  },
];

// Multi-district expanding Nashville Christmas World!
// Outdoor panorama spans 3 connected 16:9 panels (x: 0..300 across the whole world!)
// Panel 0 (0..100): Gingerbread Lane
// Panel 1 (100..200): Honky-Tonk Holiday Square (North Pole Opry!)
// Panel 2 (200..300): Starlight Reindeer Barn & Sledding Hill
const DISTRICTS = [
  {
    id: 'gingerbread',
    index: 0,
    name: 'Gingerbread Lane',
    shortName: 'Gingerbread Lane',
    emoji: '🏠',
    image: '/assets/scenes/village.jpg',
    unlockAtGuests: 0,
    description: 'Frosted gingerbread house, skating pond & Frosty buddy',
    zones: [
      { id: 'courtyard', name: 'Snowy Courtyard', emoji: '⛄', xMin: 18, xMax: 56, yMin: 75, yMax: 89 },
      { id: 'porch', name: 'Gingerbread Porch', emoji: '🏠', xMin: 36, xMax: 54, yMin: 69, yMax: 77 },
      { id: 'pond', name: 'Skating Pond', emoji: '⛸️', xMin: 62, xMax: 78, yMin: 74, yMax: 84 },
      { id: 'tree', name: 'Christmas Tree', emoji: '🎄', xMin: 67, xMax: 80, yMin: 64, yMax: 73 },
      { id: 'lane', name: 'Candy-Cane Lane', emoji: '🍬', xMin: 10, xMax: 29, yMin: 68, yMax: 82 },
    ],
  },
  {
    id: 'nashville',
    index: 1,
    name: 'Honky-Tonk Holiday Square',
    shortName: 'North Pole Opry',
    emoji: '🎸',
    image: '/assets/scenes/nashville.jpg',
    unlockAtGuests: 0,
    description: 'Nashville Broadway lights & the North Pole Opry music stage',
    zones: [
      { id: 'opry-stage', name: 'North Pole Opry Stage', emoji: '🎤', xMin: 171, xMax: 189, yMin: 70, yMax: 76 },
      { id: 'broadway', name: 'Holiday Broadway', emoji: '🎸', xMin: 118, xMax: 162, yMin: 76, yMax: 89 },
      { id: 'marquee', name: 'Opry Marquee', emoji: '✨', xMin: 138, xMax: 158, yMin: 69, yMax: 76 },
      { id: 'boot-steps', name: 'Stage Front', emoji: '🤠', xMin: 164, xMax: 190, yMin: 81, yMax: 90 },
    ],
  },
  {
    id: 'ranch',
    index: 2,
    name: 'Starlight Reindeer Barn',
    shortName: 'Reindeer Barn',
    emoji: '🛷',
    image: '/assets/scenes/ranch.jpg',
    unlockAtGuests: 0,
    description: 'Tennessee red barn, cocoa wagon & wooden sledding hill',
    zones: [
      { id: 'sled-hill', name: 'Sledding Hill', emoji: '🛷', xMin: 212, xMax: 236, yMin: 74, yMax: 88 },
      { id: 'cocoa-wagon', name: 'Hot Cocoa Wagon', emoji: '☕', xMin: 235, xMax: 256, yMin: 73, yMax: 85 },
      { id: 'barn-yard', name: 'Reindeer Barn', emoji: '🦌', xMin: 256, xMax: 284, yMin: 73, yMax: 88 },
    ],
  },
];

const ALL_ZONES = DISTRICTS.flatMap((d) =>
  d.zones.map((z) => ({ ...z, districtId: d.id, districtName: d.shortName }))
);

const QUICK_PHRASES = [
  'Merry Christmas, y’all! 🎄',
  'Yeehaw! Ho Ho Ho! 🤠🎅',
  'Meet me at the Opry Stage! 🎸',
  'Snowball fight! ❄️',
  'Pass the gingerbread! 🍪',
  'Happy Birthday! 🎩',
  'Hot cocoa time! ☕',
  'My nose is glowing! 🔴',
];

function getOutfit(id) {
  return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
}

function getProp(id) {
  return PROPS.find((p) => p.id === id) || PROPS[0];
}

function getStyle(id) {
  return STYLES.find((s) => s.id === id) || STYLES[0];
}

function getZone(id) {
  return ALL_ZONES.find((z) => z.id === id) || ALL_ZONES[0];
}

function pickPositionInZone(zoneId, existingChars = []) {
  const zone = getZone(zoneId);
  let best = { x: (zone.xMin + zone.xMax) / 2, y: (zone.yMin + zone.yMax) / 2 };
  let bestDist = -1;

  for (let i = 0; i < 20; i++) {
    const x = +(zone.xMin + Math.random() * (zone.xMax - zone.xMin)).toFixed(2);
    const y = +(zone.yMin + Math.random() * (zone.yMax - zone.yMin)).toFixed(2);
    let minD = 999;
    for (const c of existingChars) {
      const dx = (c.x - x) * 1.3;
      const dy = (c.y - y) * 1.8;
      const d = Math.hypot(dx, dy);
      if (d < minD) minD = d;
    }
    if (minD > bestDist) {
      bestDist = minD;
      best = { x, y };
    }
  }
  return { ...best, districtId: zone.districtId };
}

module.exports = {
  OUTFITS,
  PROPS,
  STYLES,
  DISTRICTS,
  ALL_ZONES,
  QUICK_PHRASES,
  getOutfit,
  getProp,
  getStyle,
  getZone,
  pickPositionInZone,
};

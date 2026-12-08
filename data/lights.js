/*
  Light Scout — fixture data.

  Sources: manufacturer product pages (aputure.com, nanlux.com, arri.com, litepanels.com, astera-led.com, kinoflo.com for LiteGear) and their data sheets, read December 2026.
  Photometrics (photo[]) are the manufacturer's published illuminance at 5600K
  (or the fixture's native CCT) for each listed configuration, with the distance it was measured at.
  Anything not published on the product page is left null rather than guessed.
  Where a value is a typical figure rather than a published one, the field name ends up
  listed in `approx` so the app can mark it.

  Fields
    id, brand, model, series
    source   'LED' | 'HMI' | 'Tungsten'
    color    'daylight' | 'bicolor' | 'fullcolor' | 'tungsten'
    form     'point' | 'fresnel' | 'openface' | 'panel' | 'tube' | 'linear' (batten / bar) | 'mat' | 'pocket'
    cct      [min, max] in K
    cri, tlci, tm30 (Rf)   numbers (average) or null
    powerW   max power draw at the wall (W). HMI/tungsten: lamp wattage.
    battery  text describing DC/battery options, or null for mains only
    ip       e.g. 'IP65' or null
    headKg   lamp head incl. yoke (kg)
    boxKg    separate control box / PSU / ballast (kg), 0 if built in
    lengthMm tubes and bars: overall length in mm (shown everywhere the light appears)
    beam     native/standard beam description
    mount    accessory mount names (for compatibility), e.g. ['Bowens']
    control  list of control methods
    noise    loudest fan mode in dBA at 1 m, or null
    photo    [{c: config, d: metres, lux}]   — first entry flagged std:true is the as-shipped config
    tier     1–6 brightness tier (see app.js TIERS)
    img      remote image (downloaded by tools/fetch-images.mjs; 'arri:ID' resolves via tools/arri-images.json)
    url      manufacturer page
*/
window.LIGHTS = [
  // ───────────────────────────── APUTURE ─────────────────────────────
  {
    id: 'ap-storm-80c', brand: 'Aputure', model: 'STORM 80c', series: 'STORM',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1800, 20000], cri: 97, tlci: 99, tm30: 96, gm: 'Full ±G', engine: 'BLAIR-CG',
    powerW: 100, battery: 'V-mount (14.4V), DC 12–19V, USB-C PD', ip: 'IP65',
    headKg: 1.35, boxKg: 0.41, beam: '60° bare · 35° reflector', mount: ['Mini ProLock'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 26.7,
    photo: [
      { c: 'Hyper Reflector', d: 3, lux: 1924, std: true },
      { c: 'Bare COB', d: 3, lux: 721 },
      { c: 'Mini Lantern', d: 3, lux: 135 },
    ],
    tier: 1, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/06.png?v=1774509842',
    url: 'https://www.aputure.com/en-US/products/storm-80c',
  },
  {
    id: 'ap-storm-400x', brand: 'Aputure', model: 'STORM 400x', series: 'STORM',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2500, 10000], cri: 95, tlci: 95, tm30: 95, gm: 'Full ±G (ASC MITC)', engine: 'BLAIR',
    powerW: 500, battery: 'Battery mount on control box (14.4V)', ip: 'IP65',
    headKg: 3.95, boxKg: 3.0, beam: '57° bare · 35° reflector', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 36,
    photo: [
      { c: '35° Reflector', d: 3, lux: 5090, std: true },
      { c: 'No Reflector', d: 3, lux: 3110 },
      { c: 'CF7 Fresnel – full spot (15°)', d: 3, lux: 23260 },
      { c: 'CF7 Fresnel – full flood (40°)', d: 3, lux: 6380 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/STORM_400x-4_850c8b9e-a631-49bc-8905-ca53e8b6b3c2.png?v=1770728510',
    url: 'https://www.aputure.com/en-US/products/storm-400x',
  },
  {
    id: 'ap-storm-700x', brand: 'Aputure', model: 'STORM 700x', series: 'STORM',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2500, 10000], cri: 95, tlci: 95, tm30: 95, gm: 'Full ±G (ASC MITC)', engine: 'BLAIR',
    powerW: 880, battery: null, ip: 'IP65',
    headKg: 5.15, boxKg: 4.1, beam: '58° bare · 35° reflector', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 36.9,
    photo: [
      { c: '35° Reflector', d: 3, lux: 18670, std: true },
      { c: 'No Reflector', d: 3, lux: 6370 },
      { c: '25° Reflector', d: 3, lux: 27190 },
      { c: 'CF10 Fresnel – full spot (15°)', d: 3, lux: 56200 },
      { c: 'CF10 Fresnel – full flood (40°)', d: 3, lux: 11900 },
    ],
    tier: 4, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/STORM700x_3.png?v=1760693781',
    url: 'https://www.aputure.com/en-US/products/storm-700x',
  },
  {
    id: 'ap-storm-1000c', brand: 'Aputure', model: 'STORM 1000c', series: 'STORM',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1800, 20000], cri: 97, tlci: 97, tm30: 96, gm: 'Full ±G', engine: 'BLAIR-CG',
    powerW: 1440, battery: null, ip: 'IP65',
    headKg: 9.66, boxKg: 6.12, beam: '67° bare · 45° reflector', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 52,
    photo: [
      { c: '45° Hyper Reflector', d: 3, lux: 14200, std: true },
      { c: 'Bare COB', d: 3, lux: 6300 },
      { c: '30° Hyper Reflector', d: 3, lux: 31000 },
      { c: '15° Hyper Reflector', d: 3, lux: 70000 },
    ],
    tier: 4, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/17_e6f24930-9523-46ff-a284-918d4f52eee3.png?v=1774336337',
    url: 'https://www.aputure.com/en-US/products/storm-1000c',
  },
  {
    id: 'ap-storm-1200x', brand: 'Aputure', model: 'STORM 1200x', series: 'STORM',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2500, 10000], cri: 95, tlci: 95, tm30: 95, gm: 'Full ±G (ASC MITC)', engine: 'BLAIR',
    powerW: 1550, battery: null, ip: 'IP65',
    headKg: 9.5, boxKg: 5.92, beam: '67° bare · 45° reflector', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 52,
    photo: [
      { c: '45° Reflector', d: 3, lux: 22500, std: true },
      { c: 'No Reflector', d: 3, lux: 8490 },
      { c: '30° Reflector', d: 3, lux: 41800 },
      { c: '15° Reflector', d: 3, lux: 96100 },
    ],
    tier: 4, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/Storm1200x_121e4cdc-728d-4739-afd0-8669a428ae31.png?v=1774336290',
    url: 'https://www.aputure.com/en-US/products/storm-1200x',
  },
  {
    id: 'ap-storm-cs32', brand: 'Aputure', model: 'STORM CS32', series: 'STORM',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1800, 20000], cri: 97, tlci: 98, tm30: 96, gm: 'Full ±G', engine: 'BLAIR-CG + Extended Red',
    powerW: 3200, battery: null, ip: 'IP65',
    headKg: 19.8, boxKg: 10.8, beam: '78° bare · 30° reflector', mount: ['Aputure Mount'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 52.6,
    photo: [
      { c: '30° Reflector', d: 3, lux: 106000, std: true },
      { c: 'No Reflector', d: 3, lux: 15000 },
    ],
    notes: 'Aputure rates it as matching a 4K HMI. Runs full output on a 120V circuit at 32A max.',
    tier: 5, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/CS32Light-12.png?v=1786342726',
    url: 'https://www.aputure.com/en-US/products/storm-cs32',
  },
  {
    id: 'ap-storm-xt52', brand: 'Aputure', model: 'STORM XT52', series: 'STORM',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2500, 10000], cri: 96, tlci: 96, tm30: 96, gm: '±G', engine: 'BLAIR',
    powerW: 5600, battery: null, ip: 'IP65',
    headKg: 31.3, boxKg: 13.4, beam: '93° bare · 20–50° reflectors', mount: ['Aputure Mount'],
    control: ['On-board', 'Sidus Link app', 'DMX', 'CRMX', 'Art-Net/sACN'], noise: 56,
    photo: [
      { c: '35° Reflector', d: 3, lux: 124400, std: true },
      { c: 'No Reflector', d: 3, lux: 22080 },
      { c: '50° Reflector', d: 3, lux: 68400 },
      { c: '25° Reflector', d: 3, lux: 222000 },
      { c: '20° Reflector', d: 5, lux: 136500 },
    ],
    notes: 'Full output needs 180–240V (32A). On 100–179V it is limited to 3,200W.',
    tier: 6, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/XT52-Medium-1_7c2aa054-c23a-4769-bb4e-3c779c383f39.png?v=1743557637',
    url: 'https://www.aputure.com/en-US/products/storm-xt52',
  },
  {
    id: 'ap-electro-storm-cs15', brand: 'Aputure', model: 'Electro Storm CS15', series: 'Electro Storm',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [2000, 10000], cri: 98, tlci: 98, tm30: 93, gm: '±G',
    powerW: 2200, battery: 'Dual 48V DC inputs', ip: 'IP65',
    headKg: 21.2, boxKg: 19, beam: '62° bare · 20/35/50° reflectors', mount: ['Aputure Mount'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'etherCON'], noise: 44,
    photo: [
      { c: '35° Reflector', d: 3, lux: 32600, std: true },
      { c: 'No Reflector', d: 3, lux: 5540 },
      { c: '50° Reflector', d: 3, lux: 16740 },
      { c: '20° Reflector', d: 3, lux: 94500 },
    ],
    tier: 5, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/CS15_Meuium_Barndoor-5.png?v=1703557992',
    url: 'https://www.aputure.com/en-US/products/electro-storm-cs15',
  },
  {
    id: 'ap-electro-storm-xt26', brand: 'Aputure', model: 'Electro Storm XT26', series: 'Electro Storm',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 97, tlci: 98, tm30: 93, gm: '±G',
    powerW: 3500, battery: 'Dual 48V DC inputs', ip: 'IP65',
    headKg: 21.2, boxKg: 20.5, beam: '62° bare · 20/35/50° reflectors', mount: ['Aputure Mount'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'etherCON'], noise: 60.5,
    photo: [
      { c: '35° Reflector', d: 3, lux: 65200, std: true },
      { c: 'No Reflector', d: 3, lux: 11320 },
      { c: '50° Reflector', d: 3, lux: 33600 },
      { c: '20° Reflector', d: 3, lux: 193100 },
    ],
    tier: 5, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/XT26_Meuium_Barndoor-5.png?v=1703558287',
    url: 'https://www.aputure.com/en-US/products/electro-storm-xt26',
  },
  {
    id: 'ap-ls-60x', brand: 'Aputure', model: 'LS 60x', series: 'Light Storm',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 96, tlci: 98, tm30: null, gm: null,
    powerW: 90, battery: 'Sony NP-F, DC 19V', ip: null,
    headKg: 1.8, boxKg: 0.37, beam: 'Focusable 15°–45°', mount: ['LS 60 lens'],
    control: ['On-board', 'Sidus Link app'], noise: null,
    photo: [
      { c: 'Spot (15°)', d: 3, lux: 4241, std: true },
      { c: 'Flood (45°)', d: 3, lux: 703 },
    ],
    tier: 1, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS60x-_2.png?v=1774402526',
    url: 'https://www.aputure.com/en-US/products/ls-60x',
  },
  {
    id: 'ap-ls-300x', brand: 'Aputure', model: 'LS 300x', series: 'Light Storm',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 96, tlci: 96, tm30: null, gm: null,
    powerW: 350, battery: 'V-mount / Gold mount on control box', ip: 'IP54',
    headKg: null, boxKg: null, systemKg: 7.3, beam: 'Bowens reflector', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX'], noise: null,
    photo: [
      { c: 'Hyper-Reflector', d: 3, lux: 1700, std: true },
      { c: 'No Reflector', d: 3, lux: 700 },
    ],
    notes: 'Aputure lists a 7.3 kg net weight for head + control box together.',
    tier: 2, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS300x-_1.png?v=1708329336',
    url: 'https://www.aputure.com/en-US/products/ls-300x',
  },
  {
    id: 'ap-ls-600x-pro', brand: 'Aputure', model: 'LS 600x Pro', series: 'Light Storm',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 96, tlci: 98, tm30: 95, gm: null,
    powerW: 720, battery: 'V-mount / Gold mount (2× batteries, 48V)', ip: 'IP65',
    headKg: 5.16, boxKg: 4.89, beam: 'Bowens · Hyper Reflector included', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Hyper Reflector', d: 3, lux: 5610, std: true },
      { c: 'No Reflector', d: 3, lux: 1880 },
      { c: 'F10 Fresnel – flood', d: 3, lux: 7070 },
      { c: 'F10 Fresnel – spot', d: 3, lux: 18510 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS600xPro-_2.png?v=1708329145',
    url: 'https://www.aputure.com/en-US/products/ls-600x-pro',
  },
  {
    id: 'ap-ls-600d-pro', brand: 'Aputure', model: 'LS 600d Pro', series: 'Light Storm',
    source: 'LED', color: 'daylight', form: 'point',
    cct: [5600, 5600], cri: 96, tlci: 96, tm30: null, gm: null,
    powerW: 720, battery: 'V-mount / Gold mount (2× batteries, 48V)', ip: 'IP54',
    headKg: 4.64, boxKg: 5.8, beam: 'Bowens · Hyper Reflector included', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Hyper Reflector', d: 3, lux: 8500, std: true },
    ],
    notes: 'Aputure rates it comparable to a 1,200W HMI (8,500+ lux @ 3 m).',
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS600dPro-_1.png?v=1708329212',
    url: 'https://www.aputure.com/en-US/products/ls-600d-pro',
  },
  {
    id: 'ap-ls-600c-pro-ii', brand: 'Aputure', model: 'LS 600c Pro II', series: 'Light Storm',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [2300, 10000], cri: 95, tlci: 98, tm30: 93, gm: '±G',
    powerW: 720, battery: 'V-mount / Gold mount (2× batteries, 48V)', ip: 'IP54',
    headKg: 5.9, boxKg: 5.4, beam: 'Bowens · Hyper Reflector included', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Hyper Reflector', d: 3, lux: 10167, std: true },
      { c: 'No Reflector', d: 3, lux: 2401 },
      { c: 'F10 Fresnel – flood', d: 3, lux: 5378 },
      { c: 'F10 Fresnel – spot', d: 3, lux: 10844 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS_600c_Pro_II-2.png?v=1761181845',
    url: 'https://www.aputure.com/en-US/products/ls-600c-pro-ii',
  },
  {
    id: 'ap-ls-1200d-pro', brand: 'Aputure', model: 'LS 1200d Pro', series: 'Light Storm',
    source: 'LED', color: 'daylight', form: 'point',
    cct: [5600, 5600], cri: 96, tlci: 98, tm30: 93, gm: null,
    powerW: 1440, battery: 'V-mount / Gold mount (48V)', ip: 'IP54',
    headKg: 8.95, boxKg: 5.8, beam: 'Bowens · Hyper Reflector included', mount: ['Bowens'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Hyper Reflector', d: 3, lux: 83100, std: true },
    ],
    notes: 'Aputure lists 83,100+ lux @ 3 m with the Hyper Reflector.',
    tier: 4, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/LS1200dPro-_2.png?v=1708329090',
    url: 'https://www.aputure.com/en-US/products/ls-1200d-pro',
  },
  {
    id: 'ap-nova-ii-1x1', brand: 'Aputure', model: 'NOVA II 1x1', series: 'NOVA',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1800, 20000], cri: 96, tlci: 96, tm30: 95, gm: 'Full ±G', engine: 'BLAIR-CG',
    powerW: 650, battery: null, ip: 'IP65',
    headKg: 11.35, boxKg: 0, beam: '35° bare · 95° flat diffuser', mount: ['NOVA 1x1'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 40,
    photo: [
      { c: 'Flat Diffuser', d: 3, lux: 2466, std: true },
      { c: 'No Modifier', d: 3, lux: 13300 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/Aputure_NOVA_II_1x1_Clean_x1000_8.png?v=1780967038',
    url: 'https://www.aputure.com/en-US/products/nova-ii-1x1',
  },
  {
    id: 'ap-nova-ii-2x1', brand: 'Aputure', model: 'NOVA II 2x1', series: 'NOVA',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1800, 20000], cri: 95, tlci: 95, tm30: 95, gm: 'Full ±G', engine: 'BLAIR-CG',
    powerW: 1250, battery: null, ip: 'IP65',
    headKg: 18.65, boxKg: 0, beam: '35° bare · 95° flat diffuser', mount: ['NOVA 2x1'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 40,
    photo: [
      { c: 'Flat Diffuser', d: 3, lux: 5130, std: true },
      { c: 'No Modifier', d: 3, lux: 28380 },
      { c: 'Dome Diffuser', d: 3, lux: 4680 },
    ],
    tier: 4, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/NOVA_II_2x1-3.png?v=1757576011',
    url: 'https://www.aputure.com/en-US/products/nova-ii-2x1',
  },
  {
    id: 'ap-nova-9-2x1', brand: 'Aputure', model: 'NOVA 9° 2x1', series: 'NOVA',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1800, 20000], cri: 95, tlci: 95, tm30: 95, gm: 'Full ±G', engine: 'BLAIR',
    powerW: 800, battery: null, ip: 'IP65',
    headKg: 19.65, boxKg: 0, beam: '9° bare (hard, punchy) · 80° flat diffuser', mount: ['NOVA 2x1'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: 40,
    photo: [
      { c: 'No Modifier (9°)', d: 5, lux: 29730, std: true },
      { c: 'Flat Diffuser', d: 5, lux: 935 },
      { c: 'Dome Diffuser (heavy frost)', d: 5, lux: 2345 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/NOVA9_2x1_-5_8a952fae-c58c-43cc-a7b3-a6841eedf32b.png?v=1769509925',
    url: 'https://www.aputure.com/en-US/products/nova-9-2x1',
  },
  {
    id: 'ap-mc-pro', brand: 'Aputure', model: 'MC Pro', series: 'MC',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [2000, 10000], cri: 96, tlci: 97, tm30: null, gm: '±G',
    powerW: 7, battery: 'Internal battery, USB-C', ip: 'IP65',
    headKg: 0.25, boxKg: 0, beam: 'Lensed mini panel', mount: ['Magnetic'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 0,
    photo: [
      { c: 'Bare', d: 1, lux: 396, std: true },
      { c: '30° Grid', d: 1, lux: 331 },
    ],
    tier: 1, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/MCPro-4.png?v=1774336376',
    url: 'https://www.aputure.com/en-US/products/mc-pro',
  },
  {
    id: 'ap-mt-pro', brand: 'Aputure', model: 'MT Pro', series: 'MT',
    source: 'LED', color: 'fullcolor', form: 'tube',
    cct: [2000, 10000], cri: 95, tlci: 98, tm30: 93, gm: '±G',
    lengthMm: 300, powerW: 9, battery: 'Internal battery (~2 hr), USB-C', ip: null,
    headKg: 0.39, boxKg: 0, beam: 'Pixel tube', mount: ['MT Pro'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 0,
    photo: [
      { c: 'Bare', d: 1, lux: 159, std: true },
    ],
    tier: 1, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/MT-Pro-3.png?v=1774336361',
    url: 'https://www.aputure.com/en-US/products/mt-pro',
  },
  {
    id: 'ap-infinibar-pb12', brand: 'Aputure', model: 'INFINIBAR PB12', series: 'INFINIBAR',
    source: 'LED', color: 'fullcolor', form: 'linear',
    cct: [2000, 10000], cri: 96, tlci: 98, tm30: 94, gm: '±G',
    lengthMm: 1204, powerW: 40, battery: 'Internal 59Wh battery (~80 min)', ip: null,
    headKg: null, boxKg: 0, beam: '120° pixel bar', mount: ['INFINIBAR rail'],
    control: ['Sidus Link app', 'DMX/RDM', 'CRMX'], noise: 0,
    photo: [
      { c: 'Bare', d: 1, lux: 593, std: true },
    ],
    tier: 1, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/InfinibarPB12-1_80b9a046-7b90-46ce-ad6c-b876f60cc7c9.png?v=1696989628',
    url: 'https://www.aputure.com/en-US/products/infinibar-pb12',
  },
  {
    id: 'ap-infinimat-2x4', brand: 'Aputure', model: 'INFINIMAT 2x4', series: 'INFINIMAT',
    source: 'LED', color: 'fullcolor', form: 'mat',
    cct: [2000, 10000], cri: 96, tlci: 97, tm30: 92, gm: '±G',
    powerW: 400, battery: 'DC 12–16.8V or 22–33.6V (V-mount)', ip: 'IP65',
    headKg: 4.8, boxKg: 7.2, beam: 'Soft mat with inflatable softbox', mount: ['INFINIMAT 2x4'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'etherCON'], noise: 29.3,
    photo: [
      { c: 'No Modifier', d: 3, lux: 1581, std: true },
      { c: 'Airbag + 1-stop diffusion', d: 1, lux: 8820 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/Aputure_INFINIMAT_LED_Clear_Softbox_Pack_Clean_x1000_25_0402d466-dbc5-4edc-a56e-c528168f32c9.png?v=1762244352',
    url: 'https://www.aputure.com/en-US/products/aputure-infinimat-2x4-with-clear-softbox',
  },
  {
    id: 'ap-infinimat-4x4', brand: 'Aputure', model: 'INFINIMAT 4x4', series: 'INFINIMAT',
    source: 'LED', color: 'fullcolor', form: 'mat',
    cct: [2000, 10000], cri: 96, tlci: 97, tm30: 92, gm: '±G',
    powerW: 800, battery: 'DC 12–16.8V or 22–33.6V (V-mount)', ip: 'IP65',
    headKg: 8.36, boxKg: 19.38, beam: 'Soft mat with inflatable softbox', mount: ['INFINIMAT 4x4'],
    control: ['On-board', 'Sidus Link app', 'DMX/RDM', 'CRMX', 'etherCON'], noise: 35.9,
    photo: [
      { c: 'No Modifier', d: 1, lux: 22070, std: true },
      { c: 'Airbag + 1-stop diffusion', d: 1, lux: 17030 },
    ],
    tier: 3, img: 'https://cdn.shopify.com/s/files/1/1343/1935/files/Aputure_INFINIMAT_LED_Clear_Softbox_Pack_Clean_x1000_41_5e53baef-0baf-4cf7-bf46-f3fb54eb1792.png?v=1762244352',
    url: 'https://www.aputure.com/en-US/products/aputure-infinimat-4x4-with-clear-softbox',
  },

  // ───────────────────────────── NANLUX ─────────────────────────────
  {
    id: 'nl-evoke-150c', brand: 'NANLUX', model: 'Evoke 150C', series: 'Evoke',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1000, 20000], cri: 98, tlci: 98, tm30: 96, gm: '±200', engine: 'Nebula C8',
    powerW: 150, battery: 'DC 14.4–28V, USB-C PD (60W min)', ip: 'IP66',
    headKg: 2.65, boxKg: 0, beam: '47° bare · 45° reflector', mount: ['FE'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM*', 'CRMX', 'Art-Net/sACN*', 'NFC'], noise: null,
    photo: [
      { c: 'RF-FE-45 Reflector (45°)', d: 3, lux: 2155, std: true },
      { c: 'Light only', d: 3, lux: 1328 },
      { c: '25° Reflector', d: 3, lux: 5460 },
    ],
    notes: '*DMX and Art-Net via the extension adapter.',
    tier: 2, img: 'https://cdn-aliyun.nanlux.com/release/1765599750664-885764-1-150C.png',
    url: 'https://www.nanlux.com/product-evoke-150c#/en',
  },
  {
    id: 'nl-evoke-600c', brand: 'NANLUX', model: 'Evoke 600C', series: 'Evoke',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1000, 20000], cri: 98, tlci: 98, tm30: 96, gm: '±200', engine: 'Nebula C8',
    powerW: 600, battery: 'DC 48V (V-mount power station)', ip: 'IP66',
    headKg: 8.61, boxKg: 0, beam: '65° bare · 25° reflector', mount: ['Bowens'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM*', 'CRMX', 'Art-Net/sACN*', 'NFC'], noise: null,
    photo: [
      { c: 'RF-BE-25 Reflector (25°)', d: 3, lux: 20820, std: true },
      { c: 'Light only', d: 3, lux: 2754 },
      { c: '45° Reflector', d: 3, lux: 7740 },
      { c: 'FL-22E Fresnel – spot (15°)', d: 3, lux: 22110 },
      { c: 'FL-22E Fresnel – flood (50°)', d: 3, lux: 3180 },
      { c: 'BE55 Parallel Beam', d: 3, lux: 51300 },
    ],
    notes: 'BE mount takes Bowens-mount modifiers. *DMX and Art-Net via the extension adapter.',
    tier: 3, img: 'https://cdn-aliyun.nanlux.com/release/1784883549680-411976-143413585-600C%E4%B8%BB%E5%9B%BE.png',
    url: 'https://www.nanlux.com/product-evoke-600c#/en',
  },
  {
    id: 'nl-evoke-900c', brand: 'NANLUX', model: 'Evoke 900C', series: 'Evoke',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1800, 20000], cri: 96, tlci: 96, tm30: 94, gm: '±200', engine: 'RGBLAC',
    powerW: 940, battery: 'DC 48V', ip: 'IP55',
    headKg: 9.54, boxKg: 4.5, beam: 'NL mount · 45° reflector', mount: ['NL'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: '45° Reflector', d: 3, lux: 12940, std: true },
      { c: 'Light only', d: 3, lux: 4341 },
      { c: '26° Reflector', d: 3, lux: 40300 },
    ],
    tier: 4, img: 'https://cdn-aliyun.nanlux.com/release/1765599799344-899795-1-900C.png',
    url: 'https://www.nanlux.com/product-evoke-900c#/en',
  },
  {
    id: 'nl-evoke-1200', brand: 'NANLUX', model: 'Evoke 1200', series: 'Evoke',
    source: 'LED', color: 'daylight', form: 'point',
    cct: [5600, 5600], cri: 96, tlci: 97, tm30: null, gm: null,
    powerW: 1200, battery: 'DC 48V', ip: null,
    headKg: 8.78, boxKg: 10.5, beam: 'NL mount · reflector included', mount: ['NL'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Reflector', d: 3, lux: 18460, std: true },
      { c: 'Light only', d: 3, lux: 5532 },
      { c: 'Fresnel – spot (11°)', d: 3, lux: 65280 },
      { c: 'Fresnel – 30°', d: 3, lux: 25560 },
      { c: 'Fresnel – flood (45°)', d: 3, lux: 15170 },
    ],
    notes: 'NANLUX rates it comparable to a 1.8kW PAR or 2.5kW HMI Fresnel.',
    tier: 4, img: 'https://cdn-aliyun.nanlux.com/release/1765599812144-918612-1-1200.png',
    url: 'https://www.nanlux.com/product-evoke-1200#/en',
  },
  {
    id: 'nl-evoke-1200b', brand: 'NANLUX', model: 'Evoke 1200B', series: 'Evoke',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 96, tlci: 97, tm30: 95, gm: null,
    powerW: 1200, battery: 'DC 48V', ip: 'IP54',
    headKg: 9.59, boxKg: 10.5, beam: 'NL mount · 26/45/60° reflectors', mount: ['NL'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: '45° Reflector', d: 3, lux: 18570, std: true },
      { c: 'Light only', d: 3, lux: 5258 },
      { c: '26° Reflector', d: 3, lux: 61030 },
    ],
    tier: 4, img: 'https://cdn-aliyun.nanlux.com/release/1765599825842-808463-1-1200B.png',
    url: 'https://www.nanlux.com/product-evoke-1200b#/en',
  },
  {
    id: 'nl-evoke-2400b', brand: 'NANLUX', model: 'Evoke 2400B', series: 'Evoke',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 96, tlci: 97, tm30: 95, gm: '±80',
    powerW: 2400, battery: 'DC 48V ×2', ip: 'IP55',
    headKg: 15, boxKg: 11.58, beam: 'NL-L mount · 15/30/45/60° reflectors', mount: ['NL-L'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: '45° Reflector', d: 3, lux: 41910, std: true },
      { c: 'Light only', d: 3, lux: 9584 },
      { c: '30° Reflector', d: 3, lux: 111800 },
      { c: '15° Reflector', d: 3, lux: 116900 },
    ],
    notes: 'Head weight is the fixture without its COB cap; yoke weight not listed separately.',
    tier: 5, img: 'https://cdn-aliyun.nanlux.com/release/1765599785608-284163-1-2400B.png',
    url: 'https://www.nanlux.com/product-evoke-2400b#/en',
  },
  {
    id: 'nl-evoke-5000b', brand: 'NANLUX', model: 'Evoke 5000B', series: 'Evoke',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 97, tlci: 98, tm30: 96, gm: '±80', engine: 'Nebula B4',
    powerW: 5200, battery: null, ip: 'IP66',
    headKg: 44, boxKg: 0, beam: '95° bare · NL-L reflectors', mount: ['NL-L'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'NFC'], noise: null,
    photo: [
      { c: '30° Reflector', d: 5, lux: 57000, std: true },
      { c: 'Light only', d: 5, lux: 7720 },
      { c: '15° Reflector', d: 5, lux: 118700 },
    ],
    notes: '5,000W at 200–240V; 5,200W at 100–125V (52A max). Power supply is built in.',
    tier: 6, img: 'https://cdn-aliyun.nanlux.com/release/1765599764155-992826-1-5000B.png',
    url: 'https://www.nanlux.com/product-evoke-5000b#/en',
  },
  {
    id: 'nl-evoke-5c', brand: 'NANLUX', model: 'Evoke 5C', series: 'Evoke',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [1000, 20000], cri: 98, tlci: 98, tm30: 96, gm: '±200', engine: 'Nebula C8',
    powerW: 6, battery: 'Internal battery (50 min at full), USB-C', ip: 'IP67',
    headKg: 0.16, boxKg: 0, beam: '25° · magnetic modifiers', mount: ['Evoke 5C magnetic'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM*', 'CRMX*', 'NFC'], noise: 0,
    photo: [
      { c: 'Light only', d: 1, lux: 496, std: true },
      { c: 'Magnetic Fresnel (25°)', d: 1, lux: 830 },
    ],
    notes: '*DMX via USB-C adapter cable, CRMX via magnetic module.',
    tier: 1, img: 'https://cdn-aliyun.nanlux.com/release/1776217233061-558282-143417608-Evoke-5C.png',
    url: 'https://www.nanlux.com/product-evoke-5c#/en',
  },
  {
    id: 'nl-dyno-650c', brand: 'NANLUX', model: 'Dyno 650C', series: 'Dyno',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 20000], cri: 95, tlci: 95, tm30: null, gm: '±100',
    powerW: 650, battery: 'DC 48V', ip: null,
    headKg: 15.18, boxKg: 4.2, beam: '160° soft panel', mount: ['Dyno 650C'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Boost mode', d: 3, lux: 2649, std: true },
      { c: 'Standard mode', d: 3, lux: 2237 },
    ],
    tier: 3, img: 'https://cdn-aliyun.nanlux.com/release/1700644561505-051144-1434625628-Dyno_650C_1200C%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-dyno-650c-1200c#/en',
  },
  {
    id: 'nl-dyno-1200c', brand: 'NANLUX', model: 'Dyno 1200C', series: 'Dyno',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 20000], cri: 95, tlci: 95, tm30: null, gm: '±100',
    powerW: 1200, battery: 'DC 48V', ip: null,
    headKg: 26.2, boxKg: 7.5, beam: '160° soft panel', mount: ['Dyno 1200C'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Boost mode', d: 3, lux: 5596, std: true },
      { c: 'Standard mode', d: 3, lux: 4718 },
    ],
    tier: 4, img: 'https://cdn-aliyun.nanlux.com/release/1700644561505-051144-1434625628-Dyno_650C_1200C%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-dyno-650c-1200c#/en',
  },
  {
    id: 'nl-tk-200', brand: 'NANLUX', model: 'TK-200', series: 'TK',
    source: 'LED', color: 'daylight', form: 'panel',
    cct: [5600, 5600], cri: 96, tlci: 98, tm30: null, gm: null,
    powerW: 240, battery: 'DC 24V', ip: null,
    headKg: 7.06, boxKg: 0.97, beam: 'Soft panel with barndoors · 890 mm wide', mount: ['TK'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [{ c: 'Light only', d: 3, lux: 901, std: true }],
    tier: 2, img: 'https://cdn-aliyun.nanlux.com/release/1700644284801-128118-14343740-TK_200_450_140B_280B%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-tk-200-450-140b-280b#/en',
  },
  {
    id: 'nl-tk-450', brand: 'NANLUX', model: 'TK-450', series: 'TK',
    source: 'LED', color: 'daylight', form: 'panel',
    cct: [5600, 5600], cri: 96, tlci: 98, tm30: null, gm: null,
    powerW: 455, battery: 'DC 48V', ip: null,
    headKg: 10.26, boxKg: 2.78, beam: 'Soft panel with barndoors · 1340 mm wide', mount: ['TK'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [{ c: 'Light only', d: 3, lux: 1776, std: true }],
    tier: 3, img: 'https://cdn-aliyun.nanlux.com/release/1700644284801-128118-14343740-TK_200_450_140B_280B%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-tk-200-450-140b-280b#/en',
  },
  {
    id: 'nl-tk-140b', brand: 'NANLUX', model: 'TK-140B', series: 'TK',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [2700, 7500], cri: 95, tlci: 98, tm30: null, gm: null,
    powerW: 160, battery: 'DC 24V', ip: null,
    headKg: 7.44, boxKg: 0.76, beam: 'Soft panel with barndoors · 890 mm wide', mount: ['TK'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [{ c: 'Light only', d: 3, lux: 428, std: true }],
    tier: 2, img: 'https://cdn-aliyun.nanlux.com/release/1700644284801-128118-14343740-TK_200_450_140B_280B%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-tk-200-450-140b-280b#/en',
  },
  {
    id: 'nl-tk-280b', brand: 'NANLUX', model: 'TK-280B', series: 'TK',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [2700, 7500], cri: 95, tlci: 98, tm30: null, gm: null,
    powerW: 280, battery: 'DC 24V', ip: null,
    headKg: 12.18, boxKg: null, beam: 'Soft panel with barndoors · 1340 mm wide', mount: ['TK'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [{ c: 'Light only', d: 3, lux: 860, std: true }],
    tier: 2, img: 'https://cdn-aliyun.nanlux.com/release/1700644284801-128118-14343740-TK_200_450_140B_280B%E4%B8%BB%E5%9B%BE.webp',
    url: 'https://www.nanlux.com/product-tk-200-450-140b-280b#/en',
  },
  {
    id: 'nl-matrix-2500b', brand: 'NANLUX', model: 'Matrix 2500B', series: 'Matrix',
    source: 'LED', color: 'bicolor', form: 'point',
    cct: [2700, 6500], cri: 98, tlci: 98, tm30: 95, gm: '±80', engine: 'Nebula B4',
    powerW: 2500, battery: null, ip: 'IP66',
    headKg: 19.25, boxKg: 0, beam: '80° bare · motorized Fresnel 16–48°', mount: ['Matrix'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'NFC'], noise: null,
    photo: [
      { c: 'Light only', d: 3, lux: 13470, std: true },
      { c: 'FL-MT25 Fresnel – spot (16°)', d: 3, lux: 103000 },
    ],
    notes: 'AC 100–240V, 28A max. Power supply is built in.',
    tier: 5, img: 'https://cdn-aliyun.nanlux.com/release/1779072049781-054879-143418916-Matrix-2500B%2B2500C_%E4%B8%BB%E5%9B%BE%EF%BC%88%E8%8B%B1%E6%96%87%EF%BC%89.png',
    url: 'https://www.nanlux.com/product-matrix-2500b-2500c#/en',
  },
  {
    id: 'nl-matrix-2500c', brand: 'NANLUX', model: 'Matrix 2500C', series: 'Matrix',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1000, 20000], cri: 98, tlci: 98, tm30: 96, gm: '±200', engine: 'Nebula C8',
    powerW: 2500, battery: null, ip: 'IP66',
    headKg: 20.75, boxKg: 0, beam: '70° bare · motorized Fresnel 16–48°', mount: ['Matrix'],
    control: ['On-board', 'NANLINK app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'NFC'], noise: null,
    photo: [
      { c: 'Light only', d: 3, lux: 9570, std: true },
    ],
    notes: 'AC 100–240V, 28A max. Power supply is built in.',
    tier: 5, img: 'https://cdn-aliyun.nanlux.com/release/1779072049781-054879-143418916-Matrix-2500B%2B2500C_%E4%B8%BB%E5%9B%BE%EF%BC%88%E8%8B%B1%E6%96%87%EF%BC%89.png',
    url: 'https://www.nanlux.com/product-matrix-2500b-2500c#/en',
  },

  // ───────────────────────────── ARRI LED ─────────────────────────────
  {
    id: 'ar-skypanel-x21', brand: 'ARRI', model: 'SkyPanel X21', series: 'SkyPanel X',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1500, 20000], cri: 99, tlci: 93, tm30: null, gm: 'Full ±G', engine: 'RGBACL',
    powerW: 800, battery: 'DC 48V input', ip: 'IP66',
    headKg: 18, boxKg: 0, beam: 'Hard (HyPer Optic) or soft (X21 Dome / S60 adapter)', mount: ['SkyPanel X21', 'SkyPanel S60'],
    control: ['On-board (removable panel)', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'Bluetooth'], noise: null,
    photo: [
      { c: 'Native hard light', d: 10, lux: 4800, std: true },
    ],
    notes: 'One light engine block of the modular X system (2:1). Accepts all S60-C front accessories via the S60 Adapter.',
    tier: 3, img: 'arri:387992',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-x',
  },
  {
    id: 'ar-skypanel-x22', brand: 'ARRI', model: 'SkyPanel X22', series: 'SkyPanel X',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1500, 20000], cri: 99, tlci: 93, tm30: null, gm: 'Full ±G', engine: 'RGBACL',
    powerW: 1600, battery: 'DC 48V input ×2', ip: 'IP66',
    headKg: 38, boxKg: 0, beam: 'Hard (HyPer Optic) or soft (X21 Domes)', mount: ['SkyPanel X21'],
    control: ['On-board (removable panel)', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'Bluetooth'], noise: null,
    photo: [
      { c: 'Native hard light', d: 10, lux: 9600, std: true },
    ],
    notes: 'Two X21 engines in a square frame.',
    tier: 4, img: 'arri:387998',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-x',
  },
  {
    id: 'ar-skypanel-x23', brand: 'ARRI', model: 'SkyPanel X23', series: 'SkyPanel X',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [1500, 20000], cri: 99, tlci: 93, tm30: null, gm: 'Full ±G', engine: 'RGBACL',
    powerW: 2400, battery: 'DC 48V input ×3', ip: 'IP66',
    headKg: 54, boxKg: 0, beam: 'Hard (HyPer Optic) or soft (X21 Domes)', mount: ['SkyPanel X21'],
    control: ['On-board (removable panel)', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'Bluetooth'], noise: null,
    photo: [
      { c: 'Native hard light', d: 10, lux: 14400, std: true },
    ],
    notes: 'Three X21 engines (2:3 vertical).',
    tier: 5, img: 'arri:388000',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-x',
  },
  {
    id: 'ar-skypanel-s60-pro', brand: 'ARRI', model: 'SkyPanel S60 Pro', series: 'SkyPanel Pro',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2800, 10000], cri: 95, tlci: 90, tm30: 92, gm: 'Full ±G', engine: 'RGBW',
    powerW: 500, battery: 'DC 48–52V', ip: 'IP20',
    headKg: 14, boxKg: 0, beam: '103° standard diffusion', mount: ['SkyPanel S60'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Bluetooth', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Standard Diffusion', d: 5, lux: 680, std: true },
      { c: 'Intensifier (71°)', d: 5, lux: 1001 },
      { c: 'Heavy Diffusion', d: 5, lux: 494 },
    ],
    notes: 'Internal power supply. Uses all S60-C front and mounting accessories.',
    tier: 3, img: 'arri:388716',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-pro',
  },
  {
    id: 'ar-skypanel-s30-c', brand: 'ARRI', model: 'SkyPanel S30-C', series: 'SkyPanel Classic',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2800, 10000], cri: 95, tlci: 91, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 200, battery: 'DC 23–36V (full output)', ip: 'IP20',
    headKg: 7.7, boxKg: 2.0, beam: '105° soft', mount: ['SkyPanel S30'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Standard Diffusion', d: 3, lux: 782, std: true },
      { c: 'Lite Diffusion', d: 3, lux: 842 },
      { c: 'Heavy Diffusion', d: 3, lux: 643 },
      { c: 'Intensifier', d: 3, lux: 1193 },
    ],
    approx: ['boxKg'],
    tier: 2, img: 'arri:32432',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-classic/s30-c',
  },
  {
    id: 'ar-skypanel-s60-c', brand: 'ARRI', model: 'SkyPanel S60-C', series: 'SkyPanel Classic',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2800, 10000], cri: 95, tlci: 90, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 400, battery: 'DC 23–36V (full output)', ip: 'IP20',
    headKg: 12.9, boxKg: 3.7, beam: '105° soft', mount: ['SkyPanel S60'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Standard Diffusion', d: 3, lux: 1535, std: true },
      { c: 'Lite Diffusion', d: 3, lux: 1561 },
      { c: 'Heavy Diffusion', d: 3, lux: 1213 },
      { c: 'Intensifier', d: 3, lux: 2431 },
    ],
    notes: 'The rental-house workhorse soft light.',
    tier: 3, img: 'arri:32456',
    url: 'https://www.arri.com/en/lighting/led-spotlights/discontinued/s60-c',
  },
  {
    id: 'ar-skypanel-s120-c', brand: 'ARRI', model: 'SkyPanel S120-C', series: 'SkyPanel Classic',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2800, 10000], cri: 95, tlci: 90, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 400, battery: 'DC 23–36V (50% output)', ip: 'IP20',
    headKg: 20.5, boxKg: 3.7, beam: '105° soft', mount: ['SkyPanel S120'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Standard Diffusion', d: 3, lux: 1556, std: true },
      { c: 'Lite Diffusion', d: 3, lux: 1628 },
      { c: 'Heavy Diffusion', d: 3, lux: 1272 },
      { c: 'Intensifier', d: 3, lux: 2425 },
    ],
    approx: ['headKg'],
    tier: 3, img: 'arri:32582',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-classic/s120-c',
  },
  {
    id: 'ar-skypanel-s360-c', brand: 'ARRI', model: 'SkyPanel S360-C', series: 'SkyPanel Classic',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2800, 10000], cri: 95, tlci: 90, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 1500, battery: null, ip: 'IP20',
    headKg: 45, boxKg: 11.2, beam: '105° soft · 1280 × 870 mm aperture', mount: ['SkyPanel S360'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Standard Diffusion', d: 3, lux: 6444, std: true },
      { c: 'Lite Diffusion', d: 3, lux: 6600 },
      { c: 'Heavy Diffusion', d: 3, lux: 5311 },
      { c: 'Intensifier', d: 3, lux: 9544 },
    ],
    tier: 4, img: 'arri:32484',
    url: 'https://www.arri.com/en/lighting/led-panel-lights/skypanel-classic/s360-c',
  },
  {
    id: 'ar-orbiter', brand: 'ARRI', model: 'Orbiter', series: 'Orbiter',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [2000, 20000], cri: 98, tlci: 95, tm30: 94, gm: 'Full ±G', engine: 'Spectra (6-color)',
    powerW: 500, battery: 'DC 48–52V', ip: 'IP20 (IP24 with rain cover)',
    headKg: 14.2, boxKg: 0, beam: '80° bare · interchangeable optics (QLM)', mount: ['ARRI QLM'],
    control: ['On-board', 'DMX/RDM', 'CRMX', 'Art-Net/sACN', 'Bluetooth'], noise: null,
    photo: [
      { c: 'Open Face 30°', d: 3, lux: 6100, std: true },
      { c: 'Open Face 15°', d: 3, lux: 18000 },
      { c: 'Open Face 60°', d: 3, lux: 2220 },
    ],
    notes: 'Quick Lighting Mount takes ARRI Open Face 15/30/60°, Fresnel, Projection, Dome and softbox optics.',
    tier: 3, img: 'arri:209312',
    url: 'https://www.arri.com/en/lighting/led-spotlights/orbiter',
  },
  {
    id: 'ar-l5-c-plus', brand: 'ARRI', model: 'L5-C Plus', series: 'L-Series Plus',
    source: 'LED', color: 'fullcolor', form: 'fresnel',
    cct: [2800, 10000], cri: 95, tlci: 92, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 135, battery: null, ip: 'IP20',
    headKg: 5.4, boxKg: 0, beam: 'Fresnel 12°–46°', mount: ['L5 front'],
    control: ['On-board', 'DMX/RDM', 'Art-Net/sACN (EtherCon)'], noise: null,
    photo: [
      { c: 'Spot (12°)', d: 3, lux: 5430, std: true },
      { c: 'Middle (31°)', d: 3, lux: 1390 },
      { c: 'Flood (46°)', d: 3, lux: 611 },
    ],
    tier: 2, img: 'arri:367544',
    url: 'https://www.arri.com/en/lighting/led-spotlights/l-series-plus',
  },
  {
    id: 'ar-l7-c-plus', brand: 'ARRI', model: 'L7-C Plus', series: 'L-Series Plus',
    source: 'LED', color: 'fullcolor', form: 'fresnel',
    cct: [2800, 10000], cri: 95, tlci: 89, tm30: null, gm: 'Full ±G', engine: 'RGBW',
    powerW: 220, battery: null, ip: 'IP20',
    headKg: 8.7, boxKg: 0, beam: 'Fresnel 12°–45°', mount: ['L7 front'],
    control: ['On-board', 'DMX/RDM', 'Art-Net/sACN (EtherCon)'], noise: null,
    photo: [
      { c: 'Spot (12°)', d: 3, lux: 12600, std: true },
      { c: 'Middle (31°)', d: 3, lux: 2840 },
      { c: 'Flood (45°)', d: 3, lux: 1460 },
    ],
    tier: 2, img: 'arri:367554',
    url: 'https://www.arri.com/en/lighting/led-spotlights/l-series-plus',
  },

  // ───────────────────────────── ARRI HMI ─────────────────────────────
  {
    id: 'ar-m8', brand: 'ARRI', model: 'M8', series: 'M-Series', subtitle: '800W HMI',
    source: 'HMI', color: 'daylight', form: 'openface',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 800, battery: null, ip: 'IP23',
    headKg: 8.4, boxKg: 5, beam: 'MAX reflector 15°–60°', mount: ['M8 front (230 mm)'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (15°)', d: 5, lux: 16200, std: true },
      { c: 'Medium (40°)', d: 5, lux: 3020 },
      { c: 'Flood (60°)', d: 5, lux: 1600 },
    ],
    approx: ['boxKg'],
    notes: 'Smallest M-Series head: punchy open-face daylight that runs easily on a house circuit. Pairs with the EB 575/800 High Speed or EB MAX 1.8 ballast. Head 476 × 350 × 319 mm.',
    tier: 3, img: 'arri:32874',
    url: 'https://www.arri.com/en/lighting/daylight/m-series/m8',
  },
  {
    id: 'ar-m18', brand: 'ARRI', model: 'M18', series: 'M-Series', subtitle: '1.8K / 1.2K HMI',
    source: 'HMI', color: 'daylight', form: 'openface',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 1800, battery: null, ip: 'IP23',
    headKg: 11.5, boxKg: 10, beam: 'MAX reflector 20°–60°', mount: ['M18 front (330 mm)'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (15°)', d: 7, lux: 22950, std: true },
      { c: 'Medium (40°)', d: 7, lux: 4325 },
      { c: 'Flood (58°)', d: 7, lux: 2245 },
    ],
    approx: ['boxKg'],
    notes: 'Runs on a household 20A circuit with a 1,800W ballast — the classic "plug-in" HMI. Ballast weight is a typical ARRI electronic ballast.',
    tier: 4, img: 'arri:32854',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/m-series/m18',
  },
  {
    id: 'ar-m40', brand: 'ARRI', model: 'M40', series: 'M-Series', subtitle: '4K / 2.5K HMI',
    source: 'HMI', color: 'daylight', form: 'openface',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 4000, battery: null, ip: 'IP23',
    headKg: 20, boxKg: 19, beam: 'MAX reflector 18°–52°', mount: ['M40 front (400 mm)'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (18°)', d: 7, lux: 40300, std: true },
      { c: 'Medium (30°)', d: 7, lux: 13500 },
      { c: 'Flood (52°)', d: 7, lux: 5000 },
    ],
    approx: ['boxKg'],
    tier: 5, img: 'arri:32858',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/m-series/m40',
  },
  {
    id: 'ar-m90', brand: 'ARRI', model: 'M90', series: 'M-Series', subtitle: '9K / 6K HMI',
    source: 'HMI', color: 'daylight', form: 'openface',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 9000, battery: null, ip: 'IP23',
    headKg: 40, boxKg: 33, beam: 'MAX reflector 16°–49°', mount: ['M90 front (571 mm)'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (15°)', d: 10, lux: 51000, std: true },
      { c: 'Medium (30°)', d: 10, lux: 14450 },
      { c: 'Flood (49°)', d: 10, lux: 7590 },
    ],
    approx: ['boxKg'],
    notes: 'ARRI rates its output as matching a 12K PAR.',
    tier: 6, img: 'arri:32860',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/m-series/m90',
  },
  {
    id: 'ar-arrimax-18-12', brand: 'ARRI', model: 'ARRIMAX 18/12', series: 'M-Series', subtitle: '18K / 12K HMI',
    source: 'HMI', color: 'daylight', form: 'openface',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 18000, battery: null, ip: 'IP23',
    headKg: 70, boxKg: 50, beam: 'MAX faceted reflector 15°–50° (580 mm)', mount: ['ARRIMAX front (740 mm)'],
    control: ['Ballast (dim 50–100%)', 'DMX (EB MAX ballast)'], noise: null,
    photo: [
      { c: 'Spot (15°)', d: 15, lux: 55300, std: true },
      { c: 'Flood (50°)', d: 15, lux: 5700 },
    ],
    notes: 'The biggest open-face HMI in the ARRI range — sun through windows, night exteriors, big bounce. Runs an 18K or 12K globe. Head 1,051 × 784 × 942 mm; plan a crank or rolling stand and a dedicated feed (≈150 A @ 120V, or 3-phase / 208–240V distro).',
    tier: 6, img: 'arri:32916',
    url: 'https://www.arri.com/en/lighting/daylight/m-series/arrimax-18-12',
  },
  {
    id: 'ar-d5', brand: 'ARRI', model: 'True Blue D5', series: 'True Blue D', subtitle: '575W HMI Fresnel',
    source: 'HMI', color: 'daylight', form: 'fresnel',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 575, battery: null, ip: 'IP23',
    headKg: 5.9, boxKg: 5, beam: 'Fresnel 6°–56°', mount: ['197 mm accessory'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (6°)', d: 7, lux: 6561, std: true },
      { c: 'Medium (30°)', d: 7, lux: 1414 },
      { c: 'Flood (56°)', d: 7, lux: 591 },
    ],
    approx: ['boxKg'],
    tier: 3, img: 'arri:32926',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/true-blue-d/d5',
  },
  {
    id: 'ar-d12', brand: 'ARRI', model: 'True Blue D12', series: 'True Blue D', subtitle: '1.2K HMI Fresnel',
    source: 'HMI', color: 'daylight', form: 'fresnel',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 1200, battery: null, ip: 'IP23',
    headKg: 9.4, boxKg: 10, beam: 'Fresnel from 7.5° spot', mount: ['230 mm accessory'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (7.5°)', d: 9, lux: 7315, std: true },
      { c: 'Medium (30°)', d: 9, lux: 1701 },
      { c: 'Flood (50°)', d: 9, lux: 864 },
    ],
    approx: ['boxKg'],
    tier: 4, img: 'arri:32928',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/true-blue-d/d12',
  },
  {
    id: 'ar-d25', brand: 'ARRI', model: 'True Blue D25', series: 'True Blue D', subtitle: '2.5K HMI Fresnel',
    source: 'HMI', color: 'daylight', form: 'fresnel',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 2500, battery: null, ip: 'IP23',
    headKg: 15.5, boxKg: 17, beam: 'Fresnel from 6° spot', mount: ['330 mm accessory'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (6°)', d: 12, lux: 11269, std: true },
      { c: 'Medium (30°)', d: 12, lux: 1924 },
      { c: 'Flood (59°)', d: 12, lux: 852 },
    ],
    approx: ['boxKg'],
    tier: 5, img: 'arri:32930',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/true-blue-d/d25',
  },
  {
    id: 'ar-d40', brand: 'ARRI', model: 'True Blue D40', series: 'True Blue D', subtitle: '4K HMI Fresnel',
    source: 'HMI', color: 'daylight', form: 'fresnel',
    cct: [6000, 6000], cri: null, tlci: null, tm30: null, gm: null,
    powerW: 4000, battery: null, ip: 'IP23',
    headKg: 18, boxKg: 19, beam: 'Fresnel from 6.5° spot', mount: ['400 mm accessory'],
    control: ['Ballast (dim 50–100%)'], noise: null,
    photo: [
      { c: 'Spot (6.5°)', d: 16, lux: 7717, std: true },
      { c: 'Medium (30°)', d: 16, lux: 1766 },
      { c: 'Flood (61°)', d: 16, lux: 760 },
    ],
    approx: ['boxKg'],
    tier: 5, img: 'arri:32932',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/daylight/true-blue-d/d40',
  },

  // ───────────────────────────── ARRI TUNGSTEN ─────────────────────────────
  {
    id: 'ar-t1', brand: 'ARRI', model: 'True Blue T1', series: 'True Blue T', subtitle: '1K Tungsten Fresnel',
    source: 'Tungsten', color: 'tungsten', form: 'fresnel',
    cct: [3200, 3200], cri: 100, tlci: null, tm30: null, gm: null,
    powerW: 1000, battery: null, ip: 'IP23',
    headKg: 6, boxKg: 0, beam: 'Fresnel 10°–54°', mount: ['197 mm accessory'],
    control: ['External dimmer'], noise: 0,
    photo: [
      { c: 'Spot (7.7°)', d: 5, lux: 5836, std: true },
      { c: 'Medium (30°)', d: 5, lux: 1436 },
      { c: 'Flood (53°)', d: 5, lux: 680 },
    ],
    tier: 2, img: 'arri:33178',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/tungsten/true-blue-t',
  },
  {
    id: 'ar-t2', brand: 'ARRI', model: 'True Blue T2', series: 'True Blue T', subtitle: '2K Tungsten Fresnel',
    source: 'Tungsten', color: 'tungsten', form: 'fresnel',
    cct: [3200, 3200], cri: 100, tlci: null, tm30: null, gm: null,
    powerW: 2000, battery: null, ip: 'IP23',
    headKg: 7, boxKg: 0, beam: 'Fresnel 12°–57°', mount: ['230 mm accessory'],
    control: ['External dimmer'], noise: 0,
    photo: [
      { c: 'Spot (12.7°)', d: 5, lux: 7776, std: true },
      { c: 'Medium (30°)', d: 5, lux: 3084 },
      { c: 'Flood (60°)', d: 5, lux: 1300 },
    ],
    tier: 3, img: 'arri:33180',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/tungsten/true-blue-t',
  },
  {
    id: 'ar-t5', brand: 'ARRI', model: 'True Blue T5', series: 'True Blue T', subtitle: '5K Tungsten Fresnel',
    source: 'Tungsten', color: 'tungsten', form: 'fresnel',
    cct: [3200, 3200], cri: 100, tlci: null, tm30: null, gm: null,
    powerW: 5000, battery: null, ip: 'IP23',
    headKg: 12, boxKg: 0, beam: 'Fresnel 10°–54°', mount: ['330 mm accessory'],
    control: ['External dimmer'], noise: 0,
    photo: [
      { c: 'Spot (15.5°)', d: 5, lux: 14920, std: true },
      { c: 'Medium (30°)', d: 5, lux: 7984 },
      { c: 'Flood (50.6°)', d: 5, lux: 4632 },
    ],
    tier: 4, img: 'arri:33182',
    url: 'https://www.arri.com/en/lighting/daylight-tungsten/tungsten/true-blue-t',
  },

  // ───────────────────────────── LITEPANELS ─────────────────────────────
  {
    id: 'lp-gemini-1x1-soft', brand: 'Litepanels', model: 'Gemini 1x1 Soft', series: 'Gemini',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 10000], cri: 97, tlci: 94, tm30: null, gm: 'Full ±G', engine: 'RGBWW',
    powerW: 200, battery: 'Optional V-mount / Gold Mount battery bracket', ip: 'IP20',
    headKg: 5.31, boxKg: 0, beam: '95° soft', mount: ['Gemini 1x1'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Daylight, bare', d: 3, lux: 614, std: true },
    ],
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/945-1301_image_1_gemini-1x1-soft.jpg',
    url: 'https://www.litepanels.com/en/product/gemini-1x1-soft-rgbww-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-gemini-1x1-hard', brand: 'Litepanels', model: 'Gemini 1x1 Hard', series: 'Gemini',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 10000], cri: 98, tlci: 98, tm30: null, gm: 'Full ±G', engine: 'RGBWW',
    powerW: 200, battery: 'Optional V-mount / Gold Mount battery bracket', ip: 'IP22',
    headKg: 6, boxKg: 0, beam: '46° hard (no diffusion)', mount: ['Gemini 1x1'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'No diffusion (46°)', d: 3, lux: 3023, std: true },
    ],
    notes: 'Hard-light version of the 1x1: shoots through a clear front for crisp shadows, or add the diffuser for a soft source.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/1_gemini-1x1-hard-rgbww-led-panel-us_01.jpg',
    url: 'https://www.litepanels.com/en/product/gemini-1x1-hard-rgbww-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-gemini-2x1-soft', brand: 'Litepanels', model: 'Gemini 2x1 Soft', series: 'Gemini',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 10000], cri: 99, tlci: 99, tm30: null, gm: 'Full ±G', engine: 'RGBWW',
    powerW: 325, battery: 'DC input (block battery)', ip: 'IP20',
    headKg: 10.1, boxKg: 0, beam: '95° soft', mount: ['Gemini 2x1 Soft'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Daylight, bare', d: 3, lux: 1079, std: true },
    ],
    notes: 'A TV-studio and rental staple; a common SkyPanel S60 alternative.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/940-1301_image_1_gemini-2x1-soft-panel-us.jpg',
    url: 'https://www.litepanels.com/en/product/gemini-2x1-soft-rgbww-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-gemini-2x1-hard', brand: 'Litepanels', model: 'Gemini 2x1 Hard', series: 'Gemini',
    source: 'LED', color: 'fullcolor', form: 'panel',
    cct: [2700, 10000], cri: 95, tlci: 97, tm30: null, gm: 'Full ±G', engine: 'RGBWW',
    powerW: 500, battery: 'DC 26–33V (block battery)', ip: 'IP20',
    headKg: 11.5, boxKg: 0, beam: '20° hard (no diffusion)', mount: ['Gemini 2x1 Hard'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'No diffusion (20°)', d: 3, lux: 23000, std: true },
      { c: 'Domed diffuser', d: 3, lux: 2800 },
    ],
    notes: 'Punches like a small HMI with the clear front; the domed diffuser turns it into a soft panel.',
    tier: 3, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/lp_940-2101_lp-gemini-2x1-hard_07.jpg',
    url: 'https://www.litepanels.com/en/products/gemini-2x1-hard/',
  },
  {
    id: 'lp-astra-ip-half', brand: 'Litepanels', model: 'Astra IP Half', series: 'Astra IP',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [2700, 6500], cri: 95, tlci: null, tm30: null, gm: null,
    powerW: 63, battery: 'V-mount / Gold Mount / BP-U battery brackets', ip: 'IP65',
    headKg: 3.1, boxKg: 0, beam: '30° (TIR lens)', mount: ['Astra IP Half'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM'], noise: null,
    photo: [
      { c: '30° lens', d: 3, lux: 1500, std: true },
    ],
    tier: 1, img: 'https://www.litepanels.com/wp-content/uploads/2024/03/LP_936-0101_Astra-IP-Half-Bi-Color-LED-Panel-Standard-Yoke-EU-Power-Cable_02.jpg',
    url: 'https://www.litepanels.com/en/product/astra-ip-half-bi-color-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-astra-ip-1x1', brand: 'Litepanels', model: 'Astra IP 1x1', series: 'Astra IP',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [2700, 6500], cri: 95, tlci: null, tm30: null, gm: null,
    powerW: 125, battery: 'V-mount / Gold Mount / BP-U battery brackets', ip: 'IP65',
    headKg: 4.4, boxKg: 0, beam: '30° (TIR lens)', mount: ['Astra IP 1x1'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM'], noise: null,
    photo: [
      { c: '30° lens', d: 3, lux: 3000, std: true },
    ],
    notes: 'Weatherproof version of the classic Astra 1x1 — good for rain, exteriors and practical-adjacent rigs.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2024/03/LP_936-1101_Astra-IP-1x1-Bi-Color-LED-Panel-Standard-Yoke-EU-Power-Cable_02-1.jpg',
    url: 'https://www.litepanels.com/en/product/astra-ip-1x1-bi-color-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-astra-ip-2x1', brand: 'Litepanels', model: 'Astra IP 2x1', series: 'Astra IP',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [2700, 6500], cri: 95, tlci: null, tm30: null, gm: null,
    powerW: 250, battery: 'V-mount / Gold Mount / BP-U battery brackets', ip: 'IP65',
    headKg: 7.8, boxKg: 0, beam: '30° (TIR lens)', mount: ['Astra IP 2x1'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM'], noise: null,
    photo: [
      { c: '30° lens', d: 3, lux: 5500, std: true },
    ],
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2024/03/LP_936-2101_Astra-IP-2x1-Bi-Color-LED-Panel-Standard-Yoke-EU-Power-Cable_02-1.jpg',
    url: 'https://www.litepanels.com/en/product/astra-ip-2x1-bi-color-led-panel-standard-yoke-us-power-cable/',
  },
  {
    id: 'lp-astra-6x', brand: 'Litepanels', model: 'Astra 6X Bi-Color', series: 'Astra',
    source: 'LED', color: 'bicolor', form: 'panel',
    cct: [3200, 5600], cri: 97, tlci: 98, tm30: null, gm: null,
    powerW: 105, battery: 'Optional V-mount / Gold Mount battery bracket', ip: 'IP20',
    headKg: 3.2, boxKg: 0, beam: '46°', mount: ['Astra 1x1'],
    control: ['On-board', 'Bluetooth app', 'DMX/RDM', 'CRMX'], noise: null,
    photo: [
      { c: 'Bare', d: 3, lux: 1653, std: true },
    ],
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/935-1023_image_1_astra-3x-bi-color.jpg',
    url: 'https://www.litepanels.com/en/product/astra-6x-bi-color-led-panel/',
  },
  {
    id: 'lp-studio-x2', brand: 'Litepanels', model: 'Studio X2 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 60, battery: null, ip: 'IP20',
    headKg: 3.5, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X2'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 2300, std: true },
      { c: 'Flood', d: 3, lux: 394 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 1, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/1_studiox2-01.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x2-bi-color-60w/',
  },
  {
    id: 'lp-studio-x3', brand: 'Litepanels', model: 'Studio X3 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 100, battery: null, ip: 'IP20',
    headKg: 5.3, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X3'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 5240, std: true },
      { c: 'Flood', d: 3, lux: 658 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 1, img: 'https://www.litepanels.com/wp-content/uploads/fly-images/2687/3_studiox3_01-1200x1200-c.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x3-bi-color-100w/',
  },
  {
    id: 'lp-studio-x4', brand: 'Litepanels', model: 'Studio X4 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 150, battery: null, ip: 'IP20',
    headKg: 9.3, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X4'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 8630, std: true },
      { c: 'Flood', d: 3, lux: 1440 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/fly-images/2700/4_studiox4_01-1200x1200-c.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x4-bi-color-150w/',
  },
  {
    id: 'lp-studio-x5', brand: 'Litepanels', model: 'Studio X5 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 200, battery: null, ip: 'IP20',
    headKg: 12.7, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X5'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 11704, std: true },
      { c: 'Flood', d: 3, lux: 1968 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/lp_960-5303_studiox5_01.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x5-bi-color-200w/',
  },
  {
    id: 'lp-studio-x6', brand: 'Litepanels', model: 'Studio X6 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 300, battery: null, ip: 'IP20',
    headKg: 12.7, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X6'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 22400, std: true },
      { c: 'Flood', d: 3, lux: 1740 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 2, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/lp_960-6303_studiox6_01.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x6-bi-color-300w/',
  },
  {
    id: 'lp-studio-x7', brand: 'Litepanels', model: 'Studio X7 Bi-Color', series: 'Studio X',
    source: 'LED', color: 'bicolor', form: 'fresnel',
    cct: [2700, 6500], cri: 97, tlci: null, tm30: null, gm: null,
    powerW: 360, battery: null, ip: 'IP20',
    headKg: 24, boxKg: 0, beam: 'Fresnel spot–flood', mount: ['Studio X7'],
    control: ['On-board', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot', d: 3, lux: 28116, std: true },
      { c: 'Flood', d: 3, lux: 2101 },
    ],
    notes: 'Studio-style LED Fresnel with internal power supply; barn doors come with it.',
    tier: 3, img: 'https://www.litepanels.com/wp-content/uploads/2023/06/lp_960-7303_studiox7_01.jpg',
    url: 'https://www.litepanels.com/en/product/studio-x7-bi-color-360w/',
  },

  // ───────────────────────────── ASTERA ─────────────────────────────
  {
    id: 'as-helios-tube', brand: 'Astera', model: 'Helios Tube', series: 'Tubes',
    source: 'LED', color: 'fullcolor', form: 'tube',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    lengthMm: 550, powerW: 30, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 0.765, boxKg: 0, beam: '135° × 115° · 8 pixels', mount: ['Helios Tube'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via PowerBox)'], noise: 0,
    photo: [
      { c: 'Bare (4000K)', d: 1, lux: 393, std: true },
    ],
    approx: ['powerW'],
    notes: 'Half-length Titan. Silent, battery-powered — tape it, hide it, hang it.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/Helios-Tube_V2.png',
    url: 'https://astera-led.com/products/helios-tube/',
  },
  {
    id: 'as-titan-tube', brand: 'Astera', model: 'Titan Tube', series: 'Tubes',
    source: 'LED', color: 'fullcolor', form: 'tube',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    lengthMm: 1035, powerW: 48, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 1.35, boxKg: 0, beam: '135° × 115° · 16 pixels', mount: ['Titan Tube'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via PowerBox)'], noise: 0,
    photo: [
      { c: 'Bare (4000K)', d: 1, lux: 785, std: true },
    ],
    notes: 'The industry-standard RGB tube. Usually rented in 8-tube kits with charging case.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/FP1_TitanTube_V2.png',
    url: 'https://astera-led.com/products/titan/',
  },
  {
    id: 'as-hyperion-tube', brand: 'Astera', model: 'Hyperion Tube', series: 'Tubes',
    source: 'LED', color: 'fullcolor', form: 'tube',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    lengthMm: 2031, powerW: 96, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 2.9, boxKg: 0, beam: '135° × 115° · 32 pixels', mount: ['Hyperion Tube'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via data link)'], noise: 0,
    photo: [
      { c: 'Bare (4000K)', d: 1, lux: 1570, std: true },
    ],
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/HyperionTube_V2.png',
    url: 'https://astera-led.com/products/hyperion-tube/',
  },
  {
    id: 'as-nyx-bulb', brand: 'Astera', model: 'NYX Bulb', series: 'Bulbs',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 14, battery: 'DC 5–18V input (USB power bank)', ip: 'IP44',
    headKg: 0.24, boxKg: 0, beam: '155° · E26/E27 base', mount: ['NYX Bulb'],
    control: ['Astera app (Bluetooth)', 'CRMX'], noise: 0,
    photo: [
      { c: 'Bare', d: 1, lux: 124, std: true },
    ],
    notes: 'Screws into practical sockets; IP20 when fed from the DC socket.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/astera-nyx-bulb-e1762764986974.png',
    url: 'https://astera-led.com/products/nyx-bulb/',
  },
  {
    id: 'as-solabulb', brand: 'Astera', model: 'SolaBulb', series: 'Bulbs',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 16.5, battery: 'DC 9–18V input', ip: 'IP44',
    headKg: 0.433, boxKg: 0, beam: 'Zoom 15°–50° · E26/E27 base', mount: ['SolaBulb'],
    control: ['Astera app (Bluetooth)', 'CRMX'], noise: 0,
    photo: [
      { c: 'Zoom 15°', d: 1, lux: 5228, std: true },
      { c: 'Zoom 30°', d: 1, lux: 1652 },
      { c: 'Zoom 50°', d: 1, lux: 615 },
    ],
    notes: 'A zoomable spot in a light-bulb body — swap into practicals or rig in tight spots.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/SolaBulb_main-image_zoom_off_V1.png',
    url: 'https://astera-led.com/products/solabulb/',
  },
  {
    id: 'as-pixelbrick', brand: 'Astera', model: 'PixelBrick', series: 'Compact',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 20, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 1.12, boxKg: 0, beam: '13° (25° field)', mount: ['PixelBrick'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via data link)'], noise: 0,
    photo: [
      { c: 'Bare 13°', d: 1, lux: 5985, std: true },
    ],
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/PixelBrick_WEB.png',
    url: 'https://astera-led.com/products/pixelbrick/',
  },
  {
    id: 'as-hydrapanel', brand: 'Astera', model: 'HydraPanel', series: 'Compact',
    source: 'LED', color: 'fullcolor', form: 'pocket',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 20, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 0.604, boxKg: 0, beam: '110° × 100° · 6 pixels', mount: ['HydraPanel'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via data link)'], noise: 0,
    photo: [
      { c: 'Bare', d: 1, lux: 516, std: true },
    ],
    notes: 'Palm-sized soft panel with cold-shoe mounts; gangs into 4-panel arrays.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/FP6_HydraPanel_with-SF100_on-FlexBase_front_V1.png',
    url: 'https://astera-led.com/products/hydrapanel/',
  },
  {
    id: 'as-plutofresnel', brand: 'Astera', model: 'PlutoFresnel', series: 'Fresnels',
    source: 'LED', color: 'fullcolor', form: 'fresnel',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 80, battery: 'Built-in (up to 20 h; 3 h at full)', ip: 'IP55',
    headKg: 4.637, boxKg: 0, systemKg: 6.493, beam: 'Fresnel 15°–60°', mount: ['PlutoFresnel'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX (via data link)'], noise: null,
    photo: [
      { c: 'Spot 15°', d: 1, lux: 38167, std: true },
      { c: 'Medium 35°', d: 1, lux: 10028 },
      { c: 'Flood 60°', d: 1, lux: 2872 },
    ],
    notes: 'Battery-powered RGB Fresnel; accepts an optional ProjectionLens for gobos and shutters. 6.5 kg with yoke.',
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/Main_Image_Pluto_ProjectionLens_V1.png',
    url: 'https://astera-led.com/products/plutofresnel/',
  },
  {
    id: 'as-leofresnel', brand: 'Astera', model: 'LeoFresnel', series: 'Fresnels',
    source: 'LED', color: 'fullcolor', form: 'fresnel',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 250, battery: 'Built-in (up to 20 h; 2 h at full) · DC 12–48V', ip: 'IP55',
    headKg: 13.83, boxKg: 0, systemKg: 16.32, beam: 'Fresnel 15°–60°', mount: ['LeoFresnel'],
    control: ['On-board', 'Astera app (Bluetooth)', 'CRMX', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Spot 15°', d: 1, lux: 57737, std: true },
      { c: 'Medium 35°', d: 1, lux: 18191 },
      { c: 'Flood 60°', d: 1, lux: 6639 },
    ],
    notes: 'Larger battery RGB Fresnel. 16.3 kg with yoke.',
    tier: 2, img: 'https://media.astera-led.com/wp-content/uploads/LeoFresnel_Main_product-e1762764612996.png',
    url: 'https://astera-led.com/products/leofresnel/',
  },
  {
    id: 'as-quikbeam', brand: 'Astera', model: 'QuikBeam', series: 'Quik Spotlights',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 40, battery: 'Built-in (battery version) · PoE++', ip: 'IP65',
    headKg: 1.617, boxKg: 0, beam: 'Zoom 12.6°–58.5°', mount: ['QuikBeam'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'Art-Net/sACN'], noise: null,
    photo: [
      { c: 'Narrow (5500K)', d: 3, lux: 2294, std: true },
    ],
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/Main_Image_QuikBeam_side-view_QuikTurn-off_V1.png',
    url: 'https://astera-led.com/products/quikbeam/',
  },
  {
    id: 'as-quikspot', brand: 'Astera', model: 'QuikSpot', series: 'Quik Spotlights',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 50, battery: 'Built-in (4.5 h at full)', ip: 'IP65',
    headKg: 3.45, boxKg: 0, beam: 'Zoom 13°–60°', mount: ['QuikSpot'],
    control: ['On-board', 'Astera app (Bluetooth)', 'CRMX', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Narrow 13° (5500K)', d: 3, lux: 3010, std: true },
    ],
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/QuikSpot_side-view_QuikTurn-off_V1-4.png',
    url: 'https://astera-led.com/products/quikspot/',
  },
  {
    id: 'as-quikpunch', brand: 'Astera', model: 'QuikPunch', series: 'Quik Spotlights',
    source: 'LED', color: 'fullcolor', form: 'point',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 100, battery: 'Built-in (4.5 h at full)', ip: 'IP65',
    headKg: 6.567, boxKg: 0, beam: 'Zoom 13°–60°', mount: ['QuikPunch'],
    control: ['On-board', 'Astera app (Bluetooth)', 'CRMX', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Narrow 13° (5500K)', d: 3, lux: 6966, std: true },
    ],
    tier: 1, img: 'https://media.astera-led.com/wp-content/uploads/QuikPunch_side-view_QuikTurn-off_V1_WEB.png',
    url: 'https://astera-led.com/products/quikpunch/',
  },
  {
    id: 'as-ax9-powerpar', brand: 'Astera', model: 'AX9 PowerPAR', series: 'PAR',
    source: 'LED', color: 'fullcolor', form: 'openface',
    cct: [1750, 20000], cri: 96, tlci: 96, tm30: null, gm: 'Full ±G', engine: 'Titan LED Engine',
    powerW: 110, battery: 'Built-in (up to 20 h)', ip: 'IP65',
    headKg: 5.66, boxKg: 0, beam: '13° (25° field) · swappable lenses', mount: ['AX9'],
    control: ['Astera app (Bluetooth)', 'CRMX', 'DMX/RDM'], noise: null,
    photo: [
      { c: 'Bare 13° (5500K)', d: 1, lux: 44355, std: true },
    ],
    tier: 2, img: 'https://media.astera-led.com/wp-content/uploads/astera-ax9-powerpar-withbracket-left.png',
    url: 'https://astera-led.com/products/ax9-powerpar/',
  },

  // ───────────── LiteGear (Kino Flo / Chauvet) — 2023–2026 data sheets ─────────────
  {
    id: 'lg-lm-spectrum-1',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 1',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 50,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 200',
    ip: 'IP20',
    headKg: 2.1,
    boxKg: 3.1,
    beam: '50° · ultra-thin rigid mat · 11.6 × 21.1 in (295 × 535 mm) · 1 pixel',
    mount: [
      'LiteMat 1',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 216,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 199
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 145
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 140
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 89
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 200 (3.1 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/web-lm-spectrum-1.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-1-kit-2023/'
  },
  {
    id: 'lg-lm-spectrum-2',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 2',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 100,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 200',
    ip: 'IP20',
    headKg: 3.3,
    boxKg: 3.1,
    beam: '56° · ultra-thin rigid mat · 21.1 × 21.1 in (535 × 535 mm) · 2 pixels',
    mount: [
      'LiteMat 2',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 423,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 389
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 342
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 317
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 219
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 200 (3.1 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/web-lm-spectrum-2.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-2-kit-2023/'
  },
  {
    id: 'lg-lm-spectrum-2l',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 2L',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 100,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 200',
    ip: 'IP20',
    headKg: 3.4,
    boxKg: 3.1,
    beam: '55° · ultra-thin rigid mat · 11.6 × 40 in (295 × 1016 mm) · 2 pixels',
    mount: [
      'LiteMat 2L',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 424,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 387
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 329
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 297
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 198
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 200 (3.1 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/web-lm-spectrum-2L.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-2l-kit-2023/'
  },
  {
    id: 'lg-lm-spectrum-3',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 3',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 150,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 200',
    ip: 'IP20',
    headKg: 4.3,
    boxKg: 3.1,
    beam: '55° · ultra-thin rigid mat · 21.1 × 30.5 in (536 × 776 mm) · 3 pixels',
    mount: [
      'LiteMat 3',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 661,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 595
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 548
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 447
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 406
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 200 (3.1 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/web-lm-spectrum-3.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-3-kit-2023/'
  },
  {
    id: 'lg-lm-spectrum-4',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 4',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 200,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 200',
    ip: 'IP20',
    headKg: 5.4,
    boxKg: 3.1,
    beam: '53° · ultra-thin rigid mat · 21.1 × 40 in (536 × 1016 mm) · 4 pixels',
    mount: [
      'LiteMat 4',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 834,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 834
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 686
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 575
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 419
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 200 (3.1 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2022/07/web-lm-spectrum-4.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-4-kit-2023/'
  },
  {
    id: 'lg-lm-spectrum-8',
    brand: 'LiteGear',
    model: 'LiteMat Spectrum 8',
    series: 'LiteMat Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color (RGBA + tungsten + daylight)',
    powerW: 400,
    battery: 'DC input via LiteDimmer Spectrum AC/DC 400',
    ip: 'IP20',
    headKg: 9.6,
    boxKg: 3.2,
    beam: '53° · ultra-thin rigid mat · 40 × 40 in (1016 × 1016 mm) · 8 pixels',
    mount: [
      'LiteMat 8',
      'kMount'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 1620,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 1455
      },
      {
        c: 'Quarter diffuser',
        d: 3,
        lux: 1348
      },
      {
        c: 'Half diffuser',
        d: 3,
        lux: 1253
      },
      {
        c: 'Full diffuser',
        d: 3,
        lux: 901
      }
    ],
    notes: 'Gen 2 (2023). 1 in (25 mm) thick. Runs from a LiteDimmer Spectrum AC/DC 400 (3.2 kg) over a PDX cable up to 50 ft. Same color science as Auroris.',
    tier: 3,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/web-lm-spectrum-8.jpg',
    url: 'https://kinoflo.com/litemat-spectrum-8-kit-2023/'
  },
  {
    id: 'lg-lm-plus-1',
    brand: 'LiteGear',
    model: 'LiteMat Plus 1',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 50,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 1.13,
    boxKg: null,
    beam: 'Ultra-thin mat · 11.5 × 21 in (292 × 533 mm)',
    mount: [
      'LiteMat 1'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 258,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 301
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 226
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/1PLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-1/'
  },
  {
    id: 'lg-lm-plus-2',
    brand: 'LiteGear',
    model: 'LiteMat Plus 2',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 100,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 1.72,
    boxKg: null,
    beam: 'Ultra-thin mat · 21 × 21 in (533 × 533 mm)',
    mount: [
      'LiteMat 2'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 431,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 527
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 431
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/2PLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-2-2/'
  },
  {
    id: 'lg-lm-plus-2l',
    brand: 'LiteGear',
    model: 'LiteMat Plus 2L',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 100,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 1.72,
    boxKg: null,
    beam: 'Ultra-thin mat · 11.5 × 40 in (292 × 1016 mm)',
    mount: [
      'LiteMat 2L'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 409,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 463
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 388
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 1,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/2LPLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-2l-2/'
  },
  {
    id: 'lg-lm-plus-3',
    brand: 'LiteGear',
    model: 'LiteMat Plus 3',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 150,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 2.18,
    boxKg: null,
    beam: 'Ultra-thin mat · 21 × 30.5 in (533 × 775 mm)',
    mount: [
      'LiteMat 3'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 667,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 764
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 570
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/3PLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-3-2/'
  },
  {
    id: 'lg-lm-plus-4',
    brand: 'LiteGear',
    model: 'LiteMat Plus 4',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 200,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 2.81,
    boxKg: null,
    beam: 'Ultra-thin mat · 21 × 40 in (533 × 1016 mm)',
    mount: [
      'LiteMat 4'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 904,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 980
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 829
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/4PLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-4-2/'
  },
  {
    id: 'lg-lm-plus-8',
    brand: 'LiteGear',
    model: 'LiteMat Plus 8',
    series: 'LiteMat Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 400,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200 (≤200W)',
    ip: null,
    headKg: 4.72,
    boxKg: null,
    beam: 'Ultra-thin mat · 40 × 40 in (1016 × 1016 mm)',
    mount: [
      'LiteMat 8'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (6000K)',
        d: 2.74,
        lux: 1172,
        std: true
      },
      {
        c: 'Bare (4300K, both channels)',
        d: 2.74,
        lux: 1139
      },
      {
        c: 'Bare (2600K)',
        d: 2.74,
        lux: 1057
      }
    ],
    notes: '24V DC, 0.9 in (23 mm) thick. Previous-generation bi-color LiteMat, still common in rental. Needs a LiteDimmer Plus (or Plus Duo for DMX). Brightest at 4300K when both channels run together.',
    tier: 3,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/8PLUS.jpg',
    url: 'https://kinoflo.com/litemat-plus-8/'
  },
  {
    id: 'lg-lt-spectrum-4',
    brand: 'LiteGear',
    model: 'LiteTile Spectrum 4',
    series: 'LiteTile Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      1700,
      20000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum Ultra RGB-ACL',
    powerW: 240,
    battery: 'DC input via LiteDimmer Spectrum AC/DC',
    ip: 'IP65',
    headKg: 3.6,
    boxKg: 3.1,
    beam: '120° · foldable fabric mat · 24 × 46.5 in (610 × 1182 mm) · 32 pixels',
    mount: [
      'LiteTile 4'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 763,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 825
      }
    ],
    notes: '200W nominal (240W max). 0.75 in (19 mm) thick, folds between engines. Weatherproof. Runs from a LiteDimmer Spectrum AC/DC 200/400 or AC600.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/litetile-4-front-v1-square-1.jpg',
    url: 'https://kinoflo.com/litetile-spectrum-4/'
  },
  {
    id: 'lg-lt-spectrum-8',
    brand: 'LiteGear',
    model: 'LiteTile Spectrum 8',
    series: 'LiteTile Spectrum',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      1700,
      20000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum Ultra RGB-ACL',
    powerW: 480,
    battery: 'DC input via LiteDimmer Spectrum AC/DC',
    ip: 'IP65',
    headKg: 7.1,
    boxKg: 3.2,
    beam: '120° · foldable fabric mat · 24 × 92 in (610 × 2337 mm) · 64 pixels',
    mount: [
      'LiteTile 8'
    ],
    control: [
      'LiteDimmer Spectrum (on-board)',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 2104,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 2330
      }
    ],
    notes: '400W nominal (480W max). 0.75 in (19 mm) thick, folds between engines. Weatherproof. Runs from a LiteDimmer Spectrum AC/DC 200/400 or AC600.',
    tier: 3,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/LiteTile-8-Product.png',
    url: 'https://kinoflo.com/litetile-spectrum-8/'
  },
  {
    id: 'lg-lt-plus-4',
    brand: 'LiteGear',
    model: 'LiteTile Plus 4',
    series: 'LiteTile Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6200
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 200,
    battery: 'V-mount / Gold mount via LiteDimmer Plus DC200',
    ip: 'IP50',
    headKg: 2,
    boxKg: null,
    beam: 'Foldable fabric mat · 24 × 46.5 in (610 × 1182 mm)',
    mount: [
      'LiteTile 4'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (full output)',
        d: 3.05,
        lux: 647,
        std: true
      }
    ],
    notes: '24V DC, 0.75 in (19 mm) thick. Previous-generation bi-color LiteTile, the usual 2×4 / 4×4 (two units) soft source in rental. Pairs with LiteBox frames for diffusion at 1 in or 6 in.',
    tier: 2,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/LiteTile4.jpg',
    url: 'https://kinoflo.com/litetile-plus-4-hybrid/'
  },
  {
    id: 'lg-lt-plus-8',
    brand: 'LiteGear',
    model: 'LiteTile Plus 8',
    series: 'LiteTile Plus',
    source: 'LED',
    color: 'bicolor',
    form: 'mat',
    cct: [
      2600,
      6200
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: null,
    engine: 'Hybrid (tungsten + daylight)',
    powerW: 400,
    battery: null,
    ip: 'IP50',
    headKg: 3.5,
    boxKg: null,
    beam: 'Foldable fabric mat · 24 × 92 in (610 × 2337 mm)',
    mount: [
      'LiteTile 8'
    ],
    control: [
      'LiteDimmer Plus (on-board)',
      'DMX (LiteDimmer Plus Duo)'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (full output)',
        d: 3.05,
        lux: 1230,
        std: true
      }
    ],
    notes: '24V DC, 0.75 in (19 mm) thick. Previous-generation bi-color LiteTile, the usual 2×8 / 4×8 (two units) soft source in rental. Pairs with LiteBox frames for diffusion at 1 in or 6 in.',
    tier: 3,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/LiteTile8.jpg',
    url: 'https://kinoflo.com/litetile-8-2x8/'
  },
  {
    id: 'lg-auroris-x',
    brand: 'LiteGear',
    model: 'Auroris X',
    series: 'Auroris',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color',
    powerW: 1450,
    battery: null,
    ip: 'IP20',
    headKg: 51.8,
    boxKg: null,
    beam: '120° · overhead soft source · 10 × 10 ft (3 × 3 m) · 24 pixels',
    mount: [
      'Auroris X'
    ],
    control: [
      'LiteDimmer Spectrum AC600',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 3707,
        std: true
      },
      {
        c: 'Bare (3200K)',
        d: 3,
        lux: 3360
      },
      {
        c: 'Quarter diffusion',
        d: 3,
        lux: 3027
      },
      {
        c: 'Half diffusion',
        d: 3,
        lux: 2880
      },
      {
        c: 'Full diffusion',
        d: 3,
        lux: 2679
      }
    ],
    notes: '1,200W nominal (1,450W max). Pixel-mappable 10×10 overhead; two techs rig it in about 20 minutes. System = head + two LiteDimmer Spectrum AC600 + two 25 ft header cables. Up to 200 ft of header cable costs about 22% output.',
    tier: 4,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/Auroris-Head-5.jpg',
    url: 'https://kinoflo.com/auroris-x-head/'
  },
  {
    id: 'lg-auroris-v',
    brand: 'LiteGear',
    model: 'Auroris V',
    series: 'Auroris',
    source: 'LED',
    color: 'fullcolor',
    form: 'mat',
    cct: [
      2000,
      11000
    ],
    cri: 95,
    tlci: 95,
    tm30: null,
    gm: 'Full ±G',
    engine: 'Spectrum 6-color',
    powerW: 700,
    battery: null,
    ip: 'IP20',
    headKg: 29,
    boxKg: null,
    beam: '120° · overhead soft source · 5 × 10 ft (1.5 × 3 m) · 12 pixels',
    mount: [
      'Auroris V'
    ],
    control: [
      'LiteDimmer Spectrum AC600',
      'DMX/RDM',
      'CRMX',
      'Art-Net / sACN'
    ],
    noise: 0,
    photo: [
      {
        c: 'Bare (5600K)',
        d: 3,
        lux: 2026,
        std: true
      }
    ],
    approx: [
      'photo'
    ],
    notes: '600W nominal (700W max). Half-size Auroris for floor-supported or tighter overhead rigs; one LiteDimmer Spectrum AC600. Output figure is from the Auroris V data sheet; the diffusion column could not be confirmed, so treat it as approximate.',
    tier: 3,
    img: 'https://kinoflo.com/wp-content/uploads/2026/08/auroris-v.jpg',
    url: 'https://kinoflo.com/auroris-v-1-5-x-3-m-5x10ft-head-only/'
  },
];

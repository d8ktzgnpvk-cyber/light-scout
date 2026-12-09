/*
  Light Scout — what each light offers modifiers to mount on (the light side of the fit engine).

  Most of a light's mounting points come from its own `mount` list (data/lights.js). This file adds the ones
  the mount list doesn't carry: front-ring diameters that speed rings are chosen by.

    ports[lightId]: [[interface, conf], …]   e.g. ['front:6-5/8"', 'ours']
    frontMm[lightId]: front accessory diameter in mm, for adjustable rings that fit a range
                      (lights whose mount reads "330 mm accessory" / "M18 front (330 mm)" are read automatically)

  conf — how sure we are, shown on every fit that relies on it:
    maker  the maker's own compatibility chart or wizard
    faq    stated in the maker's FAQ or product text
    ours   our own match from diameters and names — needs checking before it goes on an order
*/
window.FIT = {
  ports: {
    // Fixtures Chimera's own catalog tags on its speed rings (chimeralighting.com, 2026-12-09).
    'mr-inbetweenie': [['front:3"', 'maker']],      // 9610 — "Inbetweenie"
    'mr-tiny-mole': [['front:3"', 'maker']],        // 9610 — "Tiny 200"
    'mr-baby': [['front:6-5/8"', 'maker']],         // 9100 — "Baby 1K"
    'mr-baby-baby': [['front:7-1/4"', 'maker']],    // 9120 — "Baby Baby"
    'mr-baby-junior': [['front:9"', 'maker']],      // 9180 — "Baby Junior", "Baby JR 2K"
    'mr-molepar-1k': [['front:10"', 'maker']],      // 9225 — "Mole PAR"
    'mr-junior': [['front:12"', 'maker']],          // 9245 — "2K Junior"
    'mr-dpar-4k': [['front:12"', 'maker']],         // 9245 — "2500 HMI PAR"
    'mr-big-eye-tener': [['front:29"', 'maker']],   // 9464 Daylite Senior — "Big Eye Tener"
    // K5600 Joker-Bug 200: its 5" front (Chimera 9640OP lists "Joker 200 Beamer").
    'k5-joker-bug-200': [['front:5"', 'faq']],
  },
  frontMm: {},
};

// Words the automatic count gets wrong even with the CMU overrides, found by
// testing the haiku script on 1,052 words picked by pattern (2026-11-29). Most
// aren't in the CMU Pronouncing Dictionary, so `syllable` guesses them. A few,
// like "cooperate", are, but `syllable` matches one of their other
// pronunciations, like "coop-rate", so they have no CMU override. These win over
// cmu-syllable-count-overrides.ts. Keys are lowercase, with straight
// apostrophes, as the haiku looks words up.

/** How many syllables each word has, for the words the automatic count gets wrong. Look words up with `Object.hasOwn()`, since keys like `constructor` are inherited too. */
export const manualSyllableCountOverrides: Record<string, number> = {
  // Plurals and possessives of words the dictionary has right.
  "deer's": 1,
  deers: 1,
  "reindeer's": 2,
  "koala's": 3,
  "dandelion's": 4,
  "iceland's": 2,
  schoolyards: 2,
  "toddler's": 2,
  baguettes: 2,
  baobabs: 3,

  // Compounds with a silent e in the middle.
  whiteboard: 2,
  pinecone: 2,
  pinewood: 2,
  bareback: 2,
  hedgerow: 2,
  ninepins: 2,

  // -shes and -ches endings.
  shushes: 2,
  polishes: 3,
  crouches: 2,
  pinches: 2,

  // A possessive 's after an s, x, or z sound adds a syllable.
  "bus's": 2,
  "box's": 2,
  "quiz's": 2,

  // -dler nouns, which some dictionaries also allow as 3.
  saddler: 2,
  meddler: 2,
  fiddler: 2,

  // Two vowels next to each other that are separate syllables.
  cooperate: 4,
  cooperation: 5,
  korean: 3,
  lyceum: 3,
  baobab: 3,

  // One-offs.
  leer: 1,
};

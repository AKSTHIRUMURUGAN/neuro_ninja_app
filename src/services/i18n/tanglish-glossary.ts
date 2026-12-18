/**
 * Canonical Tanglish spelling glossary & style constraints.
 * Keep personality lines <= 12 words, max 2 lines, respectful, and "bro" at most once per bubble.
 */
export const TANGLISH_GLOSSARY = {
  sollu: 'sollu',
  enna: 'enna',
  inniku: 'inniku',
  naalaiku: 'naalaiku',
  mudichita: 'mudichita',
  kudichiya: 'kudichiya',
  paravala: 'paravala',
  semma: 'semma',
  konjam: 'konjam',
  apram: 'apram',
  ippo: 'ippo',
  paathukalam: 'paathukalam',
  aayiduchu: 'aayiduchu',
  thoonga: 'thoonga',
  polama: 'polama',
  kekkala: 'kekkala',
  marupadiyum: 'marupadiyum',
  kekuren: 'kekuren',
  potuten: 'potuten',
  panniten: 'panniten',
  vandhachu: 'vandhachu',
  selave: 'selave',
  panni: 'panni',
  pannu: 'pannu',
  idhu: 'idhu',
  dhaan: 'dhaan',
  aachu: 'aachu',
} as const;

export type TanglishGlossaryWord = keyof typeof TANGLISH_GLOSSARY;

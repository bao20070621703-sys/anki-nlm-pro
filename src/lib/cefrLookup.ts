import { CefrLevel } from './types';

const EXPLICIT_CEFR_MAP: Record<string, CefrLevel> = {
  // A1
  apple: 'A1',
  book: 'A1',
  child: 'A1',
  family: 'A1',
  friend: 'A1',
  happy: 'A1',
  house: 'A1',
  learn: 'A1',
  morning: 'A1',
  school: 'A1',
  time: 'A1',
  water: 'A1',
  work: 'A1',
  // A2
  achieve: 'A2',
  adventure: 'A2',
  advice: 'A2',
  agree: 'A2',
  career: 'A2',
  choose: 'A2',
  compare: 'A2',
  describe: 'A2',
  experience: 'A2',
  improve: 'A2',
  prepare: 'A2',
  recommend: 'A2',
  schedule: 'A2',
  // B1
  analyze: 'B1',
  approach: 'B1',
  benefit: 'B1',
  challenge: 'B1',
  confident: 'B1',
  consequence: 'B1',
  efficient: 'B1',
  encourage: 'B1',
  essential: 'B1',
  flexible: 'B1',
  maintain: 'B1',
  opportunity: 'B1',
  strategy: 'B1',
  // B2
  abundant: 'B2',
  acknowledge: 'B2',
  adequate: 'B2',
  ambiguous: 'B2',
  anticipate: 'B2',
  coherent: 'B2',
  comprehensive: 'B2',
  controversial: 'B2',
  crucial: 'B2',
  diverse: 'B2',
  elaborate: 'B2',
  enhance: 'B2',
  fluctuate: 'B2',
  inevitable: 'B2',
  innovative: 'B2',
  pragmatic: 'B2',
  resilient: 'B2',
  sustainable: 'B2',
  // C1
  alleviate: 'C1',
  ambivalent: 'C1',
  arbitrary: 'C1',
  bolster: 'C1',
  catalyst: 'C1',
  complacent: 'C1',
  corroborate: 'C1',
  disseminate: 'C1',
  eloquent: 'C1',
  exacerbate: 'C1',
  exemplify: 'C1',
  mitigate: 'C1',
  paradigm: 'C1',
  pervasive: 'C1',
  proliferate: 'C1',
  scrutinize: 'C1',
  substantiate: 'C1',
  ubiquitous: 'C1',
  // C2
  anachronism: 'C2',
  capricious: 'C2',
  cacophony: 'C2',
  dichotomy: 'C2',
  ebullient: 'C2',
  ephemeral: 'C2',
  equanimity: 'C2',
  esoteric: 'C2',
  fastidious: 'C2',
  iconoclast: 'C2',
  idiosyncratic: 'C2',
  ineffable: 'C2',
  juxtapose: 'C2',
  magnanimous: 'C2',
  obfuscate: 'C2',
  ostentatious: 'C2',
  panacea: 'C2',
  perspicacious: 'C2',
  quixotic: 'C2',
  recalcitrant: 'C2',
  serendipity: 'C2',
  sycophant: 'C2',
  venerable: 'C2',
};

export function lookupExplicitCefr(word: string): CefrLevel | undefined {
  return EXPLICIT_CEFR_MAP[word.trim().toLowerCase()];
}

/**
 * Estimates CEFR level from corpus frequency per million words (Datamuse `f:` tag).
 */
export function inferCefrFromFrequency(freqPerMillion: number): CefrLevel {
  if (freqPerMillion >= 150) return 'A1';
  if (freqPerMillion >= 55) return 'A2';
  if (freqPerMillion >= 18) return 'B1';
  if (freqPerMillion >= 5) return 'B2';
  if (freqPerMillion >= 1.2) return 'C1';
  return 'C2';
}

export function resolveCefrLevel(word: string, freqPerMillion?: number): CefrLevel {
  const explicit = lookupExplicitCefr(word);
  if (explicit) return explicit;
  if (typeof freqPerMillion === 'number' && Number.isFinite(freqPerMillion) && freqPerMillion >= 0) {
    return inferCefrFromFrequency(freqPerMillion);
  }
  return 'UNKNOWN';
}

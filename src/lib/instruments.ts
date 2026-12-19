import type { InstrumentType } from '../types';

export const INSTRUMENT_SHORT_LABELS: Record<InstrumentType, string> = {
  vocals: 'Voz Principal',
  backing_vocals: 'Backing Vocal',
  guitar_1: 'Guitarra Solo (G1)',
  guitar_2: 'Guitarra Base (G2)',
  acoustic_guitar: 'Violão',
  bass: 'Contrabaixo',
  drums: 'Bateria',
  keys: 'Teclado',
  general: 'Geral'
};

export const INSTRUMENT_OPTIONS: Array<{ value: InstrumentType; label: string }> = [
  { value: 'vocals', label: 'Voz Principal / Vocalista' },
  { value: 'backing_vocals', label: 'Backing Vocal' },
  { value: 'guitar_1', label: 'Guitarra Solo (G1)' },
  { value: 'guitar_2', label: 'Guitarra Base (G2)' },
  { value: 'acoustic_guitar', label: 'Violão' },
  { value: 'bass', label: 'Contrabaixo' },
  { value: 'drums', label: 'Bateria' },
  { value: 'keys', label: 'Teclado' },
  { value: 'general', label: 'Outro / Geral' }
];

export function formatMemberInstruments(
  primary: InstrumentType,
  secondary?: InstrumentType | null
): string {
  const mainLabel = INSTRUMENT_SHORT_LABELS[primary] || primary;
  if (!secondary || secondary === primary) return mainLabel;
  const secLabel = INSTRUMENT_SHORT_LABELS[secondary] || secondary;
  return `${mainLabel} + ${secLabel}`;
}

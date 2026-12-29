export type SectionKind =
  | 'V'
  | 'C'
  | 'PC'
  | 'P'
  | 'IN'
  | 'I'
  | 'T'
  | 'O'
  | 'F';

export interface SongSectionBlock {
  id: string;
  kind: SectionKind;
  code: string;
  label: string;
  chordPro: string;
  chordpro?: string;
  order?: number;
}

export interface SetlistStructureRef {
  sectionId: string;
  repeat?: number;
  notes?: string;
}

export interface CueStageSong {
  id: string;
  title: string;
  artist?: string;
  key?: string;
  tempo?: number;
  timeSignature?: string;
  themes?: string[];
  sections: SongSectionBlock[];
  arrangement?: SetlistStructureRef[];
  legacyChordPro?: string;
}
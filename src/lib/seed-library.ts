import { sql } from '@/db/client';

export interface SeedSong {
  id: string;
  title: string;
  artist: string;
  original_key: string;
  bpm: number;
  time_signature: string;
  tags: string[];
  content_chordpro: string;
  general_notes: string;
}

export const GLOBAL_SONGS_SEED: SeedSong[] = [
  {
    id: 'global-aqui-estamos',
    title: 'Aquí Estamos',
    artist: 'Repertorio Base',
    original_key: 'G',
    bpm: 72,
    time_signature: '4/4',
    tags: ['adoracion', 'suave', 'domingo'],
    content_chordpro:
      '{title: Aquí Estamos}\n[G]Aquí estamos [Em7]hoy\n[C]Rindiendo todo [D]el ser\n[G]Tu presencia [Em7]llena\n[C]Este [D]lugar',
    general_notes: 'Iniciar con pads y guitarra limpia; subir dinámica en la segunda vuelta.',
  },
  {
    id: 'global-tu-fidelidad',
    title: 'Grande es tu Fidelidad',
    artist: 'Himno Base',
    original_key: 'D',
    bpm: 78,
    time_signature: '3/4',
    tags: ['himno', 'clasico', 'piano'],
    content_chordpro:
      '[D]Oh Dios eterno, [G]tu miseri[A]cordia\n[D]Ni una sombra de [E7]duda tendrá [A7]\n[D]Tu compasión y [G]bondad nunca [D]fallan\n[G]Por los siglos [A]el mismo [D]serás',
    general_notes: 'Ideal para piano y voces en el bloque inicial.',
  },
  {
    id: 'global-levanto-mis-manos',
    title: 'Levanto Mis Manos',
    artist: 'Repertorio Base',
    original_key: 'C',
    bpm: 124,
    time_signature: '4/4',
    tags: ['jubilo', 'congregacional', 'banda'],
    content_chordpro:
      '[C]Levanto mis manos [G/B]aunque no tenga [Am7]fuerzas\n[F]Levanto mis manos [C/E]tengo mil ra[G]zones\n[C]Cuando levanto [G/B]mis manos [Am7]comienzo a sentir\n[F]Una unción que me hace [G]cantar',
    general_notes: 'Batería abierta en el coro; corte limpio antes del puente.',
  },
];

let seededOnce = false;

export async function ensureGlobalLibrarySeeded(): Promise<void> {
  if (seededOnce) return;

  for (const song of GLOBAL_SONGS_SEED) {
    await sql`
      INSERT INTO global_songs (
        id, title, artist, original_key, bpm, time_signature, tags, content_chordpro, general_notes
      )
      VALUES (
        ${song.id},
        ${song.title},
        ${song.artist},
        ${song.original_key},
        ${song.bpm},
        ${song.time_signature},
        ${song.tags},
        ${song.content_chordpro},
        ${song.general_notes}
      )
      ON CONFLICT (id) DO NOTHING
    `;
  }

  seededOnce = true;
}
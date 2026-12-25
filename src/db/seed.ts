import { config } from 'dotenv';
config({ path: '.env.local' });

import fs from 'node:fs';
import path from 'node:path';
import { sql } from './client';

async function main() {
  const schemaPath = path.join(process.cwd(), 'src/db/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  const statements = schemaSql
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await sql.query(stmt);
  }

  const insertedSongs = await sql`
    INSERT INTO songs (title, artist, original_key, bpm, time_signature, content_chordpro, general_notes)
    VALUES (
      'En Tu Presencia',
      'Jóvenes JEG',
      'G',
      74,
      '4/4',
      E'[G]Aquí estamos [Em7]hoy\n[C]Rindiendo todo [D]el ser\n[G]Tu gloria [Em7]llena este [C]lugar [D]',
      'Arranca suave con piano y pads; entra batería en el segundo verso.'
    )
    ON CONFLICT DO NOTHING
    RETURNING id, title;
  `;

  if (insertedSongs.length > 0) {
    const songId = insertedSongs[0].id;
    const setlists = await sql`
      INSERT INTO setlists (name, event_date, notes)
      VALUES ('Cierre de Fin de Año - Jóvenes JEG', '2026-12-26', 'Alabanza, prédica, compartir y despedida')
      RETURNING id;
    `;

    await sql`
      INSERT INTO setlist_items (setlist_id, song_id, position, target_key, director_cues)
      VALUES (${setlists[0].id}, ${songId}, 1, 'A', 'Subir a A para comodidad vocal; señal de corte antes de la prédica.')
      ON CONFLICT DO NOTHING;
    `;
  }

  console.log('CueStage: tablas creadas y seed inicial listo.');
}

main().catch((err) => {
  console.error('Error en seed:', err);
  process.exit(1);
});
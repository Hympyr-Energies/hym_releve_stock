// Recopie les fiches de js/config.js dans supabase/sql/20_releve_stock.sql (bloc « 3. fiches des dépôts »).
// Usage : node outils/generer_sql.mjs   (à relancer après toute modification d'une fiche)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/config.js');
const fichier = new URL('../supabase/sql/20_releve_stock.sql', import.meta.url);
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
export const valeursSQL = () => C.FICHES.map((f, i) =>
  `  (${f.code}, ${q(f.nom)}, ${q(f.court)}, ${!!f.jauge}, ${q(JSON.stringify(f.lignes))}::jsonb, ${(i + 1) * 10})`).join(',\n');
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const sql = readFileSync(fichier, 'utf8');
  const re = /(insert into public\.rs_fiches \(code, nom, court, jauge, lignes, ordre\) values\n)([\s\S]*?)(\non conflict \(code\))/;
  if (!re.test(sql)) throw new Error('Bloc des fiches introuvable');
  writeFileSync(fichier, sql.replace(re, (_, a, __, c) => a + valeursSQL() + c));
  console.log('Fiches recopiées :', C.FICHES.map(f => f.code).join(', '));
}

// Pré-construit toutes les images d'exécution : npm run build:runners [langage...]
import type { Language } from '@algoviz/shared';
import { ensureImage } from './docker';
import { isLanguage, LANGUAGES } from './languages';

const wanted = process.argv.slice(2);
const langs = (wanted.length ? wanted : Object.keys(LANGUAGES)).filter(isLanguage) as Language[];
for (const lang of langs) {
  const tag = await ensureImage(lang, (l) => console.log(`[${lang}] ${l}`));
  console.log(`✓ ${lang} -> ${tag}`);
}

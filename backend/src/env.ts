import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Charge le fichier .env à la racine du projet (s'il existe) avant toute lecture de process.env.
// Les variables déjà définies dans l'environnement gardent la priorité.
const envFile = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

// Builds the essay for the site; what comes out is described in ../build.mjs.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { buildEssay } from '../build.mjs';

buildEssay({ root: path.dirname(fileURLToPath(import.meta.url)), nums: createRequire(import.meta.url)('./scripts/numbers.js') });

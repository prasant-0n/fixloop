import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildOpenApiDocument } from './openapi.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const openApiPath = path.resolve(__dirname, '../../../docs/api/openapi.yaml');

const doc = buildOpenApiDocument();
const yamlContent = YAML.stringify(doc, { sortMapEntries: false });

const isCheck = process.argv.includes('--check');

if (isCheck) {
  if (!fs.existsSync(openApiPath)) {
    console.error(`OpenAPI file missing at ${openApiPath}. Run "pnpm contracts:generate".`);
    process.exit(1);
  }
  const existing = fs.readFileSync(openApiPath, 'utf8');
  if (existing !== yamlContent) {
    console.error('OpenAPI contract drift detected! Run "pnpm contracts:generate" and commit.');
    process.exit(1);
  }
  console.log('OpenAPI contract verified with zero drift.');
} else {
  fs.mkdirSync(path.dirname(openApiPath), { recursive: true });
  fs.writeFileSync(openApiPath, yamlContent, 'utf8');
  console.log(`Generated ${openApiPath}`);
}

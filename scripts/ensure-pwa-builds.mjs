// The acceptance suite checks that the backend serves the built Customer and Driver PWAs
// (manifests at / and /driver-app/, plus deep-link fallbacks). Build any PWA whose
// dist/ is missing so `npm run test:acceptance` works without a prior `npm run build`.
import { existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

for (const app of ['apps/customer-pwa', 'apps/driver-pwa']) {
  if (existsSync(`${app}/dist/index.html`)) continue;
  console.log(`[pretest] ${app}/dist missing — building ${app}`);
  execSync(`npm --workspace=${app} run build`, { stdio: 'inherit' });
}

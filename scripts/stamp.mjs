// Run `npm run stamp` after editing anything in assets/css or assets/js.
// It gives those files a new address, so browsers never mix old and new versions.
import { readFileSync, writeFileSync } from 'node:fs';
const v = Date.now().toString(36);
for (const f of ['index.html', 'admin/index.html', 'assets/js/site.js', 'assets/js/admin.js']) {
  const t = readFileSync(f, 'utf8');
  writeFileSync(f, t.replace(/((?:href|src)="assets\/(?:css|js)\/[\w-]+\.(?:css|js)|from '\.\/[\w-]+\.js)(?:\?v=\w+)?/g, `$1?v=${v}`));
}

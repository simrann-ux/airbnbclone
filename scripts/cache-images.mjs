// Download the seed's illustrative photographs for a reliable local demo.
// Run only against your local FastAPI server. Images and scripts stay separate.
import { mkdir, writeFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
const root = process.cwd();
const target = resolve(root, 'public/stay-images');
try { await access(target); throw new Error('Destination already exists. Use a new empty destination rather than overwriting images.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
await mkdir(target, { recursive: true });
const response = await fetch('http://127.0.0.1:8000/api/listings?limit=100');
if (!response.ok) throw new Error('Start the local backend before caching images');
const { items } = await response.json();
const ids = [...new Set(items.flatMap(l => l.photos).filter(url => url.startsWith('https://images.unsplash.com/')).map(url => new URL(url).pathname.slice(1)))];
const completed = [];
async function download(id) {
  if (!/^photo-[a-z0-9-]+$/.test(id)) throw new Error('Unexpected image identifier');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=82`, { signal: AbortSignal.timeout(45000) });
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      const imageDirectory = resolve(target, id);
      await mkdir(imageDirectory);
      await writeFile(resolve(imageDirectory, 'image.jpg'), bytes, { flag: 'wx' });
      completed.push(id);
      console.log(`Cached ${completed.length}/${ids.length}: ${id} (${Math.round(bytes.length / 1024)} KB)`);
      return;
    } catch (error) { if (attempt === 2) console.error(`Could not cache ${id}: ${error.message}`); }
  }
}
for (let i = 0; i < ids.length; i += 6) await Promise.all(ids.slice(i, i + 6).map(download));
await writeFile(resolve(root, 'src/lib/cached-images.json'), JSON.stringify(completed.sort(), null, 2) + '\n', { flag: 'wx' });
console.log(`Completed ${completed.length}/${ids.length}. Uncached photos retain external URLs.`);

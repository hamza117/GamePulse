import { GET } from './app/api/dashboard/tab/route.js';

async function test() {
  const req = new Request('http://localhost:3000/api/dashboard/tab?tab=newestGames&range=90d&mode=all');
  const res = await GET(req);
  const data = await res.json();
  console.log('Returned items count:', data.items?.length);
  if (data.items?.length > 0) {
    console.log('First 3:', data.items.slice(0, 3).map(i => `${i.title} - ${i.releasedAt}`));
  }
}

test().catch(console.error);

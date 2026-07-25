const gplay = require('google-play-scraper').default;

async function test() {
  const start = Date.now();
  const top = await gplay.list({ collection: 'TOP_FREE', category: 'GAME', num: 30 });
  
  const details = await Promise.all(
    top.map(app => gplay.app({ appId: app.appId }).catch(() => null))
  );
  
  const valid = details.filter(Boolean);
  console.log(`Fetched ${valid.length} details in ${(Date.now() - start)/1000}s`);
  
  const recent = valid.sort((a, b) => new Date(b.released || 0) - new Date(a.released || 0));
  
  console.log("Newest games in top 30:");
  recent.slice(0, 3).forEach(app => console.log(app.title, "-", app.released));
}

test();

const gplay = require('google-play-scraper').default;

async function test() {
  const top = await gplay.list({ collection: 'TOP_FREE', category: 'GAME', num: 1 });
  console.log(top[0]);
}

test();

const gplay = require('google-play-scraper').default;

async function test() {
  const top = await gplay.search({ term: 'action games', num: 1 });
  console.log(top[0]);
}

test();

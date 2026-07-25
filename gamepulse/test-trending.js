const gplay = require('google-play-scraper').default;

async function test() {
  try {
    const top = await gplay.list({ collection: 'TRENDING', category: 'GAME', num: 10 });
    console.log("TRENDING SUCCESS:", top.map(a => a.title));
  } catch(e) {
    console.log("TRENDING ERROR:", e.message);
  }
}

test();

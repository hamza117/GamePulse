const gplay = require('google-play-scraper').default;

async function test() {
  try {
    const top = await gplay.search({ term: 'new free games', num: 10 });
    console.log("SEARCH SUCCESS:", top.map(a => a.title));
  } catch(e) {
    console.log("SEARCH ERROR:", e.message);
  }
}

test();

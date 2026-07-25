const gplay = require('google-play-scraper').default;

async function test() {
  try {
    const top = await gplay.list({ collection: 'NEW_FREE', category: 'GAME', num: 1 });
    console.log("NEW_FREE SUCCESS:", top[0]?.title);
  } catch(e) {
    console.log("NEW_FREE ERROR:", e.message);
  }
}

test();

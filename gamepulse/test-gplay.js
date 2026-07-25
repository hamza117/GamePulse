const gplay = require('google-play-scraper');

async function test() {
  const top = await gplay.list({ collection: gplay.collection.TOP_FREE, category: gplay.category.GAME, num: 5 });
  const newFree = await gplay.list({ collection: gplay.collection.NEW_FREE, category: gplay.category.GAME, num: 5 });
  const trending = await gplay.list({ collection: gplay.collection.TRENDING, category: gplay.category.GAME, num: 5 });

  console.log('TOP_FREE:', top.map(a => a.title));
  console.log('NEW_FREE:', newFree.map(a => a.title));
  console.log('TRENDING:', trending.map(a => a.title));
}

test();

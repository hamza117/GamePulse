const gplay = require('google-play-scraper').default;

async function test() {
  try {
    const app = await gplay.app({ appId: 'com.kiloo.subwaysurf' });
    console.log(Object.keys(app));
    console.log("editorsChoice:", app.editorsChoice);
    console.log("released:", app.released);
    console.log("version:", app.version);
    console.log("minInstalls:", app.minInstalls);
    console.log("maxInstalls:", app.maxInstalls);
    console.log("sale:", app.sale);
  } catch(e) {
    console.log("ERROR:", e.message);
  }
}

test();

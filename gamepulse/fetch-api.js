async function test() {
  try {
    const res = await fetch('http://localhost:3000/api/dashboard/tab?tab=newestGames&range=90d&mode=all');
    const data = await res.json();
    console.log("Items:", data.items?.length);
    if (data.items?.length > 0) {
      console.log(data.items.slice(0, 5).map(i => `${i.title} - ${i.releasedAt}`).join('\n'));
    }
  } catch(e) {
    console.error(e.message);
  }
}
setTimeout(test, 4000); // Wait 4s for Next.js to start

const fs = require('fs');
const files = [
  'app/developer/[id]/page.js',
  'app/publisher/[id]/page.js',
  'app/rankings/page.js'
];

files.forEach(f => {
  let content = fs.readFileSync(f, 'utf8');
  let newContent = content.replace(/\/app-details\?id=\$\{/g, '/app/${');
  if(newContent !== content) {
    fs.writeFileSync(f, newContent);
    console.log('Updated ' + f);
  }
});

const fs = require('fs');
const path = require('path');

function walkDir(dir, callback) {
  fs.readdirSync(dir).forEach(f => {
    let dirPath = path.join(dir, f);
    let isDirectory = fs.statSync(dirPath).isDirectory();
    isDirectory ? walkDir(dirPath, callback) : callback(path.join(dir, f));
  });
}

const targetStr = `import Database from 'better-sqlite3';

const sqlite = new Database('gamepulse.db');
const adapter = new PrismaBetterSqlite3(sqlite);`;

const newStr = `const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });`;

['app/api', 'scripts'].forEach(dir => {
  if (!fs.existsSync(dir)) return;
  walkDir(dir, (filePath) => {
    if (filePath.endsWith('.js')) {
      let content = fs.readFileSync(filePath, 'utf8');
      if (content.includes("const sqlite = new Database('gamepulse.db');")) {
        // Strip out the import and the sqlite instantiation
        content = content.replace("import Database from 'better-sqlite3';", "");
        content = content.replace("const sqlite = new Database('gamepulse.db');", "");
        content = content.replace("const adapter = new PrismaBetterSqlite3(sqlite);", "const adapter = new PrismaBetterSqlite3({ url: 'file:../gamepulse.db' });");
        fs.writeFileSync(filePath, content);
        console.log("Updated", filePath);
      }
    }
  });
});

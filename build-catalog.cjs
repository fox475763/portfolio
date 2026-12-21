// Build a lightweight visitor catalog while keeping the admin source catalog intact.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const migrate = require("./case-studies.js");
const {read} = require("./assets/archive-catalog.js");
const root = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, "dist");
const imageDir = path.join(root, "assets", "catalog");
fs.mkdirSync(imageDir, {recursive:true});
const imagePattern = /data:image\/(png|jpeg|webp|gif);base64,([a-z0-9+/=]+)/gi;
function externalize(source) {
  return source.replace(imagePattern, (_, format, base64) => {
    const data = Buffer.from(base64, "base64");
    if (!data.length) throw Error("Empty embedded image");
    const ext = format.toLowerCase() === "jpeg" ? "jpg" : format.toLowerCase();
    const hash = crypto.createHash("sha256").update(data).digest("hex");
    const filename = hash + "." + ext;
    const output = path.join(imageDir, filename);
    if (!fs.existsSync(output)) fs.writeFileSync(output, data);
    return "assets/catalog/" + filename;
  });
}
const input = fs.readFileSync(path.join(root, "works.json"), "utf8");
const catalog = read(JSON.parse(input));
const publicCatalog = externalize(JSON.stringify({...catalog,projects:migrate(catalog.projects.filter(p => !p.draft))}));
read(JSON.parse(publicCatalog));
fs.writeFileSync(path.join(root, "catalog.json"), publicCatalog + "\n");

const appPath = path.join(root, "assets", "archive-app.js");
const app = fs.readFileSync(appPath, "utf8");
const marker = "fetch('./works.json'";
if (!app.includes(marker)) throw Error("Visitor catalog fetch not found");
fs.writeFileSync(appPath, app.replace(marker, "fetch('./catalog.json'"));
const indexPath = path.join(root, "index.html");
fs.writeFileSync(indexPath, externalize(fs.readFileSync(indexPath, "utf8")));
console.log("Visitor catalog:", Buffer.byteLength(input), "→", Buffer.byteLength(publicCatalog), "bytes; cached images:", fs.readdirSync(imageDir).length);

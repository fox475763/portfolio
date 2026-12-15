// Build a lightweight visitor catalog while keeping the admin source catalog intact.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const migrate = require("./case-studies.js");
const root = path.resolve(__dirname, "dist");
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
const projects = JSON.parse(input);
if (!Array.isArray(projects)) throw Error("Expected an array of projects");
const publicCatalog = externalize(JSON.stringify(migrate(projects.filter(p => !p.draft))));
JSON.parse(publicCatalog);
fs.writeFileSync(path.join(root, "catalog.json"), publicCatalog + "\n");
const indexPath = path.join(root, "index.html");
const index = fs.readFileSync(indexPath, "utf8");
const marker = "fetch('./works.json'";
if (!index.includes(marker)) throw Error("Visitor catalog fetch not found");
fs.writeFileSync(indexPath, externalize(index.replace(marker, "fetch('./catalog.json'")));
console.log("Visitor catalog:", Buffer.byteLength(input), "→", Buffer.byteLength(publicCatalog), "bytes; cached images:", fs.readdirSync(imageDir).length);

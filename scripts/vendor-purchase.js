#!/usr/bin/env node
/*
 * Kopiert die Browser-Dateien des Kauf-Plugins (capacitor-plugin-cdv-purchase) nach www/vendor/,
 * weil die App ohne Bundler läuft. Nach einem Update des Plugins: npm install, dann dieses Skript.
 * Die App lädt die Dateien nur in den Store-Apps, nie im Browser.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const src = path.join(root, "node_modules/capacitor-plugin-cdv-purchase");
const dst = path.join(root, "www/vendor/cdv-purchase");
const { version } = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8"));
fs.mkdirSync(dst, { recursive: true });
for (const f of ["capacitor-plugin.js", "store.js"]) fs.copyFileSync(path.join(src, "www", f), path.join(dst, f));
const lic = ["LICENSE", "LICENSE.md", "LICENSE.txt"].map((f) => path.join(src, f)).find((f) => fs.existsSync(f));
fs.writeFileSync(path.join(dst, "VERSION"), version + "\n");
fs.writeFileSync(path.join(dst, "README.md"), `capacitor-plugin-cdv-purchase ${version} (MIT-Lizenz, https://github.com/j3k0/cordova-plugin-purchase).\nKopiert von scripts/vendor-purchase.js. Nicht von Hand ändern.\n${lic ? "\n" + fs.readFileSync(lic, "utf8") : ""}`);
console.log(`Kauf-Plugin ${version} nach www/vendor/cdv-purchase kopiert`);

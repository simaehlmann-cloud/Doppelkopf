#!/usr/bin/env node
/*
 * Überträgt die Version aus package.json ins iOS-Projekt:
 * 2.14.0 -> MARKETING_VERSION 2.14.0, CURRENT_PROJECT_VERSION 21400 (wie der versionCode bei Android).
 * Läuft bei "npm run sync" und in der iOS-Prüfung auf GitHub.
 */
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
if (!m) throw new Error("Version in package.json hat nicht die Form x.y.z: " + version);
const build = Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);

const pbx = path.join(root, "ios/App/App.xcodeproj/project.pbxproj");
let s = fs.readFileSync(pbx, "utf8");
const before = s;
s = s.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`);
s = s.replace(/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${build};`);
if (s !== before) fs.writeFileSync(pbx, s);
console.log(`iOS-Version: ${version} (Build ${build})${s === before ? ", war schon aktuell" : ""}`);

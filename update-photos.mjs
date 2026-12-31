// Offline Mac photo importer. Only the five paths supplied in Photos.txt are read.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
const root = path.dirname(fileURLToPath(import.meta.url));
const local = (file) => path.join(root, file);
const downloads = path.join(os.homedir(), "Downloads");
const read = (file) => fs.readFileSync(local(file), "utf8");
function location(input, i) {
  let value = input.trim().replace(/^["'“‘]|["'”’]$/g, "");
  if (!value) value = "photos/" + i + ".jpg";
  if (/^file:/i.test(value)) return fileURLToPath(value);
  if (/^[a-z]+:/i.test(value))
    throw Error("Use a local file path or file:/// URL.");
  value = value.replace(/\\([ ()#&'])/g, "$1");
  if (/^photos\/[^/]+\.jpe?g$/i.test(value)) return local(value);
  if (value.startsWith("~/")) return path.resolve(os.homedir(), value.slice(2));
  if (value.startsWith("Downloads/")) return path.resolve(os.homedir(), value);
  return path.resolve(downloads, value);
}
function embed(input, i) {
  const source = location(input, i);
  if (!fs.existsSync(source) || !fs.statSync(source).isFile())
    throw Error("Cannot find " + source);
  const real = fs.realpathSync(source);
  const bundledJpeg =
    /\.jpe?g$/i.test(real) &&
    path.dirname(real) === fs.realpathSync(local("photos"));
  if (!bundledJpeg && !real.startsWith(fs.realpathSync(downloads) + path.sep))
    throw Error("Choose a photo in Downloads.");
  if (!/\.(jpe?g|png|webp|heic|heif)$/i.test(real))
    throw Error("Choose a JPG, PNG, WebP or HEIC photo.");
  let data;
  if (bundledJpeg) data = fs.readFileSync(real);
  else {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "island-photo-"));
    try {
      const out = path.join(temp, "photo.jpg");
      execFileSync(
        "/usr/bin/sips",
        [
          "-s",
          "format",
          "jpeg",
          "-s",
          "formatOptions",
          "90",
          "-Z",
          "1600",
          real,
          "--out",
          out,
        ],
        { stdio: "pipe" },
      );
      data = fs.readFileSync(out);
    } catch {
      throw Error("This image could not be opened. Try a JPG or PNG copy.");
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
  if (data[0] !== 255 || data[1] !== 216) throw Error("Invalid photo.");
  return "data:image/jpeg;base64," + data.toString("base64");
}
export function photoData() {
  const rows = new Map();
  const lines = read("Photos.txt")
    .split(/\r?\n/)
    .filter((line) => !/^\s*(#|$)/.test(line));
  const raw =
    lines.length === 5 && lines.every((line) => !/^\s*[1-5]\s*=/.test(line));
  for (const [idx, line] of lines.entries()) {
    if (raw) {
      rows.set(String(idx + 1), line);
      continue;
    }
    const match = line.match(/^\s*([1-5])\s*=\s*(.*)$/);
    if (!match || rows.has(match[1]))
      throw Error("Use each number once, like 1 = beach.jpg");
    rows.set(match[1], match[2]);
  }
  if (rows.size !== 5)
    throw Error("Keep all five numbered lines in Photos.txt.");
  return Array.from({ length: 5 }, (_, i) => {
    try {
      return embed(rows.get(String(i + 1)), i + 1);
    } catch (e) {
      throw Error("Photo " + (i + 1) + " — " + e.message);
    }
  });
}
function replaceText(content, open, close, value) {
  const first = content.indexOf(open);
  const start = first + open.length,
    end = content.indexOf(close, start);
  if (first < 0 || end < 0)
    throw Error(
      "Could not find the photo section. Please use the original Love folder.",
    );
  return content.slice(0, start) + value + content.slice(end);
}
function update() {
  const data = photoData();
  const html = replaceText(
    read("index.html"),
    '<script id="memories" type="application/json">',
    "</script>",
    JSON.stringify(data),
  );
  const editor = replaceText(
    read("Personalize.html"),
    'atob("',
    '")',
    Buffer.from(html).toString("base64"),
  );
  const pages = [
    ["index.html", html],
    ["Personalize.html", editor],
  ];
  if (fs.existsSync(local("dist/index.html")))
    pages.push(["dist/index.html", html]);
  const tmp = fs.mkdtempSync(local(".update-"));
  try {
    for (const [name, text] of pages)
      fs.writeFileSync(path.join(tmp, name.replace("/", "-")), text);
    for (const [name] of pages)
      fs.renameSync(path.join(tmp, name.replace("/", "-")), local(name));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(
    "All 5 photos are ready. Open index.html or refresh the page. Only index.html is needed for sharing.",
  );
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    update();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

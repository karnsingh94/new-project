import { photoData } from "./update-photos.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const read = (p) => fs.readFileSync(p, "utf8"),
  b64 = (p) => fs.readFileSync("src/vendor/" + p + ".ttf").toString("base64");
const js = execFileSync(
  process.env.ESBUILD || "esbuild",
  ["src/main.js", "--bundle", "--format=iife", "--minify", "--target=es2020"],
  { maxBuffer: 8e6 },
)
  .toString()
  .replaceAll("</script", "<\\/script");
const css = read("src/style.css").replace("__NUNITO__", b64("nunito"));
const licenses = ["THREE", "nunito"]
  .map((name) => read("src/vendor/" + name + "-LICENSE.txt"))
  .join("\n");
const letter = JSON.stringify(read("src/letter.txt").trim()).replaceAll(
  "<",
  "\\u003c",
);
// The same complete audio file travels with both the offline page and editor.
const track = fs.existsSync("src/song.m4a")
  ? "data:audio/mp4;base64," +
    fs.readFileSync("src/song.m4a").toString("base64")
  : null;
const html =
  read("src/page.html")
    .replace("__CSS__", () => css)
    .replace("__APP__", () => js)
    .replace("__PHOTOS__", () => JSON.stringify(photoData()))
    .replace("__TRACK__", () => JSON.stringify(track))
    .replace("__LETTER__", () => letter) +
  "\n<!--\n" +
  licenses.replaceAll("-->", "-- >") +
  "\n-->";
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.html", html);
fs.writeFileSync("index.html", html);
if (fs.existsSync("src/editor.html"))
  fs.writeFileSync(
    "Personalize.html",
    read("src/editor.html")
      .replace("__BUNDLE__", () => Buffer.from(html).toString("base64"))

      .replace("__NUNITO__", b64("nunito")),
  );

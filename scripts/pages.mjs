import { build } from "esbuild"
import { copyFile, mkdir, writeFile } from "node:fs/promises"

await mkdir("out", { recursive: true })
await build({
  stdin: {
    contents: `import {createRoot} from "react-dom/client"
    import Home from "./app/page"
    createRoot(document.getElementById("app")).render(<Home/>)`,
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  jsx: "automatic",
  bundle: true,
  minify: true,
  target: "es2022",
  outfile: "out/game.js",
  legalComments: "eof",
})
for (const file of ["favicon.svg", "felt.webp", "regulars.webp"]) await copyFile("public/" + file, "out/" + file)
await copyFile("app/globals.css", "out/game.css")
await writeFile(
  "out/index.html",
  `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0c1512">
<meta name="referrer" content="no-referrer">
<title>Huddle Poker</title>
<meta name="description" content="Play Texas Hold’em, Omaha, or Five Card Draw with friends. Free private tables and solo practice.">
<link rel="icon" href="./favicon.svg">
<link rel="stylesheet" href="./game.css">
<script defer src="./game.js"></script>
</head><body><div id="app"></div><noscript>Enable JavaScript to play Huddle Poker.</noscript></body></html>`,
)

import { cp, mkdir, readFile, writeFile } from "node:fs/promises";

const source = new URL("../extension/", import.meta.url);
const output = new URL("../dist/firefox/", import.meta.url);
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
const manifest = JSON.parse(await readFile(new URL("manifest.json", source), "utf8"));
manifest.background = { scripts: ["background.mjs"], type: "module" };
manifest.browser_specific_settings = {
  gecko: { id: "mpc@ferrykeep.local", strict_min_version: "140.0" },
};
await writeFile(new URL("manifest.json", output), JSON.stringify(manifest, null, 2) + "\n");

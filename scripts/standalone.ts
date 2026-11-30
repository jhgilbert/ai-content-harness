import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { rolldown } from "rolldown";
import type { Format } from "../src/define-format.ts";
import { standaloneUsage } from "../src/standalone.ts";

const root = resolve(import.meta.dirname, "..");
const entryPrefix = "\0standalone:";

export const versionLockPath = resolve(root, "format-versions.lock.json");

/** Where the build writes the standalone scripts. They're committed, so they can be linked to. */
export const standaloneDir = resolve(root, "dist/standalone");

/** The released version of each format, and a hash of its standalone script. */
export type VersionLock = Record<string, { version: number; sha256: string }>;

export function standaloneFileName(format: Format): string {
  return `${format.name}.js`;
}

/** Bundles one format, with its dependencies, into a single script. */
export async function bundleStandalone(format: Format): Promise<string> {
  const fileName = standaloneFileName(format);
  // Each bundle imports only its own format folder, so it doesn't carry the others.
  const entry = `
    import * as formatModule from ${JSON.stringify(resolve(root, "src/formats", format.name, "index.ts"))};
    import { runStandalone } from ${JSON.stringify(resolve(root, "src/standalone.ts"))};
    const format = Object.values(formatModule).find((value) => value?.name === ${JSON.stringify(format.name)});
    process.exitCode = runStandalone(format, ${JSON.stringify(fileName)}, process.argv.slice(2));
  `;
  const comment = [
    ...standaloneUsage(format, fileName).split("\n"),
    "",
    "The licenses of the packages bundled here are at the end of this file.",
  ];
  const banner = ["#!/usr/bin/env node", ...comment.map((line) => `// ${line}`.trimEnd())].join("\n");

  const bundle = await rolldown({
    input: entryPrefix + format.name,
    platform: "node",
    plugins: [
      {
        name: "standalone-entry",
        resolveId: (id) => (id.startsWith(entryPrefix) ? id : undefined),
        load: (id) => (id.startsWith(entryPrefix) ? entry : undefined),
      },
      inlineTextFiles,
    ],
    logLevel: "warn",
  });
  try {
    // Added after minifying, which would strip the comment.
    const { output } = await bundle.generate({
      format: "iife",
      minify: true,
      // Node runs the script as an ES module when the nearest package.json has
      // `"type": "module"`, and then `require` doesn't exist. UMD packages like
      // pluralize check for it, and without it they don't export anything.
      intro: `const require = process.getBuiltinModule("node:module").createRequire(process.argv[1]);`,
    });
    return `${banner}\n${output[0].code}${licenseNotice(output[0].moduleIds)}`;
  } finally {
    await bundle.close();
  }
}

/** `readText(new URL("./file.md", import.meta.url))`, as `src/read-text.ts` documents it. */
const READ_TEXT_CALL = /readText\(new URL\("([^"]+)", import\.meta\.url\)\)/g;

/**
 * Replaces each `readText()` call with the contents of the file it reads, so
 * the script doesn't need the file next to it. Any other form of the call
 * fails the build, rather than shipping a script that can't find its file.
 */
const inlineTextFiles = {
  name: "inline-text-files",
  transform(code: string, id: string) {
    if (id.endsWith("/src/read-text.ts") || !code.includes("readText(")) return undefined;
    const inlined = code.replace(READ_TEXT_CALL, (_call, path: string) =>
      JSON.stringify(readFileSync(resolve(dirname(id), path), "utf8")),
    );
    if (inlined.includes("readText(")) {
      throw new Error(
        `${id} calls readText() without \`new URL("<relative path>", import.meta.url)\`, so the file can't be inlined`,
      );
    }
    return inlined;
  },
};

/**
 * The package's LICENSE file. Some packages, like normalize-strings, only name
 * their license in package.json, so the notice falls back to that, with the
 * author and repository it lists.
 */
function readLicense(dir: string): string {
  const file = readdirSync(dir).find((name) => /^licen[cs]e(\.|$)/i.test(name));
  if (file) return readFileSync(join(dir, file), "utf8").trim();

  const { license, author, repository } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  if (typeof license !== "string") {
    throw new Error(
      `${dir} has no LICENSE file or license field, so its license can't be included in the standalone scripts`,
    );
  }
  return [
    `License: ${license}, as stated in its package.json. The package includes no license file.`,
    author && `Author: ${typeof author === "string" ? author : author.name}`,
    repository && `Repository: ${typeof repository === "string" ? repository : repository.url}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** `/a/node_modules/@scope/pkg/dist/x.js` → `/a/node_modules/@scope/pkg`. */
function packageDir(moduleId: string): string | undefined {
  const marker = "/node_modules/";
  const index = moduleId.lastIndexOf(marker);
  if (index === -1) return undefined;
  const parts = moduleId.slice(index + marker.length).split("/");
  return moduleId.slice(0, index + marker.length) + parts.slice(0, parts[0]!.startsWith("@") ? 2 : 1).join("/");
}

/**
 * Data generated from a package at build time, so the package itself isn't
 * bundled, keyed by the generated file. Its license still travels with the
 * data, plus the license of the data the package holds.
 */
const GENERATED_DATA: Record<string, { packageName: string; dataLicense: string }> = {
  "src/formats/haiku/overrides/cmu-syllable-count.ts": {
    packageName: "cmu-pronouncing-dictionary",
    dataLicense: "src/formats/haiku/overrides/cmudict-license.txt",
  },
};

/** The license of the package a generated file comes from, then the license of its data. */
function generatedDataLicense(file: string): { title: string; license: string } {
  const { packageName, dataLicense } = GENERATED_DATA[file]!;
  const dir = resolve(root, "node_modules", packageName);
  const { version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const data = readFileSync(resolve(root, dataLicense), "utf8").trim();
  return {
    title: `${packageName} ${version}, as data in ${file}`,
    license: `${readLicense(dir)}\n\nThe data itself:\n\n${data}`,
  };
}

/**
 * A comment with the full license of each package in the bundle. MIT, ISC, and
 * BSD require the notice to travel with every copy, and the scripts are meant
 * to be copied on their own. This project's MIT-0 license doesn't, so it's left
 * out.
 */
function licenseNotice(moduleIds: string[]): string {
  const dirs = [...new Set(moduleIds.map(packageDir).filter((dir) => dir !== undefined))];
  const generated = Object.keys(GENERATED_DATA).filter((file) => moduleIds.includes(resolve(root, file)));
  const packages = [
    ...dirs.map((dir) => {
      const { name, version } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      return { title: `${name} ${version}`, license: readLicense(dir) };
    }),
    ...generated.map(generatedDataLicense),
  ].sort((a, b) => a.title.localeCompare(b.title));
  const sections = packages.map(({ title, license }) => `${title}\n\n${license}`);
  // A `*/` in a license would end the comment early.
  return `\n/*\nLicenses\n\n${sections.join("\n\n---\n\n").replaceAll("*/", "* /")}\n*/\n`;
}

export function sha256(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export function readVersionLock(): VersionLock {
  return JSON.parse(readFileSync(versionLockPath, "utf8")) as VersionLock;
}

export function writeVersionLock(lock: VersionLock): void {
  const sorted = Object.fromEntries(Object.entries(lock).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(versionLockPath, `${JSON.stringify(sorted, null, 2)}\n`);
}

/**
 * Why `code` can't ship as `format`'s current version. A format missing from the
 * lock, or newer than its entry, is unreleased and may change freely.
 */
export function versionProblem(format: Format, code: string, lock: VersionLock): string | undefined {
  const recorded = lock[format.name];
  if (!recorded) return undefined;
  if (format.version < recorded.version) {
    return `${format.name} is v${format.version}, but v${recorded.version} is already released. Versions can't go backwards.`;
  }
  if (format.version === recorded.version && sha256(code) !== recorded.sha256) {
    return `${format.name} v${format.version} has changed since it was released. Set version to ${format.version + 1} in src/formats/${format.name}/index.ts.`;
  }
  return undefined;
}

import { execFileSync } from "node:child_process";
import { patchCoordinates } from "@mattbusel/throng-review/coordinates";

// Lodash templates run synchronously. Return only numbers, never patch content
// or paths that could be interpolated into a shell command.
export default function releaseLines(cwd, env, { lastRelease, nextRelease }) {
  const cache = new Map();
  return (path) => {
    if (cache.has(path)) return cache.get(path);
    if (typeof path !== "string" || !path)
      throw new TypeError("Expected a file path");
    if (!lastRelease?.gitHead || !nextRelease?.gitHead) {
      throw new Error(
        "releaseLines requires both lastRelease.gitHead and nextRelease.gitHead",
      );
    }
    let diff;
    try {
      diff = execFileSync(
        "git",
        [
          "--literal-pathspecs",
          "diff",
          "--no-color",
          "--no-textconv",
          "--no-ext-diff",
          "--no-renames",
          "--unified=0",
          "--end-of-options",
          lastRelease.gitHead,
          nextRelease.gitHead,
          "--",
          path,
        ],
        {
          cwd,
          env,
          encoding: "utf8",
          stdio: "pipe",
          timeout: 5000,
          maxBuffer: 1024 * 1024,
        },
      );
    } catch {
      throw new Error("Could not read the release diff within the 1 MiB limit");
    }
    if (diff.includes("\ndiff --git "))
      throw new Error("Expected a single release file");
    const added = [];
    const removed = [];
    for (const row of patchCoordinates(diff)) {
      if (row.type === "added") added.push(row.newLine);
      if (row.type === "removed") removed.push(row.oldLine);
    }
    const lines = { added, removed };
    cache.set(path, lines);
    return lines;
  };
}

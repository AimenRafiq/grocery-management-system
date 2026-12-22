import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      if (entry === "node_modules" || entry === ".next") return [];
      return sourceFiles(path);
    }
    return /\.(ts|tsx|js|jsx)$/.test(entry) ? [path] : [];
  });
}

describe("source security boundary", () => {
  it("does not contain a service-role key or service-role identifier in source", () => {
    const source = sourceFiles(join(process.cwd(), "src"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    expect(source).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(source).not.toContain("eyJ");
  });
});

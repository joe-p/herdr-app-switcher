import { describe, expect, test } from "bun:test";
import { baseOf, expandHome, normalizeFolder, parentOf, parentPath, relativeTo, outermostRepos, shortenHome, spaceForRepo } from "./paths.js";

describe("expandHome", () => {
  test("expands ~ and ~/…", () => {
    expect(expandHome("~", "/Users/me")).toBe("/Users/me");
    expect(expandHome("~/git", "/Users/me")).toBe("/Users/me/git");
  });
  test("leaves other paths alone", () => {
    expect(expandHome("/srv/code", "/Users/me")).toBe("/srv/code");
    expect(expandHome("rel/path", "/Users/me")).toBe("rel/path");
  });
});

describe("normalizeFolder", () => {
  const homes = new Map([[null, "/Users/me"], ["vps", "/root"]]);

  test("empty means that machine's home", () => {
    expect(normalizeFolder("", null, homes)).toBe("/Users/me");
    expect(normalizeFolder("", "vps", homes)).toBe("/root");
    expect(normalizeFolder(null, null, homes)).toBe("/Users/me");
  });

  test("expands ~ and drops trailing slashes", () => {
    expect(normalizeFolder("~/git/app/", null, homes)).toBe("/Users/me/git/app");
    expect(normalizeFolder("/root/code/", "vps", homes)).toBe("/root/code");
  });

  test("keeps paths it has no home for", () => {
    expect(normalizeFolder("/srv/app/", "vps", new Map())).toBe("/srv/app/".replace(/\/$/, ""));
    expect(normalizeFolder("", "ghost", new Map())).toBe("");
  });
});

describe("spaceForRepo", () => {
  const homes = new Map([[null, "/Users/me"]]);
  const repo = { path: "/Users/me/git/app", machine: null };
  const space = (folder, machine = null) => ({ id: folder + machine, folder, machine });

  test("finds a space by absolute folder", () => {
    expect(spaceForRepo(repo, [space("/Users/me/git/app")], homes)).not.toBeNull();
  });

  test("finds a space whose folder is written with ~ or trailing slash", () => {
    expect(spaceForRepo(repo, [space("~/git/app/")], homes)).not.toBeNull();
  });

  test("ignores a space for the same path on another machine", () => {
    expect(spaceForRepo(repo, [space("/Users/me/git/app", "vps")], homes)).toBeNull();
  });

  test("ignores a different repo", () => {
    expect(spaceForRepo(repo, [space("/Users/me/git/other")], homes)).toBeNull();
  });

  test("a repo at home matches a space with an empty folder", () => {
    const atHome = { path: "/Users/me", machine: null };
    expect(spaceForRepo(atHome, [space("")], homes)).not.toBeNull();
  });
});

describe("path pieces", () => {
  test("parentOf", () => {
    expect(parentOf("joe-p/app")).toBe("joe-p");
    expect(parentOf("a/b/c")).toBe("a/b");
    expect(parentOf("app")).toBe("");
    expect(parentOf("")).toBe("");
  });

  test("baseOf", () => {
    expect(baseOf("/Users/me/git/app")).toBe("app");
    expect(baseOf("/Users/me/git/app/")).toBe("app");
    expect(baseOf("/")).toBe("/");
    expect(baseOf("app")).toBe("app");
  });

  test("relativeTo", () => {
    expect(relativeTo("/Users/me/git/app", "/Users/me/git")).toBe("app");
    expect(relativeTo("/Users/me/git", "/Users/me/git")).toBe("");
    expect(relativeTo("/Users/me/git/app", "/Users/me/git/")).toBe("app");
    expect(relativeTo("/elsewhere/app", "/Users/me/git")).toBe("/elsewhere/app");
  });

  test("shortenHome", () => {
    expect(shortenHome("/Users/me/git/app", "/Users/me")).toBe("~/git/app");
    expect(shortenHome("/Users/me", "/Users/me")).toBe("~");
    expect(shortenHome("/srv/app", "/Users/me")).toBe("/srv/app");
    expect(shortenHome("/srv/app", undefined)).toBe("/srv/app");
  });
});

describe("parentPath", () => {
  test("strips the last segment", () => {
    expect(parentPath("/a/b/c")).toBe("/a/b");
    expect(parentPath("/a")).toBe("/");
    expect(parentPath("/a/")).toBe("/");
  });
  test("has no parent for a bare name", () => {
    expect(parentPath("app")).toBe("");
    expect(parentPath("")).toBe("");
  });
  test("walks up a drive path until it runs out", () => {
    expect(parentPath("C:/code/app")).toBe("C:/code");
    expect(parentPath("C:/code")).toBe("C:");
    expect(parentPath("C:")).toBe("");
  });
});

describe("outermostRepos", () => {
  const repo = (path, machine = null) => ({ key: `${machine ?? ""}\u0000${path}`, path, machine });

  test("keeps unrelated repos", () => {
    const list = [repo("/g/a"), repo("/g/b")];
    expect(outermostRepos(list)).toBe(list);
  });

  test("drops a repo nested inside another", () => {
    const outer = repo("/g/app");
    const inner = repo("/g/app/vendor/lib");
    expect(outermostRepos([outer, inner])).toEqual([outer]);
  });

  test("drops a nested repo at any depth", () => {
    const outer = repo("/g/app");
    const deep = repo("/g/app/a/b/c");
    expect(outermostRepos([outer, deep])).toEqual([outer]);
  });

  test("the same path on another machine is not nested", () => {
    const local = repo("/g/app");
    const remote = repo("/g/app", "vps");
    expect(outermostRepos([local, remote])).toEqual([local, remote]);
  });

  test("a shared prefix that is not a repo path is not nesting", () => {
    const list = [repo("/g/app"), repo("/g/application")];
    expect(outermostRepos(list)).toEqual(list);
  });
});

"use strict"

const fs = require("node:fs/promises")
const path = require("node:path")

// Read-only local discovery. Ignore generated trees and credential-bearing files.
const SKIP_DIRS = new Set([".git", "node_modules", ".pnpm", ".turbo", ".next", "dist", "build", "coverage", ".cache", ".venv", "venv"])
const SKIP_FILES = new Set([".local-robotech-clearances.json", ".npmrc", ".yarnrc", ".yarnrc.yml"])
const MAX_RESULTS = 200
const MAX_VISITED = 12000
const MAX_BYTES = 512 * 1024

const errorCode = code => Object.assign(new Error(code), { code })
const relative = (root, target) => path.relative(root, target).split(path.sep).join("/") || "."
const excluded = (name, directory = false) => {
  const lower = name.toLowerCase()
  return directory ? SKIP_DIRS.has(lower) : SKIP_FILES.has(lower) || lower === ".env" || lower.startsWith(".env.")
}
function assertSafeRoot(root, target) {
  const pieces = path.relative(root, target).split(path.sep).filter(Boolean)
  if (pieces.some(piece => excluded(piece, true) || excluded(piece)))
    throw errorCode("FS_SEARCH_PATH_EXCLUDED")
}
function globPattern(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 256)
    throw errorCode("FS_FIND_PATTERN_REQUIRED")
  const glob = value.trim().replace(/\\/g, "/")
  let expression = "^"
  for (let index = 0; index < glob.length; index++) {
    const char = glob[index]
    if (char === "*") {
      if (glob[index + 1] === "*") {
        index++
        if (glob[index + 1] === "/") {
          index++
          expression += "(?:.*/)?"
        } else expression += ".*"
      } else expression += "[^/]*"
    } else if (char === "?") expression += "[^/]"
    else expression += "[]{}().+^$|".includes(char) ? "\\" + char : char
  }
  return { regex: new RegExp(expression + "$"), byName: !glob.includes("/") }
}
function lineExcerpt(line, column, length) {
  if (line.length <= 400) return line
  const start = Math.max(0, column - 100)
  return (start ? "…" : "") + line.slice(start, start + 400) + (start + 400 < line.length ? "…" : "")
}

/** A deterministic, bounded workspace walk. Each path stays under checkedPath's root. */
async function searchWorkspace({ root, checkedPath, mode, path: inputPath = ".", pattern, query, limit = 100, caseSensitive = true }) {
  if (mode !== "find" && mode !== "search") throw errorCode("FS_SEARCH_MODE_INVALID")
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS)
    throw errorCode("FS_SEARCH_LIMIT_INVALID")
  if (typeof caseSensitive !== "boolean") throw errorCode("FS_SEARCH_CASE_SENSITIVE_INVALID")
  if (mode === "find" && query !== undefined || mode === "search" && pattern !== undefined)
    throw errorCode("FS_SEARCH_ARGUMENTS_INVALID")
  const matcher = mode === "find" ? globPattern(pattern) : null
  if (mode === "search" && (typeof query !== "string" || !query || query.length > 512))
    throw errorCode("FS_SEARCH_QUERY_REQUIRED")

  const directory = await checkedPath(inputPath)
  assertSafeRoot(root, directory)
  const matches = []
  const wanted = mode === "search" ? (caseSensitive ? query : query.toLowerCase()) : ""
  let truncated = false
  let visited = 0
  const pending = [directory]

  async function visitFile(file) {
    const name = path.basename(file)
    if (excluded(name)) return
    const displayPath = relative(root, file)
    if (mode === "find") {
      const localPath = path.relative(directory, file).split(path.sep).join("/") || name
      if (matcher.regex.test(matcher.byName ? name : localPath)) matches.push(displayPath)
      return
    }
    const stat = await fs.stat(file)
    if (stat.size > MAX_BYTES) {
      truncated = true
      return
    }
    const bytes = await fs.readFile(file)
    if (bytes.includes(0)) return
    const lines = bytes.toString("utf8").split(/\r?\n/)
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]
      const haystack = caseSensitive ? line : line.toLowerCase()
      let pos = 0
      while (pos <= haystack.length - wanted.length) {
        const column = haystack.indexOf(wanted, pos)
        if (column === -1) break
        matches.push({
          path: displayPath, line: index + 1, column: column + 1,
          match: line.slice(column, column + query.length),
          text: lineExcerpt(line, column, query.length),
        })
        if (matches.length >= limit) return
        pos = column + Math.max(1, wanted.length)
      }
    }
  }

  while (pending.length && matches.length < limit) {
    const current = pending.pop()
    visited++
    if (visited > MAX_VISITED) { truncated = true; break }
    const stat = await fs.lstat(current)
    if (stat.isSymbolicLink()) continue
    if (stat.isFile()) {
      await visitFile(current)
      continue
    }
    if (!stat.isDirectory()) continue
    const entries = await fs.readdir(current, { withFileTypes: true })
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index]
      if (entry.isSymbolicLink() || excluded(entry.name, entry.isDirectory())) continue
      if (entry.isFile() || entry.isDirectory()) pending.push(path.join(current, entry.name))
    }
  }
  if (matches.length >= limit || pending.length > 0) truncated = true
  return mode === "find"
    ? { root: relative(root, directory), pattern, matches, truncated }
    : { root: relative(root, directory), query, matches, truncated }
}
module.exports = { searchWorkspace }

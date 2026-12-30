"use strict"

const MAX_RESULTS = 5
const ALIASES = {
  "read": ["read", "file"], "open": ["read"], "inspect": ["read", "inspect"],
  "edit": ["patch", "write"], "modify": ["patch", "write"], "change": ["patch", "write"],
  "find": ["find", "search"], "locate": ["find", "search"], "glob": ["find"],
  "grep": ["search"], "symbol": ["search"], "code": ["search", "file"],
  "web": ["web"], "internet": ["web"], "online": ["web"],
  "run": ["run", "process"], "execute": ["run", "process"],
  "status": ["status", "git"], "test": ["test", "process"],
}
const tokens = value => String(value).toLowerCase().match(/[a-z0-9]+/g) || []
function capabilitySearch(catalog, input = {}, examples = {}) {
  const query = String(input.query ?? "").trim()
  const limit = input.limit === undefined ? MAX_RESULTS : Number(input.limit)
  if (!Number.isInteger(limit) || limit < 1) throw Object.assign(
    new Error("CAPABILITY_SEARCH_LIMIT_INVALID"), { code: "CAPABILITY_SEARCH_LIMIT_INVALID" })
  if (query.length > 256) throw Object.assign(
    new Error("CAPABILITY_SEARCH_QUERY_TOO_LONG"), { code: "CAPABILITY_SEARCH_QUERY_TOO_LONG" })
  const max = Math.min(limit, MAX_RESULTS)
  if (!query) return {
    query: "", results: [], truncated: false,
    hint: "Use /robotech help for the complete live catalog",
    categories: [...new Set(catalog.map(item => item.id.split(".")[0]))].sort(),
  }
  const words = [...new Set(tokens(query))]
  const expanded = [...new Set(words.flatMap(word => [word, ...(ALIASES[word] || [])]))]
  const found = catalog.map(item => {
    const nameWords = tokens(item.id)
    const descWords = tokens(item.description)
    let score = 0
    for (const word of expanded) {
      if (item.id === word) score += 15
      if (nameWords.includes(word)) score += 8
      if (descWords.includes(word)) score += 2
    }
    if (!score) return null
    return {
      capability: item.id,
      category: item.id.split(".")[0],
      description: item.description,
      mutating: item.mutating === true,
      surfaces: ["native-mcp", "pwa"],
      call: { robotech: examples[item.id] || "/robotech " + item.id },
      score,
    }
  }).filter(Boolean).sort((a, b) => b.score - a.score || a.capability.localeCompare(b.capability))
  return { query, results: found.slice(0, max), truncated: found.length > max }
}
module.exports = { capabilitySearch }
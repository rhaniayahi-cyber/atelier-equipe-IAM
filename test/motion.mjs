// Node 24 imports frontend/shared/motion.ts directly: it touches the DOM only when called.
import assert from "node:assert/strict"
import { format } from "../frontend/shared/motion.ts"

// Intermediate values keep the grouping and decimals of the displayed number.
assert.equal(format(0, "35"), "0")
assert.equal(format(17.4, "35"), "17")
assert.equal(format(0, "4.5"), "0.0")
assert.equal(format(2.25, "4.5"), "2.3")
assert.equal(format(1234.5, "12,345.67"), "1,234.50")
assert.equal(format(999, "1,000"), "999")
assert.equal(format(1000000, "2,000,000"), "1,000,000")
assert.equal(format(80, "80"), "80")
console.log("motion: number formatting checked")

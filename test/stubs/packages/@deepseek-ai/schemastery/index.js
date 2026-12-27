const primitive = () => {
  const p = { default() { return p }, required: false }
  return p
}
const z = {
  object: (shape) => ({ shape }),
  boolean: primitive,
  number: primitive,
  string: primitive,
  integer: primitive,
  const: (value) => ({ const: value, default() { return this } }),
  union: (options) => ({ options, default() { return this } }),
  array: (item) => ({ item, default() { return this } })
}
export default z

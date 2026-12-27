export function createUserMessage(payload) {
  return { role: 'user', ...payload }
}

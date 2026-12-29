// Stay on loopback even when the test stack runs beside a personal stack.
const port = Number(process.env.DAYLIST_TEST_PORT || 18080)
export const url = 'http://localhost:' + port
export const ipv4 = 'http://127.0.0.1:' + port

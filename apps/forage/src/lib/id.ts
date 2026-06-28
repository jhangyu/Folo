const EPOCH = 1712546615000n
const WORKER_ID = 1n
const WORKER_ID_BITS = 10n
const SEQUENCE_BITS = 12n
const WORKER_ID_SHIFT = SEQUENCE_BITS
const TIMESTAMP_SHIFT = SEQUENCE_BITS + WORKER_ID_BITS

let lastTimestamp = -1n
let sequence = 0n

export function generateSnowflakeId(): string {
  let timestamp = BigInt(Date.now()) - EPOCH

  if (timestamp === lastTimestamp) {
    sequence = (sequence + 1n) & ((1n << SEQUENCE_BITS) - 1n)
    if (sequence === 0n) {
      // Wait for next millisecond
      while (timestamp <= lastTimestamp) {
        timestamp = BigInt(Date.now()) - EPOCH
      }
    }
  } else {
    sequence = 0n
  }

  lastTimestamp = timestamp

  const id = (timestamp << TIMESTAMP_SHIFT) | (WORKER_ID << WORKER_ID_SHIFT) | sequence
  return id.toString()
}

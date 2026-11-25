// A fake WebSocket for src/tb/live tests. The test drives it with open(), message() and drop().

export class FakeSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3

  url: string
  readyState = FakeSocket.CONNECTING
  sent: string[] = []
  closedByClient = false
  onopen: ((ev: Event) => void) | null = null
  onmessage: ((ev: MessageEvent) => void) | null = null
  onclose: ((ev: CloseEvent) => void) | null = null
  onerror: ((ev: Event) => void) | null = null

  constructor(url: string) {
    this.url = url
  }

  send(data: string) {
    if (this.readyState !== FakeSocket.OPEN) throw new Error('send before open')
    this.sent.push(data)
  }

  close() {
    if (this.readyState === FakeSocket.CLOSED) return
    this.closedByClient = true
    this.readyState = FakeSocket.CLOSED
    this.onclose?.({ code: 1000 } as CloseEvent)
  }

  // test side
  open() {
    this.readyState = FakeSocket.OPEN
    this.onopen?.({} as Event)
  }

  message(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) } as MessageEvent)
  }

  drop() {
    this.readyState = FakeSocket.CLOSED
    this.onclose?.({ code: 1006 } as CloseEvent)
  }
}

export function createSocketFactory() {
  const sockets: FakeSocket[] = []
  const socket = (url: string) => {
    const s = new FakeSocket(url)
    sockets.push(s)
    return s as unknown as WebSocket
  }
  return { socket, sockets, last: () => sockets[sockets.length - 1] }
}

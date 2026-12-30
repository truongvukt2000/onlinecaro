import { choose, type Request, type Reply } from './search'
self.onmessage = ({ data }: MessageEvent<Request>) => {
  const { gameId, revision, requestId } = data
  self.postMessage({ gameId, revision, requestId, i: choose(data) } satisfies Reply)
}

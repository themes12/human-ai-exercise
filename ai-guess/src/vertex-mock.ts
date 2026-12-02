import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { findObservation, mockAction } from './mock'

// Pi's native Google SDK adapter uses its own HTTP client. Exercise it with a loopback SSE endpoint.
export async function startVertexMock(delayMs = 0) {
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const {contents} = JSON.parse(Buffer.concat(chunks).toString())
      const obs = findObservation(contents)
      if (!obs || obs.phase === 'finished') throw new Error('No active observation')
      const {name, args} = mockAction(obs)
      res.writeHead(200, {'Content-Type':'text/event-stream'})
      if (delayMs) {
        for (let chunk = 1; chunk <= 3; chunk++) {
          await delay(delayMs / 3)
          if (res.destroyed) return
          if (chunk < 3) res.write('data: {"candidates":[]}\n\n')
        }
      }
      const event = { candidates: [{content:{role:'model',parts:[{functionCall:{name,args},thoughtSignature:'bW9jaw=='}]},finishReason:'STOP'}],
        usageMetadata:{promptTokenCount:1,candidatesTokenCount:1,totalTokenCount:2} }
      res.end('data: ' + JSON.stringify(event) + '\n\n')
    } catch (error) {
      res.writeHead(400); res.end(String(error))
    }
  })
  await new Promise<void>((resolve,reject) => { server.once('error',reject); server.listen(0,'127.0.0.1',resolve) })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing mock port')
  return {url:'http://127.0.0.1:' + address.port, close:() => {server.close();server.closeAllConnections()} }
}

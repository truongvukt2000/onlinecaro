import { createServer } from 'node:http'
import sirv from 'sirv'
import { attach } from './rooms'
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 4173)
const serve = sirv('dist', { etag: true })
const server = createServer((req, res) => serve(req, res))
attach(server, process.env.CARO_DATA === ':memory:' ? '' : process.env.CARO_DATA)
server.listen(port, host, () => console.log('Caro 3D online http://' + host + ':' + port))

import express from 'express';
import type { Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Options } from 'http-proxy-middleware';
import type { ClientRequest, IncomingMessage } from 'http';

const app = express();
const PORT = 3000;

// Target API to proxy to
const TARGET_API = 'https://jsonplaceholder.typicode.com';

app.use('/', createProxyMiddleware({
    target: TARGET_API,
    changeOrigin: true,
    onProxyReq: (proxyReq: ClientRequest, req: Request, res: Response) => {
        console.log(`[Proxy] Forwarding request: ${req.method} ${req.url}`);
    },
    onProxyRes: (proxyRes: IncomingMessage, req: Request, res: Response) => {
        console.log(`[Proxy] Received response with status: ${proxyRes.statusCode}`);
    }
} as Options));

app.listen(PORT, () => {
    console.log(`Rate-Limited API Gateway (Phase 1) running at http://localhost:${PORT}`);
    console.log(`Proxying requests to: ${TARGET_API}`);
});

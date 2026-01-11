import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
const app = express();
const PORT = 3000;
// Target API to proxy to
const TARGET_API = 'https://jsonplaceholder.typicode.com';
app.use('/', createProxyMiddleware({
    target: TARGET_API,
    changeOrigin: true,
    onProxyReq: (proxyReq, req, res) => {
        console.log(`[Proxy] Forwarding request: ${req.method} ${req.url}`);
    },
    onProxyRes: (proxyRes, req, res) => {
        console.log(`[Proxy] Received response with status: ${proxyRes.statusCode}`);
    }
}));
app.listen(PORT, () => {
    console.log(`Rate-Limited API Gateway (Phase 1) running at http://localhost:${PORT}`);
    console.log(`Proxying requests to: ${TARGET_API}`);
});
//# sourceMappingURL=index.js.map
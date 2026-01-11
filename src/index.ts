import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Options } from 'http-proxy-middleware';
import type { ClientRequest, IncomingMessage } from 'http';
import { createClient } from 'redis';

const app = express();
const PORT = 3000;

// Redis Client Setup
const redisClient = createClient({
    url: 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.error('Redis Client Error', err));

await redisClient.connect();
console.log('Connected to Redis');

// Rate Limit Config
const RATE_LIMIT_WINDOW = 60; // 1 minute
const MAX_REQUESTS = 5; // allow 5 requests per window

// Rate Limiting Middleware
const rateLimiter = async (req: Request, res: Response, next: NextFunction) => {
    // For this simple version, we use the IP address as the client ID
    const clientId = req.ip || 'anonymous';
    const key = `rate-limit:${clientId}`;

    try {
        const currentRequests = await redisClient.incr(key);

        if (currentRequests === 1) {
            // First request in the window, set expiry
            await redisClient.expire(key, RATE_LIMIT_WINDOW);
        }

        if (currentRequests > MAX_REQUESTS) {
            return res.status(429).json({
                error: 'Too Many Requests',
                message: `You have exceeded the ${MAX_REQUESTS} requests per minute limit.`,
                retryAfter: await redisClient.ttl(key)
            });
        }

        next();
    } catch (err) {
        console.error('Rate limiting error:', err);
        // Fail open: let the request through if Redis fails
        next();
    }
};

// Target API to proxy to
const TARGET_API = 'https://jsonplaceholder.typicode.com';

// Apply rate limiter before the proxy
app.use(rateLimiter);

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
    console.log(`Rate-Limited API Gateway (Phase 2) running at http://localhost:${PORT}`);
    console.log(`Proxying requests to: ${TARGET_API}`);
});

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
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 60 seconds in milliseconds
const MAX_REQUESTS = 5;

// Rate Limiting Middleware
const rateLimiter = async (req: Request, res: Response, next: NextFunction) => {
    const clientId = req.ip || 'anonymous';
    const key = `rate-limit:${clientId}`;
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;

    try {
        // Multi/Transaction to ensure atomicity
        const pipeline = redisClient.multi();

        // 1. Remove old requests outside the current window
        pipeline.zRemRangeByScore(key, 0, windowStart);

        // 2. Count remaining requests in the window
        pipeline.zCard(key);

        // 3. Add current request timestamp
        pipeline.zAdd(key, { score: now, value: now.toString() + Math.random() });

        // 4. Update expiry (optional but good for cleanup)
        pipeline.expire(key, Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));

        const results = await pipeline.exec();

        // results[1] is the output of ZCARD (the count before adding the current one)
        const requestCount = results[1] as unknown as number;

        // Set headers for transparency
        res.setHeader('X-RateLimit-Limit', MAX_REQUESTS);
        res.setHeader('X-RateLimit-Remaining', Math.max(0, MAX_REQUESTS - (requestCount + 1)));
        res.setHeader('X-RateLimit-Reset', Math.ceil((now + RATE_LIMIT_WINDOW_MS) / 1000));

        if (requestCount >= MAX_REQUESTS) {
            console.log(`[RateLimit] Blocked ${clientId} - Count: ${requestCount + 1}`);
            return res.status(429).json({
                error: 'Too Many Requests',
                message: `You've used ${requestCount + 1} requests in the last 60s. Limit is ${MAX_REQUESTS}.`,
            });
        }

        next();
    } catch (err) {
        console.error('Rate limiting error:', err);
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
    console.log(`Rate-Limited API Gateway (Phase 3) running at http://localhost:${PORT}`);
    console.log(`Proxying requests to: ${TARGET_API}`);
});

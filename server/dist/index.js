import express from 'express';
import cors from 'cors';
import { config } from './config/index.js';
import routes from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
// 进程级错误捕获 - 防止未处理异常导致崩溃
process.on('uncaughtException', (err) => {
    console.error('[FATAL] 未捕获的异常:', err.message, err.stack);
    // 记录日志后继续运行，严重错误可考虑优雅重启
});
process.on('unhandledRejection', (reason, promise) => {
    console.error('[FATAL] 未处理的 Promise rejection:', reason);
    console.error('[FATAL] Promise:', promise);
    // 不退出进程，继续服务其他请求
});
const app = express();
// Middleware
app.use(cors());
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ extended: true, limit: '100mb' }));
// Routes
app.use('/api', routes);
// Error handler
app.use(errorHandler);
// Start server
app.listen(config.port, () => {
    console.log(`[Server] Fashion Force API running on port ${config.port}`);
    console.log(`[Server] Environment: ${config.nodeEnv}`);
    console.log(`[Server] DashScope API: ${config.dashscopeApiKey ? 'configured' : 'NOT configured'}`);
});
export default app;

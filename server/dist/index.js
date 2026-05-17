import express from 'express';
import cors from 'cors';
import { config } from './config/index.js';
import routes from './routes/index.js';
import { errorHandler } from './middlewares/errorHandler.js';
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

import { Router } from 'express';
import imageRouter from './image.js';
import videoRouter from './video.js';
import textRouter from './text.js';

const router = Router();

// Health check
router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Mount sub-routes
router.use('/image', imageRouter);
router.use('/video', videoRouter);
router.use('/text', textRouter);

export default router;
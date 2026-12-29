import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import routes from './routes';
import { apiLimiter } from './middleware/rateLimiter';
import { requestLogger } from './middleware/requestLogger';
import { Photo } from './models/Photo.model';
import { errorHandler } from './middleware/errorHandler';
const app = express();
app.set('trust proxy', env.TRUST_PROXY);
// Browsers may show product photos on another site, such as the app's web version.
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors());
app.use('/public', express.static('public'));
app.get('/public/photos/:id', async (req, res, next) => {
  try {
    const photo = await Photo.findById(req.params.id);
    if (!photo) return res.sendStatus(404);
    // A photo never changes. A new one gets a new address.
    res.set('Cache-Control', 'public, max-age=31536000, immutable').type(photo.type).send(photo.data);
  } catch (e) {
    next(e);
  }
});
app.use(express.json());
app.use(requestLogger);
// Before the rate limiter, so a host can use it as its health check.
app.get('/', (_, res) => res.json({ success: true, message: 'MeatMeets API running' }));
app.use(apiLimiter);
app.use('/api', routes);
app.use(errorHandler);
export default app;

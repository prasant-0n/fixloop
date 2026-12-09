import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getActorContext } from '../auth/auth.middleware.js';
import { validateParams } from '../http/validate.js';
import type { FileStorageService } from './file-storage.service.js';

const fileIdParamSchema = z.object({
  fileId: z.string().uuid(),
});

export function createSingleFileUploadMiddleware(maxBytes: number): RequestHandler {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxBytes,
      files: 1,
    },
  });

  return (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        next(err);
        return;
      }
      next();
    });
  };
}

export function createFilesRouter(
  fileStorageService: FileStorageService,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get(
    '/:fileId',
    authenticate,
    validateParams(fileIdParamSchema),
    async (req: Request, res: Response) => {
      const actor = getActorContext(res);
      const fileId = req.params.fileId as string;
      const result = await fileStorageService.authorizeAndOpenStream(fileId, actor);

      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Length', String(result.byteSize));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${result.originalFilename.replace(/"/g, '')}"`,
      );

      result.stream.pipe(res);
    },
  );

  return router;
}

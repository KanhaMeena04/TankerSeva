import fs from 'node:fs/promises';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { authenticate, type AuthenticatedRequest } from '../../middlewares/auth.js';
import {
  createSignedFileToken,
  saveUploadedFile,
  verifySignedFileToken,
} from '../../services/storage.service.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadRouter = Router();

uploadRouter.post(
  '/',
  authenticate,
  upload.single('file'),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.file) throw new BadRequestError('File is required');
      const folder = typeof req.body?.folder === 'string' ? req.body.folder.replace(/[^a-zA-Z0-9_-]/g, '') : 'documents';
      const stored = await saveUploadedFile(
        req.file.buffer,
        req.file.originalname,
        req.file.mimetype,
        folder
      );
      const isRemoteUrl = /^https?:\/\//i.test(stored.fileKey);
      const signedDownloadPath = isRemoteUrl
        ? stored.fileKey
        : `/api/${env.API_VERSION}/uploads/file/${createSignedFileToken(stored.fileKey)}`;
      sendSuccess(
        res,
        {
          ...stored,
          url: signedDownloadPath,
          signedDownloadPath,
        },
        'File uploaded',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

uploadRouter.post(
  '/base64',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const raw = typeof req.body?.base64 === 'string' ? req.body.base64 : '';
      if (!raw) throw new BadRequestError('Base64 file data is required');
      const match = raw.match(/^data:([^;]+);base64,(.+)$/);
      const mimeType =
        (typeof req.body?.mimeType === 'string' && req.body.mimeType) ||
        match?.[1] ||
        'image/jpeg';
      const base64Body = match?.[2] || raw;
      const buffer = Buffer.from(base64Body, 'base64');
      if (buffer.length === 0) throw new BadRequestError('Invalid base64 file payload');
      if (buffer.length > 5 * 1024 * 1024) {
        throw new BadRequestError('File size exceeds 5MB limit');
      }
      const folder =
        typeof req.body?.folder === 'string'
          ? req.body.folder.replace(/[^a-zA-Z0-9_-]/g, '')
          : 'documents';
      const filename =
        typeof req.body?.filename === 'string' && req.body.filename
          ? req.body.filename
          : `photo-${Date.now()}.jpg`;
      const stored = await saveUploadedFile(buffer, filename, mimeType, folder);
      const isRemoteUrl = /^https?:\/\//i.test(stored.fileKey);
      const signedDownloadPath = isRemoteUrl
        ? stored.fileKey
        : `/api/${env.API_VERSION}/uploads/file/${createSignedFileToken(stored.fileKey)}`;
      sendSuccess(
        res,
        {
          ...stored,
          url: signedDownloadPath,
          signedDownloadPath,
        },
        'File uploaded',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

uploadRouter.get('/file/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const fileKey = verifySignedFileToken(String(req.params.token));
    if (!fileKey) throw new UnauthorizedError('Invalid or expired download link');
    if (/^https?:\/\//i.test(fileKey)) {
      res.redirect(fileKey);
      return;
    }
    const baseDir = path.resolve(env.LOCAL_UPLOAD_DIR);
    const fullPath = path.resolve(baseDir, fileKey);
    if (!fullPath.startsWith(baseDir)) {
      throw new UnauthorizedError('Invalid file path');
    }
    const content = await fs.readFile(fullPath);
    res.send(content);
  } catch (err) {
    next(err);
  }
});

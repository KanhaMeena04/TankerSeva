import type { Request, Response } from 'express';
import type { PaginatedResponse, PaginationMeta, StandardApiResponse } from '@tankerseva/shared-types';

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'OK',
  statusCode = 200
): Response<StandardApiResponse<T>> {
  const correlationId = (res.req as Request & { correlationId?: string }).correlationId;
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    correlationId,
    timestamp: new Date().toISOString(),
  });
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}

export function sendPaginated<T>(
  res: Response,
  items: T[],
  page: number,
  limit: number,
  total: number,
  message = 'OK'
): Response<StandardApiResponse<PaginatedResponse<T>>> {
  return sendSuccess(
    res,
    {
      items,
      meta: buildPaginationMeta(page, limit, total),
    },
    message
  );
}

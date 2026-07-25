import { NextResponse } from 'next/server';

export function authenticateAPI(request) {
  // Check for API Key in headers (x-api-key) or Authorization Bearer token
  const authHeader = request.headers.get('authorization');
  const apiKey = request.headers.get('x-api-key');

  let token = apiKey;
  
  if (!token && authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  // Hardcoded for demonstration. In production, check against DB or env var.
  const VALID_API_KEY = process.env.API_KEY || 'gp_live_a1b2c3d4e5f6g7h8i9j0';

  if (!token || token !== VALID_API_KEY) {
    return false;
  }
  
  return true;
}

export function getPaginationParams(request) {
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page')) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit')) || 20)); // Max 100 per page
  const skip = (page - 1) * limit;
  
  return { page, limit, skip };
}

export function formatPaginatedResponse(data, totalCount, page, limit) {
  return {
    data,
    meta: {
      total: totalCount,
      page,
      limit,
      totalPages: Math.ceil(totalCount / limit),
      hasNextPage: page * limit < totalCount,
      hasPrevPage: page > 1
    }
  };
}

export const transformBigInt = (obj) => {
  return JSON.parse(JSON.stringify(obj, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
  ));
};

import { NextResponse } from 'next/server';

export function authenticateAPI(request) {
  // Check for API Key in headers (x-api-key) or Authorization Bearer token
  const authHeader = request.headers.get('authorization');
  const apiKey = request.headers.get('x-api-key');

  let token = apiKey;
  
  if (!token && authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  // Check against env variable. Reject if API_KEY is missing or invalid.
  const VALID_API_KEY = process.env.API_KEY;

  if (!VALID_API_KEY || !token || token !== VALID_API_KEY) {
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

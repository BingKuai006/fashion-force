// Shared types for Fashion Force API

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

// Request types
export interface ClotheChangeRequest {
  clothImage: string; // base64 or URL
  targetImage: string; // base64 or URL
}

export interface MotionCloneRequest {
  personVideo: string; // base64 or URL
  targetImage: string; // base64 or URL
}

export interface SellingPointsRequest {
  productDescription: string;
  targetAudience?: string;
}

// Response types
export interface ClotheChangeResponse {
  resultImage: string; // base64 or URL
}

export interface MotionCloneResponse {
  resultVideo: string; // URL
}

export interface SellingPointsResponse {
  sellingPoints: string[];
}
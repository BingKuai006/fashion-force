import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === "object") {
    const responseError = (error as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error?.message
    if (responseError) return responseError

    const message = (error as { message?: string }).message
    if (message) return message
  }

  return fallback
}

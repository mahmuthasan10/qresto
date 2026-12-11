import axios from 'axios';

/**
 * API hatalarını tutarlı bir şekilde işler.
 * Axios hata response'undan mesajı veya doğrulama detayını çıkarır, yoksa fallback mesajı döndürür.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Bir hata oluştu'): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data;
        if (data?.details && Array.isArray(data.details) && data.details.length > 0) {
            return data.details[0].message || data.error || fallback;
        }
        return data?.error || data?.message || fallback;
    }
    if (error instanceof Error) {
        return error.message;
    }
    return fallback;
}

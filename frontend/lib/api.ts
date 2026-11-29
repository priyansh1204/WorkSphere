const API_BASE = '/api/v1';

export async function apiRequest<T = any>(
    endpoint: string,
    token?: string,
    options: RequestInit = {}
): Promise<T> {

    const headers = new Headers(options.headers);

    headers.set('Content-Type', 'application/json');

    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
        cache: 'no-store'
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));

        throw new Error(
            error.error || `Request failed: HTTP ${response.status}`
        );
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return response.json();
}

export function login(email: string, password: string) {
    return apiRequest('/login', undefined, {
        method: 'POST',
        body: JSON.stringify({ email, password })
    });
}

export function refreshSession(refresh: string) {
    return apiRequest('/refresh', undefined, {
        method: 'POST',
        body: JSON.stringify({ refresh })
    });
}

export function logout(refresh: string) {
    return apiRequest('/logout', undefined, {
        method: 'POST',
        body: JSON.stringify({ refresh })
    });
}
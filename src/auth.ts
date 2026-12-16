//helper functions to help pages use login tokens 
import { useEffect, useState } from 'react';

const TOKEN_KEY = 'token';
const AUTH_EVENT = 'auth-changed';

export function getToken(): string | null {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
}

function readPayload(token: string): { sub?: string; exp?: number } | null {
    try {
        const part = token.split('.')[1];
        return JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    } catch {
        return null;
    }
}

export function isLoggedIn(): boolean {
    const token = getToken();
    if (!token) return false;
    const payload = readPayload(token);
    if (!payload) return false;
    return typeof payload.exp !== 'number' || payload.exp * 1000 > Date.now();
}

//The logged-in user email, or null
export function getEmail(): string | null {
    const token = getToken();
    return token && isLoggedIn() ? readPayload(token)?.sub ?? null : null;
}

//call this after a successful login or signup
export function saveToken(token: string, remember: boolean): void {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
    window.dispatchEvent(new Event(AUTH_EVENT)); // tells open pages to update
}

export function logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event(AUTH_EVENT));
}

//header to send with requests that need a login
export function authHeaders(): Record<string, string> {
    const token = getToken();
    return token && isLoggedIn() ? { Authorization: `Bearer ${token}` } : {};
}

//page re-renders by itself when someone logs in or out
export function useAuth() {
    const [loggedIn, setLoggedIn] = useState(isLoggedIn);

    useEffect(() => {
        const update = () => setLoggedIn(isLoggedIn());
        window.addEventListener(AUTH_EVENT, update);
        window.addEventListener('storage', update); // login/logout in another tab
        return () => {
            window.removeEventListener(AUTH_EVENT, update);
            window.removeEventListener('storage', update);
        };
    }, []);

    return { loggedIn, email: loggedIn ? getEmail() : null };
}

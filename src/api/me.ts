import { useEffect, useState } from 'react';
import { authHeaders, useAuth } from '../auth';
import { MY_API_URL } from '../config';

export interface LinkedAccount {
    gameName: string;
    tagLine: string;
    region: string;
}

//the Riot account linked to the logged-in user, or null if none yet (GET /me/riot)
export async function getLinkedAccount(): Promise<LinkedAccount | null> {
    const response = await fetch(`${MY_API_URL}/me/riot`, { headers: authHeaders() });
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    }
    return response.json();
}

//links the account
export async function linkAccount(name: string, tag: string): Promise<LinkedAccount> {
    const response = await fetch(`${MY_API_URL}/me/riot`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ name, tag }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not link that account.');
    }
    return data;
}

//loads the linked account once when someone is logged in
export function useLinkedAccount() {
    const { loggedIn } = useAuth();
    const [account, setAccount] = useState<LinkedAccount | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!loggedIn) return;
        let cancelled = false;
        getLinkedAccount()
            .then((result) => {
                if (!cancelled) setAccount(result);
            })
            .catch(() => {
                if (!cancelled) setAccount(null);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [loggedIn]);

    //logged out users never have an account and nothing is loading for them
    return {
        account: loggedIn ? account : null,
        loading: loggedIn && loading,
        setAccount,
    };
}
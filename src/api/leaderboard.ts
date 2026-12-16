import type { LeaderboardEntry } from '../data/leaderboard';

import { MY_API_URL } from '../config';

export interface LeaderboardResponse {
    updatedAt: string | null;   //when the backend last fetched the data from riot
    entries: LeaderboardEntry[];
}

export async function fetchLeaderboard(): Promise<LeaderboardResponse> {
    const response = await fetch(`${MY_API_URL}/leaderboard`);
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    }
    return response.json();
}

export interface LookupResult {
    name: string;
    tag: string;
    region: string;
    ranked: boolean;
    tier: string | null;
    division: string | null;
    lp: number;
    wins: number;
    losses: number;
}

//looks up one player by Riot ID in one region (GET /leaderboard/lookup)
export async function lookupPlayer(region: string, name: string, tag: string): Promise<LookupResult> {
    const params = new URLSearchParams({ region, name, tag });
    const response = await fetch(`${MY_API_URL}/leaderboard/lookup?${params}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not look up that player.');
    }
    return data;
}
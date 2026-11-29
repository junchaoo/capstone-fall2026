import type { ProPlayer } from '../data/proPlayers';

import { MY_API_URL } from '../config';

// Gets every pro player from the FastAPI backend (GET /pros)
export async function fetchPros(): Promise<ProPlayer[]> {
    const response = await fetch(`${MY_API_URL}/pros`);
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}`);
    }
    return response.json();
}
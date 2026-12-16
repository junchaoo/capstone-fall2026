// Types and the region list for the Leaderboard page
export const LB_REGIONS = [
    { code: 'NA', name: 'North America' },
    { code: 'EUW', name: 'Europe West' },
    { code: 'EUNE', name: 'Europe Nordic & East' },
    { code: 'KR', name: 'Korea' },
    { code: 'JP', name: 'Japan' },
    { code: 'BR', name: 'Brazil' },
    { code: 'OCE', name: 'Oceania' },
] as const;

export type RegionCode = (typeof LB_REGIONS)[number]['code'];
export type Tier = 'Challenger' | 'Grandmaster' | 'Master';

export interface LeaderboardEntry {
    id: string;
    name: string;      
    tag: string;       
    region: RegionCode;
    tier: Tier;
    lp: number;
    wins: number;
    losses: number;
}
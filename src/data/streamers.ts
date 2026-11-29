export type StreamerKind = 'creator' | 'official';

export interface Streamer {
    name: string;
    twitch: string;      
    language: string;
    kind: StreamerKind;
    youtube?: string;    
}

export const twitchUrl = (s: Streamer) => `https://www.twitch.tv/${s.twitch}`;

const creator = (name: string, twitch: string, language: string): Streamer => ({
    name,
    twitch,
    language,
    kind: 'creator',
});

const official = (name: string, twitch: string, language: string): Streamer => ({
    name,
    twitch,
    language,
    kind: 'official',
});

export const streamers: Streamer[] = [
    // ---------- Official channels (tournaments and broadcasts) ----------
    official('Riot Games', 'riotgames', 'English'),
    official('LoL Esports', 'lolesports', 'English'),
    official('LEC', 'lec', 'English'),
    official('LoL Worlds', 'lolworldchampionship', 'English'),
    official('LoL Esports Latinoamérica', 'lolesportsla', 'Spanish'),
    official('LoL Esports Taiwan', 'lolesportstw', 'Chinese'),
    official('CBLOL', 'cblol', 'Portuguese'),

    // ---------- English ----------
    creator('Caedrel', 'caedrel', 'English'),
    creator('Tyler1', 'loltyler1', 'English'),
    creator('Doublelift', 'doublelift', 'English'),
    creator('Thebausffs', 'thebausffs', 'English'),
    creator('Gosu', 'gosu', 'English'),
    creator('Scarra', 'scarra', 'English'),
    creator('Dyrus', 'dyrus', 'English'),
    creator('Jankos', 'jankos', 'English'),
    creator('Dantes', 'dantes', 'English'),
    creator('TFBlade', 'tfblade', 'English'),
    creator('lol_nemesis', 'lol_nemesis', 'English'),
    creator('TobiasFate', 'tobiasfate', 'English'),
    creator('midbeast', 'midbeast', 'English'),
    creator('RATIRL', 'ratirl', 'English'),
    creator('Froggen', 'froggen', 'English'),
    creator('Cowsep', 'cowsep', 'English'),
    creator('Aphromoo', 'aphromoo', 'English'),
    creator('Drututt', 'drututt', 'English'),
    creator('KeshaEuw', 'keshaeuw', 'English'),
    creator('agurin', 'agurin', 'English'),
    creator('Tempest', 'tempest', 'English'),
    creator('IWDominate', 'iwdominate', 'English'),
    creator('LilyPichu', 'lilypichu', 'English'),

    // ---------- French ----------
    creator('Kamet0', 'kamet0', 'French'),
    creator('Domingo', 'domingo', 'French'),
    creator('Etoiles', 'etoiles', 'French'),
    creator('Sardoche', 'sardoche', 'French'),
    creator('Skyyart', 'skyyart', 'French'),
    creator('OTP LoL', 'otplol_', 'French'),
    creator('TraYtoN', 'traytonlol', 'French'),

    // ---------- German ----------
    creator('NoWay4u_Sir', 'noway4u_sir', 'German'),
    creator('Vadeal', 'vadeal', 'German'),
    creator('HoneyPuu', 'honeypuu', 'German'),
    creator('Tolkin', 'tolkin', 'German'),
    creator('chefstrobel', 'chefstrobel', 'German'),

    // ---------- Spanish ----------
    creator('ibai', 'ibai', 'Spanish'),
    creator('Nissaxter', 'nissaxter', 'Spanish'),
    creator('Werlyb', 'werlyb', 'Spanish'),
    creator('NanaFumaaa', 'nanafumaaa', 'Spanish'),

    // ---------- Portuguese ----------
    creator('YoDa', 'yoda', 'Portuguese'),
    creator('Baiano', 'baiano', 'Portuguese'),
    creator('hastad', 'hastad', 'Portuguese'),

    // ---------- Japanese ----------
    creator('fps_shaka', 'fps_shaka', 'Japanese'),
    creator('k4sen', 'k4sen', 'Japanese'),
    creator('Jasper7se', 'jasper7se', 'Japanese'),
    creator('Kamito_JP', 'kamito_jp', 'Japanese'),
    creator('yutapongo', 'yutapongo', 'Japanese'),

    // ---------- Other languages ----------
    creator('Nervarien', 'nervarien', 'Polish'),
    creator('ANTILIPSI', 'antilipsi', 'Greek'),
    creator('NeVeR_LosEs', 'never_loses', 'Chinese'),
];
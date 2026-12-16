export type StreamerKind = 'creator' | 'official';

export interface LeagueAccount {
    gameName: string;
    tagLine: string;
    region: string;
}

export interface Streamer {
    name: string;
    twitch: string;      
    language: string;
    kind: StreamerKind;
    youtube?: string;    
    x?: string;
    instagram?: string;
    tiktok?: string;
    website?: string;
    bio?: string;
    leagueAccounts?: LeagueAccount[];
}

export const twitchUrl = (s: Streamer) => `https://www.twitch.tv/${s.twitch}`;

type CreatorExtras = Pick <Streamer ,'youtube' | 'x' | 'instagram' | 'tiktok' | 'website' | 'bio' | 'leagueAccounts'>;

const creator = (
    name: string,
    twitch: string,
    language: string,
    extras: CreatorExtras = {}
): Streamer => ({
    name,
    twitch,
    language,
    kind: 'creator',
    ...extras,
});

const official = (name: string, twitch: string, language: string): Streamer => ({
    name,
    twitch,
    language,
    kind: 'official',
});


const riot = (id: string, region: string): LeagueAccount => {
    const separator = id.lastIndexOf('#');

    return {
        gameName: id.slice(0, separator),
        tagLine: id.slice(separator + 1),
        region,
    };
};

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
    creator('Caedrel', 'caedrel', 'English', {
        youtube: 'https://www.youtube.com/@Caedrel',
        x: 'https://x.com/Caedrel',
        instagram: 'https://www.instagram.com/caedrel/',
        tiktok: 'https://www.tiktok.com/@caedrel',
        bio: 'Former professional League of Legends player and esports caster. Known for competitive analysis, co-streams and esports commentary.',
        leagueAccounts: [
            riot('Caedrel#lol', 'EUW'),
            riot('RATKING#DKSON', 'EUW'),
            riot('SOVEREIGN33#QWE', 'EUW'),
        ],
    }),

    creator('Tyler1', 'loltyler1', 'English', {
        youtube: 'https://www.youtube.com/@TYLER1LOL',
        x: 'https://x.com/loltyler1',
        instagram: 'https://www.instagram.com/tyler1_alpha/',
        bio: 'Popular League of Legends streamer known for high-energy reactions, competitive solo queue and challenging ranked climbs.',
        leagueAccounts: [
            riot('S8 IS SO FUN#NA', 'NA'),
            riot('BUZZLIGHTYEAR99#NA', 'NA'),
            riot('HULKSMASH1337#NA', 'NA'),
            riot('T1 OK GOOD YES#NA', 'NA'),
            riot('MAMMOTHMAN65#NA', 'NA'),
            riot('COOKIEMONSTER123#NA', 'NA'),
            riot('BIG TONKA T#KR', 'KR'),
            riot('FREEDOMFIGHTER28#EUW', 'EUW'),
            riot('SKATERBOY658#ME', 'ME'),
        ],
    }),

    creator('Doublelift', 'doublelift', 'English', {
        youtube: 'https://www.youtube.com/@Doublelift',
        x: 'https://x.com/Doublelift',
        bio: 'Former professional League of Legends ADC and multiple-time LCS champion. Known for competitive analysis and co-streaming.',
        leagueAccounts: [
            riot('Doublelift#NA01', 'NA'),
        ],
    }),

    creator('Thebausffs', 'thebausffs', 'English', {
        youtube: 'https://www.youtube.com/@Thebausffs',
        x: 'https://x.com/thebausffs',
        website: 'https://thebausffs.com/',
        bio: 'Challenger League of Legends player famous for unconventional strategies, Sion gameplay and the Bausen playstyle.',
        leagueAccounts: [
            riot('Thebausffs#COOL', 'EUW'),
        ],
    }),

    creator('Gosu', 'gosu', 'English', {
        youtube: 'https://www.youtube.com/@gosulol',
        x: 'https://x.com/lolgosu',
        bio: 'League of Legends ADC streamer known for high-level gameplay and mechanical skill.',
        leagueAccounts: [
            riot('lol gosu#NA1', 'NA'),
        ],
    }),

    creator('Scarra', 'scarra', 'English', {
        youtube: 'https://www.youtube.com/@scarra',
        x: 'https://x.com/scarra',
        instagram: 'https://www.instagram.com/scarra/',
        bio: 'Former professional League of Legends player and OfflineTV founder. Also known for Teamfight Tactics content.',
        leagueAccounts: [
            riot('scarra#water', 'NA'),
        ],
    }),

    creator('Dyrus', 'dyrus', 'English', {
        youtube: 'https://www.youtube.com/@Dyrus',
        x: 'https://x.com/Dyrus',
        bio: 'Former professional League of Legends top laner and longtime streamer, best known for his time with TSM.',
        leagueAccounts: [
            riot('dyrus#na2', 'NA'),
        ],
    }),

    creator('Jankos', 'jankos', 'English', {
        youtube: 'https://www.youtube.com/@Jankos',
        x: 'https://x.com/G2Jankos',
        bio: 'Professional Polish League of Legends jungler known for his international career, competitive gameplay and entertaining personality.',
        leagueAccounts: [
            riot('G2 Jankos#unc2', 'EUW'),
            riot('KNkBBKlTip8Mcgtb#EUW', 'EUW'),
            riot('Sx9zyyQgA9qLRhdf#EUW', 'EUW'),
            riot('TheJankosEffect#MissQ', 'EUNE'),
            riot('G2 Jankos#KR1', 'KR'),
            riot('Giang Van Cot#KR1', 'KR'),
            riot('Yankos#KR1', 'KR'),
            riot('ULTRAMENTALL69#NA1', 'NA'),
        ],
    }),

    creator('Dantes', 'dantes', 'English', {
        youtube: 'https://www.youtube.com/@Dantes',
        x: 'https://x.com/doaenel',
        instagram: 'https://www.instagram.com/doaenel/',
        bio: 'League of Legends streamer known for aggressive jungle gameplay, high-energy content and ranked challenges.',
        leagueAccounts: [
            riot('Dantes#Laura', 'NA'),
            riot('Dantes#Arise', 'NA'),
            riot('Dantes#Zaahn', 'EUW'),
            riot('tw1tter mirskill#EUW', 'EUW'),
            riot('SLiCEMYTHR0AT#666', 'EUW'),
            riot('Dantes v3#EUW', 'EUW'),
            riot('Conauer#222', 'EUW'),
            riot('saka#3672', 'EUW'),
            riot('Dantes#7049', 'LAS'),
        ],
    }),

    creator('TFBlade', 'tfblade', 'English', {
        youtube: 'https://www.youtube.com/@TFBlade',
        x: 'https://x.com/tfblade',
        bio: 'League of Legends top lane specialist known for high-ranked solo queue challenges across different regions.',
        leagueAccounts: [
            riot('TFBlade#122', 'NA / EUW'),
        ],
    }),

    creator('lol_nemesis', 'lol_nemesis', 'English', {
        youtube: 'https://www.youtube.com/@Nemesis',
        x: 'https://x.com/nemesis_lol',
        bio: 'Former professional mid laner and League of Legends content creator known for detailed gameplay analysis.',
        leagueAccounts: [
            riot('Dzukill#KISS', 'EUW'),
            riot('Mr Ascendant#EUW', 'EUW'),
            riot('the inescapable#RAT', 'EUW'),
            riot('LR Nemesis#LRAT', 'EUW'),
            riot('tehgeokiller#EUW', 'EUW'),
            riot('Gengarnold#KR1', 'KR'),
            riot('Leminem#KR1', 'KR'),
            riot('small champ pool#KR1', 'KR'),
            riot('Arnold Hur#KR1', 'KR'),
        ],
    }),

    creator('TobiasFate', 'tobiasfate', 'English', {
        youtube: 'https://www.youtube.com/@TobiasFate',
        x: 'https://x.com/Tobias_Fate',
        bio: 'League of Legends streamer known for Gangplank gameplay, Bilgewater-themed content and variety gaming.',
        leagueAccounts: [
            riot('Tobias Fate#Fate', 'NA'),
            riot('Tobias Fate#GP1', 'NA'),
        ],
    }),

    creator('midbeast', 'midbeast', 'English', {
        youtube: 'https://www.youtube.com/@Midbeast',
        bio: 'League of Legends content creator known for reviewing high-elo games, analyzing professional players and mid lane gameplay.',
        leagueAccounts: [
            riot('MIDBEAST#LION', 'OCE'),
            riot('Midbeast 4#OC', 'OCE'),
            riot('MidBruvInnit#EUW', 'EUW'),
            riot('Midbeast TnT#EUW', 'EUW'),
            riot('MIDBEASTGO#EUW', 'EUW'),
        ],
    }),

    creator('RATIRL', 'ratirl', 'English', {
        youtube: 'https://www.youtube.com/@RATIRL',
        bio: 'League of Legends streamer known for Twitch gameplay, Twitch-focused content and competitive solo queue.',
        leagueAccounts: [
            riot('Αrt The Clοwn#EUW', 'EUW'),
            riot('TRED31 144A#EUW', 'EUW'),
            riot('Era Istrefi#EUW', 'EUW'),
            riot('DynamiteLarry63#EUW', 'EUW'),
            riot('folwenzzz#9065', 'EUW'),
            riot('Jennifer Holland#EUW11', 'EUW'),
            riot('AT433FS14A#342', 'EUW'),
            riot('Umbreon#135', 'EUW'),
            riot('RatIRL#RAT66', 'EUW'),
            riot('RATIRL#Blood', 'EUNE'),
        ],
    }),

    creator('Froggen', 'froggen', 'English', {
        bio: 'Former professional League of Legends mid laner famous for his Anivia gameplay and competitive career.',
        leagueAccounts: [
            riot('Froggen#EUW', 'EUW'),
            riot('HQIQFOPT#EUW', 'EUW'),
            riot('EHWLWYVA#EUW', 'EUW'),
            riot('Froggen#NA1', 'NA'),
            riot('Froggen lolxD#KR1', 'KR'),
            riot('애니비아 아빠#KR1', 'KR'),
        ],
    }),

    creator('Cowsep', 'cowsep', 'English', {
        youtube: 'https://www.youtube.com/@Cowsep',
        bio: 'League of Legends content creator known for Master Yi gameplay and educational jungle content.',
        leagueAccounts: [
            riot('Cowsep Master#EUW', 'EUW'),
            riot('Cowsep#EUW', 'EUW'),
            riot('Pathtale#EUW', 'EUW'),
        ],
    }),

    creator('Aphromoo', 'aphromoo', 'English', {
        youtube: 'https://www.youtube.com/@Aphromoo',
        x: 'https://x.com/Aphromoo',
        bio: 'Former professional League of Legends support player and longtime LCS competitor.',
        leagueAccounts: [
            riot('aphromoo#NA1', 'NA'),
        ],
    }),

    creator('Drututt', 'drututt', 'English', {
        youtube: 'https://www.youtube.com/@Drututt',
        x: 'https://x.com/Drututt',
        instagram: 'https://www.instagram.com/maksymilianprzychodzien/',
        bio: 'League of Legends top lane streamer known for unconventional picks, high-level gameplay and champion experimentation.',
        leagueAccounts: [
            riot('Drututt#MAKS', 'EUW'),
            riot('Drututt#25557', 'EUW'),
            riot('Drututt#EUW', 'EUW'),
            riot('TwTv Drututt#EUW', 'EUW'),
            riot('Drututt#USA', 'NA'),
            riot('Drututt#EUNE', 'EUNE'),
            riot('drututt EUNE#EUNE', 'EUNE'),
        ],
    }),

    creator('KeshaEuw', 'keshaeuw', 'English', {
        youtube: 'https://www.youtube.com/@KeshaEuw',
        x: 'https://x.com/KeshaEuw',
        instagram: 'https://www.instagram.com/keshaeuwontiktok/',
        tiktok: 'https://www.tiktok.com/@keshaeuw',
        bio: 'League of Legends streamer known for AP Nunu, aggressive jungle gameplay and entertaining ranked content.',
        leagueAccounts: [
            riot('lime bike nunu#4skin', 'EUW'),
            riot('NUNUNUNUNUNUNUNU#UNUNU', 'EUW'),
            riot('human bug#EUW', 'EUW'),
            riot('WillHumpNunu#4skin', 'EUW'),
            riot('KESHAEUW TOILET#EUW', 'EUW'),
            riot('KeshaEUW#6969', 'EUNE'),
        ],
    }),

    creator('agurin', 'agurin', 'English', {
        youtube: 'https://www.youtube.com/@Agurinlol',
        x: 'https://x.com/Agurinlol',
        instagram: 'https://www.instagram.com/agurinlol/',
        website: 'https://agurin.gg/',
        bio: 'High-ranked League of Legends jungle specialist known for educational gameplay and competitive solo queue climbs.',
        leagueAccounts: [
            riot('EMPEROR AGURIN#ROYAL', 'EUW'),
            riot('Bgurin#4000', 'EUW'),
            riot('Wufo#xdd', 'EUW'),
            riot('P0ST LEEMONT#EUW', 'EUW'),
            riot('Agurin#DND', 'EUW'),
            riot('NAgurin#EU1', 'NA'),
        ],
    }),

    creator('Tempest', 'tempest', 'English', {
        leagueAccounts: [
            riot('Tempest#Twtv', 'NA'),
        ],
    }),

    creator('IWDominate', 'iwdominate', 'English', {
        youtube: 'https://www.youtube.com/@IWDominateLoL',
        x: 'https://x.com/IWDominate',
        bio: 'Former professional League of Legends jungler, coach and esports analyst known for co-streams and competitive discussion.',
        leagueAccounts: [
            riot('Iwilldominate#dom', 'NA'),
            riot('TTV IWDominate#NA1', 'NA'),
            riot('Clid on 70 Ping#NA1', 'NA'),
            riot('IWDomínate#EUW', 'EUW'),
            riot('The Fkin Dentist#EUW', 'EUW'),
        ],
    }),

    creator('LilyPichu', 'lilypichu', 'English', {
        youtube: 'https://www.youtube.com/@LilyPichu',
        x: 'https://x.com/LilyPichu',
        instagram: 'https://www.instagram.com/lilypichu/',
        bio: 'Streamer, musician, voice actress and artist known for gaming, music and OfflineTV content.',
        leagueAccounts: [
            riot('LilyPichu#NA1', 'NA'),
            riot('LilyPichu#Lily', 'NA'),
        ],
    }),

    // ---------- French German Spanish ----------

    // ---------- French ----------
    creator('Kamet0', 'kamet0', 'French', {
        leagueAccounts: [
            riot('KAMETO BIG BOSS#SOLOQ', 'EUW'),
            riot('ECAFLIP REKOP#EUW', 'EUW'),
            riot('ZERO ENNEMI#EUW', 'EUW'),
            riot('Yannick Bolasie#EUW', 'EUW'),
        ],
    }),

    creator('Domingo', 'domingo', 'French', {
        youtube: 'https://www.youtube.com/@eldom1ng0',
        x: 'https://x.com/domingotv',
        instagram: 'https://www.instagram.com/pa.domingo/',
        bio: 'French streamer, presenter and content creator known for entertainment, interviews and gaming.',
        leagueAccounts: [
            riot('DominG0D#DOMI', 'EUW'),
        ],
    }),

    creator('Etoiles', 'etoiles', 'French', {
        youtube: 'https://www.youtube.com/@aretoilesmc',
        x: 'https://x.com/AREtoiles',
        instagram: 'https://www.instagram.com/etoilaisse/',
        bio: 'French content creator and streamer known for gaming, entertainment and interactive community events.',
        leagueAccounts: [
            riot('Etoiles#EUW', 'EUW'),
        ],
    }),

    creator('Sardoche', 'sardoche', 'French', {
        youtube: 'https://www.youtube.com/@sardochelol',
        x: 'https://x.com/sardoche_lol',
        instagram: 'https://www.instagram.com/sardocheyeslife/',
        website: 'https://sardoche.tv/',
        bio: 'French streamer and former esports player known for League of Legends, competitive gaming and commentary.',
        leagueAccounts: [
            riot('SARDOCHE#SARDO', 'EUW'),
        ],
    }),

    creator('Skyyart', 'skyyart', 'French', {
        leagueAccounts: [
            riot('Skyyart#2311', 'EUW'),
        ],
    }),

    creator('OTP LoL', 'otplol_', 'French', {
        youtube: 'https://www.youtube.com/@OTP_LoL',
        x: 'https://x.com/OTP_LoL',
        instagram: 'https://www.instagram.com/onetrickprod/',
        tiktok: 'https://www.tiktok.com/@otp_lol',
        bio: 'French League of Legends broadcast and commentary channel covering competitive matches, esports and community events.',
        leagueAccounts: [],
    }),

    creator('TraYtoN', 'traytonlol', 'French', {
        x: 'https://x.com/TraYt0N',
        bio: 'French League of Legends content creator known for gaming commentary and esports coverage.',
        leagueAccounts: [
            riot('TraYtoN#EUW', 'EUW'),
        ],
    }),

    // ---------- German ----------
    creator('NoWay4u_Sir', 'noway4u_sir', 'German', {
        youtube: 'https://www.youtube.com/@Noway4u',
        x: 'https://x.com/noway4u_sir',
        instagram: 'https://www.instagram.com/sir_noway4u/',
        tiktok: 'https://www.tiktok.com/@noway4u',
        bio: 'German League of Legends streamer known for high-elo gameplay, educational content and community streams.',
        leagueAccounts: [
            riot('Noway4u#Sir', 'EUW'),
            riot('noway2u#EUW', 'EUW'),
        ],
    }),

    creator('Vadeal', 'vadeal', 'German', {
        leagueAccounts: [
            riot('il vadeale#EUW', 'EUW'),
        ],
    }),

    creator('HoneyPuu', 'honeypuu', 'German', {
        leagueAccounts: [
            riot('HoneyPuu#EUW', 'EUW'),
        ],
    }),

    creator('Tolkin', 'tolkin', 'German', {
        x: 'https://x.com/TolkinLoL',
        instagram: 'https://www.instagram.com/tolkinlol/',
        bio: 'German League of Legends streamer and former professional top laner known for analysis and educational content.',
        leagueAccounts: [
            riot('Tolkin#EUW', 'EUW'),
            riot('Tollkühn#azb', 'EUW'),
            riot('Augenringe#EUW', 'EUW'),
            riot('Tragödie#azb', 'EUW'),
            riot('Tollkühn#70031', 'EUW'),
            riot('Tollkühn#EUW', 'EUW'),
        ],
    }),

    creator('chefstrobel', 'chefstrobel', 'German', {
        youtube: 'https://www.youtube.com/@chefstrobel',
        x: 'https://x.com/Chefstrobel',
        instagram: 'https://www.instagram.com/chefstrobel/',
        tiktok: 'https://www.tiktok.com/@chefstrobel',
        bio: 'German gaming and entertainment streamer who creates League of Legends and variety content.',
        leagueAccounts: [
            riot('FKS Chefstrobel#6077', 'EUW'),
        ],
    }),

    // ---------- Spanish ----------
    creator('ibai', 'ibai', 'Spanish', {
        youtube: 'https://www.youtube.com/@IbaiLlanos',
        x: 'https://x.com/IbaiLlanos',
        instagram: 'https://www.instagram.com/ibaillanos/',
        tiktok: 'https://www.tiktok.com/@ibaillanos',
        bio: 'Spanish streamer, presenter and content creator known for major live events, esports broadcasts and entertainment.',
        leagueAccounts: [
            riot('Ibai Llanos#69420', 'EUW'),
            riot('IBAI MASON#PSOE', 'EUW'),
            riot('COI Ibai#COI', 'EUW'),
            riot('Ryoma Echizen#16823', 'EUW'),
            riot('prenda lo motore#EUW', 'EUW'),
            riot('clau te adoro#16823', 'EUW'),
        ],
    }),

    creator('Nissaxter', 'nissaxter', 'Spanish', {
        leagueAccounts: [
            riot('Nissaxter#420', 'EUW'),
        ],
    }),

    creator('Werlyb', 'werlyb', 'Spanish', {
        youtube: 'https://www.youtube.com/@Werlyb',
        x: 'https://twitter.com/werlyb',
        instagram: 'https://www.instagram.com/werlyb/',
        tiktok: 'https://www.tiktok.com/@werlyb',
        bio: 'Spanish streamer and former professional League of Legends player known for competitive gameplay and entertainment.',
        leagueAccounts: [
            riot('Werlyb#AST', 'EUW'),
            riot('werlyb main#EUW', 'EUW'),
            riot('El Casanovas#ano', 'EUW'),
            riot('HRTS Werlyb#EUW', 'EUW'),
            riot('Werlyb#LAS', 'LAS'),
        ],
    }),

    creator('NanaFumaaa', 'nanafumaaa', 'Spanish', {
        bio: 'Spanish-language streamer. Public Riot ID not verified.',
        leagueAccounts: [],
    }),


    // ---------- Portuguese Japanese Others ----------

    // ---------- Portuguese ----------
    creator('YoDa', 'yoda', 'Portuguese', {
        leagueAccounts: [
            riot('YoDa#aD0Y', 'BR'),
        ],
    }),

    creator('Baiano', 'baiano', 'Portuguese', {
        youtube: 'https://www.youtube.com/@baianotv1',
        x: 'https://x.com/baianolol1',
        instagram: 'https://www.instagram.com/baianolol/',
        bio: 'Brazilian former professional League of Legends player, streamer and founder of CBOLÃO and Ilha das Lendas.',
        leagueAccounts: [
            riot('Baiano#6677', 'BR'),
            riot('Baiano#World', 'BR'),
            riot('Baiano#0690', 'BR'),
            riot('BAIANO#2025', 'BR'),
        ],
    }),

    creator('hastad', 'hastad', 'Portuguese', {
        x: 'https://x.com/hastadvalorant',
        instagram: 'https://www.instagram.com/hernanklingler/',
        bio: 'Brazilian gaming streamer and content creator known for competitive gaming and League of Legends.',
        leagueAccounts: [
            riot('hastad#AR1', 'BR'),
            riot('Hastad#top1', 'BR'),
            riot('BRX Hastad#BR1', 'BR'),
            riot('Hastad#ADC', 'BR'),
            riot('hastad#2025', 'BR'),
            riot('hastad#BR1', 'BR'),
        ],
    }),

    // ---------- Japanese ----------
    creator('fps_shaka', 'fps_shaka', 'Japanese', {
        leagueAccounts: [
            riot('shakach#JP1', 'JP'),
        ],
    }),

    creator('k4sen', 'k4sen', 'Japanese', {
        youtube: 'https://www.youtube.com/@zzxk4sen',
        x: 'https://x.com/k4sen',
        bio: 'Japanese gaming streamer and content creator known for competitive gaming, entertainment and community events.',
        leagueAccounts: [
            riot('若干ワース#k4sen', 'JP'),
        ],
    }),

    creator('Jasper7se', 'jasper7se', 'Japanese', {
        leagueAccounts: [
            riot('Jasper7se#CR1', 'JP'),
            riot('FA jasper7se#JP1', 'JP'),
        ],
    }),

    creator('Kamito_JP', 'kamito_jp', 'Japanese', {
        youtube: 'https://www.youtube.com/@-kamitochannel-2486',
        x: 'https://x.com/kamito_otaku',
        bio: 'Japanese gaming streamer and virtual content creator known for FPS games and variety gaming.',
        leagueAccounts: [
            riot('Kamito#8595', 'JP'),
            riot('Kamito#JP1', 'JP'),
        ],
    }),

    creator('yutapongo', 'yutapongo', 'Japanese', {
        leagueAccounts: [
            riot('Yutapon#JP1', 'JP'),
            riot('LJL yutapon#JP1', 'JP'),
            riot('yuutapon#JP1', 'JP'),
        ],
    }),

    // ---------- Other languages ----------
    creator('Nervarien', 'nervarien', 'Polish', {
        youtube: 'https://www.youtube.com/@Nervarien',
        instagram: 'https://www.instagram.com/nervarien/',
        bio: 'Polish League of Legends streamer and content creator known for gameplay, analysis and esports coverage.',
        leagueAccounts: [
            riot('NERVARlEN#EUW', 'EUW'),
            riot('Nervarien#jp100', 'EUNE'),
        ],
    }),

    creator('ANTILIPSI', 'antilipsi', 'Greek', {
        instagram: 'https://www.instagram.com/antilipsi/',
        bio: 'Greek gaming streamer and League of Legends content creator.',
        leagueAccounts: [
            riot('ANTILIPSI#3333', 'EUNE'),
            riot('ANTILIPSI#2001', 'EUNE'),
            riot('ANTILIPSI#2004', 'EUNE'),
            riot('ANTILIPSI#EUW', 'EUW'),
        ],
    }),

    creator('NeVeR_LosEs', 'never_loses', 'Chinese', {
        instagram: 'https://www.instagram.com/nln1nl/',
        bio: 'Chinese-language League of Legends streamer and gaming content creator. Public Riot IDs not verified.',
        leagueAccounts: [],
    }),

];
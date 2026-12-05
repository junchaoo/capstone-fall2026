import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, CardActionArea ,Card, Chip, InputAdornment, Tab, Tabs, TextField, Typography, } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SearchIcon from '@mui/icons-material/Search';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { streamers, twitchUrl } from '../data/streamers';
import { Collapse, Stack} from '@mui/material';

const accentColor = '#D9B872';
const navyBg = '#0B0E1A';
const cardBg = '#111729';
const borderColor = 'rgba(255,255,255,0.08)';
const mutedText = '#9aa0b4';


const officialChannels = streamers.filter((s) => s.kind === 'official');
const creators = streamers.filter((s) => s.kind === 'creator');

// How many creators speak each language, biggest group first
const languageCounts = creators.reduce<Record<string, number>>((counts, s) => {
    counts[s.language] = (counts[s.language] ?? 0) + 1;
    return counts;
}, {});
const languageOptions = [
    'All',
    ...Object.keys(languageCounts).sort((a, b) => languageCounts[b] - languageCounts[a] || a.localeCompare(b)),
];

// Text box look (same idea as the login form)
const fieldSx = {
    '& .MuiOutlinedInput-root': {
        backgroundColor: 'rgba(255,255,255,0.04)',
        borderRadius: '6px',
        color: '#fff',
        '& fieldset': { borderColor: 'rgba(255,255,255,0.15)' },
        '&:hover fieldset': { borderColor: accentColor },
        '&.Mui-focused fieldset': { borderColor: accentColor },
    },
    '& input::placeholder': { color: '#7d8397', opacity: 1 },
};

export default function Streamers() {
    const navigate = useNavigate();

    const [channel, setChannel] = useState(officialChannels[0].twitch);
    const [search, setSearch] = useState('');
    const [language, setLanguage] = useState('All');
    const [expandedAccounts, setExpandedAccounts] = useState<Record<string, boolean>>({});

    const selectedChannel = streamers.find((s) => s.twitch === channel) ?? officialChannels[0];

    // Twitch only plays an embed
    const parent = window.location.hostname;
    const embedSrc = `https://player.twitch.tv/?channel=${selectedChannel.twitch}&parent=${parent}&muted=true&autoplay=false`;

    // Search matches the creator's name or Twitch channel name
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return creators.filter((s) => {
            if (language !== 'All' && s.language !== language) return false;
            if (!q) return true;
            return s.name.toLowerCase().includes(q) || s.twitch.toLowerCase().includes(q);
        });
    }, [search, language]);

    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: navyBg, color: '#fff', textAlign: 'left' }}>
            <Box sx={{ maxWidth: 1100, mx: 'auto', px: { xs: 2, md: 5 }, py: 4 }}>
                {/* Back link */}
                <Box
                    onClick={() => navigate('/')}
                    sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 1,
                        cursor: 'pointer',
                        color: '#ccc',
                        mb: 5,
                        transition: 'color 0.2s ease',
                        '&:hover': { color: '#fff' },
                    }}
                >
                    <ArrowBackIcon sx={{ fontSize: 18 }} />
                    <Typography sx={{ fontSize: 14 }}>Back to home</Typography>
                </Box>

                {/* Page heading */}
                <Typography sx={{ color: accentColor, letterSpacing: 3, fontSize: 13, fontWeight: 700, mb: 1 }}>
                    WATCH LEAGUE
                </Typography>
                <Typography sx={{ fontSize: { xs: 34, md: 46 }, fontWeight: 800, lineHeight: 1.1, mb: 1.5 }}>
                    Community
                </Typography>
                <Typography sx={{ color: mutedText, fontSize: 16, mb: 5, maxWidth: 560 }}>
                    Watch official broadcasts live, or find a creator to follow.
                </Typography>

                {/* Live player */}
                <Typography sx={{ color: accentColor, letterSpacing: 2, fontSize: 12, fontWeight: 700, mb: 1.5 }}>
                    NOW WATCHING: {selectedChannel.name.toUpperCase()}
                </Typography>
                <Box sx={{ borderBottom: `1px solid ${borderColor}`, mb: 2 }}>
                    <Tabs
                        value={officialChannels.some((c) => c.twitch === channel) ? channel : false}
                        onChange={(_, value: string) => setChannel(value)}
                        variant="scrollable"
                        scrollButtons="auto"
                        allowScrollButtonsMobile
                        sx={{
                            '& .MuiTabs-indicator': { backgroundColor: accentColor },
                            '& .MuiTab-root': { color: mutedText, fontWeight: 700 },
                            '& .MuiTab-root.Mui-selected': { color: accentColor },
                            '& .MuiTabs-scrollButtons': { color: mutedText },
                        }}
                    >
                        {officialChannels.map((c) => (
                            <Tab key={c.twitch} label={c.name} value={c.twitch} />
                        ))}
                    </Tabs>
                </Box>

                <Box
                    sx={{
                        position: 'relative',
                        width: '100%',
                        aspectRatio: '16 / 9',
                        minHeight: 300,
                        backgroundColor: '#000',
                        border: `1px solid ${borderColor}`,
                        borderRadius: 3,
                        overflow: 'hidden',
                    }}
                >
                    {/* key makes the player reload when you switch channels */}
                    <iframe
                        key={selectedChannel.twitch}
                        src={embedSrc}
                        title={`${selectedChannel.name} on Twitch`}
                        allow="autoplay; fullscreen"
                        allowFullScreen
                        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                    />
                </Box>

                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        mt: 1.5,
                        mb: 7,
                    }}
                >
                    <Typography sx={{ color: mutedText, fontSize: 13, maxWidth: 640 }}>
                        If nothing is live, Twitch shows an offline screen. Tournament days are the best time to check.
                    </Typography>
                    <Button
                        href={twitchUrl(selectedChannel)}
                        target="_blank"
                        rel="noopener noreferrer"
                        endIcon={<OpenInNewIcon fontSize="small" />}
                        sx={{ color: accentColor, fontWeight: 600 }}
                    >
                        Open on Twitch
                    </Button>
                </Box>

                {/* Creators */}
                <Typography sx={{ color: accentColor, letterSpacing: 2, fontSize: 12, fontWeight: 700, mb: 2 }}>
                    CREATORS
                </Typography>

                <TextField
                    placeholder="Search creators"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    fullWidth
                    slotProps={{
                        input: {
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon sx={{ color: mutedText }} />
                                </InputAdornment>
                            ),
                        },
                    }}
                    sx={{ ...fieldSx, mb: 2 }}
                />

                {/* Language*/}
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 3 }}>
                    {languageOptions.map((l) => {
                        const active = language === l;
                        return (
                            <Chip
                                key={l}
                                label={l === 'All' ? `All (${creators.length})` : `${l} (${languageCounts[l]})`}
                                clickable
                                onClick={() => setLanguage(l)}
                                variant={active ? 'filled' : 'outlined'}
                                sx={{
                                    fontWeight: 600,
                                    borderColor,
                                    color: active ? '#1a1408' : '#cfd3e0',
                                    backgroundColor: active ? accentColor : 'transparent',
                                    '&:hover': {
                                        backgroundColor: active ? accentColor : 'rgba(255,255,255,0.06)',
                                    },
                                }}
                            />
                        );
                    })}
                </Box>

                <Typography sx={{ color: mutedText, fontSize: 13, mb: 2 }}>
                    Showing {filtered.length} of {creators.length} creators.
                    Click any creator to watch their stream.
                </Typography>

                {filtered.length > 0 ? (
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                            gap: 3,
                        }}
                    >
                        {filtered.map((s) => (
                        <Card
                            key={s.twitch}
                            sx={{
                                backgroundColor: cardBg,
                                backgroundImage: 'none',
                                color: '#fff',
                                border: `1px solid ${channel === s.twitch ? accentColor : borderColor}`,
                                borderRadius: 3,
                                overflow: 'hidden',
                                transition: 'transform 0.25s ease, border-color 0.25s ease',
                                '&:hover': {
                                    transform: 'translateY(-4px)',
                                    borderColor: accentColor,
                                    boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
                                },
                            }}
                        >
                            {/* Clickable creator profile */}
                            <CardActionArea
                                onClick={() => setChannel(s.twitch)}
                                aria-pressed={channel === s.twitch}
                                sx={{ p: 2.5, color: '#fff', textAlign: 'left' }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                                    <Box
                                        sx={{
                                            width: 52,
                                            height: 52,
                                            borderRadius: '50%',
                                            background: `linear-gradient(135deg, ${accentColor}, #a98b45)`,
                                            color: '#1a1408',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontWeight: 700,
                                            fontSize: 22,
                                            flexShrink: 0,
                                        }}
                                    >
                                        {s.name.charAt(0).toUpperCase()}
                                    </Box>

                                    <Box sx={{ minWidth: 0 }}>
                                        <Typography sx={{ fontSize: 18, fontWeight: 700 }}>
                                            {s.name}
                                        </Typography>
                                        <Typography sx={{ color: mutedText, fontSize: 13 }}>
                                            {s.language}
                                        </Typography>
                                    </Box>
                                </Box>

                                {s.bio && (
                                    <Typography
                                        sx={{
                                            color: '#c0c5d3',
                                            fontSize: 13,
                                            lineHeight: 1.6,
                                            mb: 1,
                                        }}
                                    >
                                        {s.bio}
                                    </Typography>
                                )}

                                
                                {s.leagueAccounts && s.leagueAccounts.length > 0 && (
                                    <Box sx={{ mt: 2, mb: 2 }}>
                                        <Typography
                                            sx={{
                                                color: accentColor,
                                                fontSize: 11,
                                                fontWeight: 700,
                                                letterSpacing: 1.5,
                                                mb: 1,
                                            }}
                                        >
                                            LEAGUE OF LEGENDS ACCOUNTS
                                        </Typography>

                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                            {s.leagueAccounts.slice(0, 2).map((account, index) => (
                                                <Chip
                                                    key={`${account.gameName}-${account.tagLine}-${index}`}
                                                    label={`${account.gameName}#${account.tagLine} · ${account.region}`}
                                                    size="small"
                                                    variant="outlined"
                                                    sx={{
                                                        color: '#fff',
                                                        borderColor: borderColor,
                                                        fontSize: 11,
                                                    }}
                                                />
                                            ))}
                                        </Box>

                                        <Collapse
                                            in={!!expandedAccounts[s.twitch]}
                                            timeout="auto"
                                            unmountOnExit
                                        >
                                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                                                {s.leagueAccounts.slice(2).map((account, index) => (
                                                    <Chip
                                                        key={`${account.gameName}-${account.tagLine}-${index + 2}`}
                                                        label={`${account.gameName}#${account.tagLine} · ${account.region}`}
                                                        size="small"
                                                        variant="outlined"
                                                        sx={{
                                                            color: '#fff',
                                                            borderColor: borderColor,
                                                            fontSize: 11,
                                                        }}
                                                    />
                                                ))}
                                            </Box>
                                        </Collapse>

                                        {s.leagueAccounts.length > 2 && (
                                            <Button
                                                size="small"
                                                onClick={() =>
                                                    setExpandedAccounts(prev => ({
                                                        ...prev,
                                                        [s.twitch]: !prev[s.twitch],
                                                    }))
                                                }
                                                sx={{
                                                    mt: 1,
                                                    color: accentColor,
                                                    textTransform: 'none',
                                                    fontSize: 12,
                                                }}
                                            >
                                                {expandedAccounts[s.twitch]
                                                    ? 'Show less ▲'
                                                    : `Show all ${s.leagueAccounts.length} accounts ▼`}
                                            </Button>
                                        )}
                                    </Box>
                                )}

                                <Typography sx={{ color: accentColor, fontSize: 12, fontWeight: 700 }}>
                                    {channel === s.twitch ? 'CURRENTLY SELECTED' : 'CLICK TO WATCH'}
                                </Typography>
                            </CardActionArea>

                            {/* Social media links */}
                            <Box sx={{ px: 2.5, pb: 2.5 }}>
                                <Typography
                                    sx={{
                                        color: mutedText,
                                        fontSize: 11,
                                        fontWeight: 700,
                                        letterSpacing: 1.5,
                                        mb: 1,
                                    }}
                                >
                                    SOCIAL MEDIA
                                </Typography>

                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    {[
                                        { label: 'Twitch', href: twitchUrl(s) },
                                        { label: 'YouTube', href: s.youtube },
                                        { label: 'X', href: s.x },
                                        { label: 'Instagram', href: s.instagram },
                                        { label: 'TikTok', href: s.tiktok },
                                        { label: 'Website', href: s.website },
                                    ]
                                        .filter((social): social is { label: string; href: string } => Boolean(social.href))
                                        .map((social) => (
                                            <Button
                                                key={social.label}
                                                href={social.href}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                size="small"
                                                sx={{
                                                    color: accentColor,
                                                    backgroundColor: 'rgba(217,184,114,0.12)',
                                                    fontSize: 11,
                                                    fontWeight: 600,
                                                    textTransform: 'none',
                                                    '&:hover': {
                                                        backgroundColor: 'rgba(217,184,114,0.25)',
                                                    },
                                                }}
                                            >
                                                {social.label}
                                            </Button>
                                        ))}
                                </Box>
                            </Box>
                        </Card>
                    ))}
                    </Box>
                ) : (
                    <Box sx={{ textAlign: 'center', py: 10, color: mutedText }}>
                        <Typography sx={{ fontSize: 18, mb: 1 }}>No creators match your search.</Typography>
                        <Typography sx={{ fontSize: 14 }}>Try a different name or language.</Typography>
                    </Box>
                )}
            </Box>
            
        </Box>
    );
}
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Card, Chip, InputAdornment, Tab, Tabs, TextField, Typography, } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SearchIcon from '@mui/icons-material/Search';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { streamers, twitchUrl } from '../data/streamers';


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

    const selectedChannel = officialChannels.find((c) => c.twitch === channel) ?? officialChannels[0];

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
                    Streamers
                </Typography>
                <Typography sx={{ color: mutedText, fontSize: 16, mb: 5, maxWidth: 560 }}>
                    Watch official broadcasts live, or find a creator to follow.
                </Typography>

                {/* Live player */}
                <Typography sx={{ color: accentColor, letterSpacing: 2, fontSize: 12, fontWeight: 700, mb: 1.5 }}>
                    OFFICIAL BROADCASTS
                </Typography>
                <Box sx={{ borderBottom: `1px solid ${borderColor}`, mb: 2 }}>
                    <Tabs
                        value={channel}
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
                    Showing {filtered.length} of {creators.length} creators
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
                                    border: `1px solid ${borderColor}`,
                                    borderRadius: 3,
                                    p: 2.5,
                                    transition: 'transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease',
                                    '&:hover': {
                                        transform: 'translateY(-4px)',
                                        borderColor: accentColor,
                                        boxShadow: '0 12px 30px rgba(0,0,0,0.5)',
                                    },
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
                                    {/* Gold circle with the first letter (placeholder for a profile picture) */}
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
                                        <Typography sx={{ fontSize: 18, fontWeight: 700, wordBreak: 'break-word' }}>
                                            {s.name}
                                        </Typography>
                                        <Typography sx={{ color: mutedText, fontSize: 13 }}>{s.language}</Typography>
                                    </Box>
                                </Box>

                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    <Button
                                        href={twitchUrl(s)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        size="small"
                                        endIcon={<OpenInNewIcon fontSize="small" />}
                                        sx={{
                                            backgroundColor: 'rgba(217,184,114,0.15)',
                                            color: accentColor,
                                            fontWeight: 600,
                                            '&:hover': { backgroundColor: 'rgba(217,184,114,0.25)' },
                                        }}
                                    >
                                        Twitch
                                    </Button>
                                    {s.youtube && (
                                        <Button
                                            href={s.youtube}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            size="small"
                                            endIcon={<OpenInNewIcon fontSize="small" />}
                                            sx={{ color: '#cfd3e0', border: `1px solid ${borderColor}` }}
                                        >
                                            YouTube
                                        </Button>
                                    )}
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
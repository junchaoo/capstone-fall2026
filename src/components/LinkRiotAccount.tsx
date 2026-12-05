import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, TextField, Typography } from '@mui/material';
import { linkAccount } from '../api/me';
import type { LinkedAccount } from '../api/me';

const accentColor = '#D9B872';
const mutedText = '#9aa0b4';

interface Props {
    onLinked: (account: LinkedAccount) => void;
}

//Shown on the profile page the first time someone logs in, until they link a Riot account
export default function LinkRiotAccount({ onLinked }: Props) {
    const [riotId, setRiotId] = useState('');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        const [name = '', tag = ''] = riotId.split('#');
        if (!name.trim() || !tag.trim()) {
            setError('Enter your Riot ID like Name#TAG.');
            return;
        }

        setSaving(true);
        try {
            onLinked(await linkAccount(name, tag));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Could not link that account.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className='profile-panel' style={{ padding: 28, marginTop: 20, marginBottom: 24 }}>
            <Typography sx={{ color: accentColor, letterSpacing: 2, fontSize: 12, fontWeight: 700, mb: 1 }}>
                ONE LAST STEP
            </Typography>
            <Typography sx={{ fontSize: 22, fontWeight: 700, mb: 1 }}>Link your Riot account</Typography>
            <Typography sx={{ color: mutedText, fontSize: 14, mb: 2.5, maxWidth: 520 }}>
                Add your Riot ID so your profile opens as soon as you log in. North America accounts only for now.
            </Typography>

            {error && (
                <Alert severity='error' sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            <form onSubmit={handleSubmit}>
                <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                    <TextField
                        placeholder='Name#NA1'
                        value={riotId}
                        onChange={(e) => setRiotId(e.target.value)}
                        size='small'
                        sx={{
                            flex: 1,
                            minWidth: 220,
                            '& .MuiOutlinedInput-root': {
                                backgroundColor: 'rgba(255,255,255,0.04)',
                                color: '#fff',
                                '& fieldset': { borderColor: 'rgba(255,255,255,0.15)' },
                                '&:hover fieldset': { borderColor: accentColor },
                                '&.Mui-focused fieldset': { borderColor: accentColor },
                            },
                            '& input::placeholder': { color: '#7d8397', opacity: 1 },
                        }}
                    />
                    <Button
                        type='submit'
                        disabled={saving}
                        sx={{
                            backgroundColor: accentColor,
                            color: '#1a1408',
                            fontWeight: 600,
                            px: 3,
                            '&:hover': { backgroundColor: '#C9A75E' },
                        }}
                    >
                        {saving ? <CircularProgress size={20} sx={{ color: '#1a1408' }} /> : 'Link account'}
                    </Button>
                </Box>
            </form>
        </section>
    );
}
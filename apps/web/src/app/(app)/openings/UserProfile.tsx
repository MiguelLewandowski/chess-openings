'use client';

import { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { isStyleArchetype } from '@/lib/archetypes';
import { useI18n } from '@/i18n/client';

export default function UserProfile({ sessionArchetype }: { sessionArchetype?: string | null }) {
    const { t } = useI18n();
    const [archetype, setArchetype] = useState<string | null>(sessionArchetype || null);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setMounted(true);

        if (sessionArchetype) {
            localStorage.setItem('chess_style_archetype', sessionArchetype);
        } else {
            const saved = localStorage.getItem('chess_style_archetype');
            if (saved) setArchetype(saved);
        }
    }, [sessionArchetype]);

    if (!mounted) return null;

    const name = isStyleArchetype(archetype) ? t.profile.archetypes[archetype] : null;

    return (
        <div className="flex items-center gap-3">
            {/* The "descubra seu estilo" prompt pointed at /style-quiz, which is out of the
                TCC1 scope and now 404s. The badge still shows an archetype already saved. */}
            {name && (
                <div className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-accent-soft border border-accent/20 rounded-lg text-accent text-[13px] font-bold">
                    <Sparkles className="w-4 h-4" />
                    {name}
                </div>
            )}
        </div>
    );
}

'use client';

import React, { useState, useEffect } from 'react';
import { useEvent } from '@/context/EventContext';
import { useTheme } from '@/context/ThemeContext';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';

export default function AlbumPage({ params }: { params: { eventId: string, albumId: string } }) {
    const { activeEvent } = useEvent();
    const { applyTheme } = useTheme();
    const router = useRouter();

    // Unwrap params in React 19/Next 15 style if needed, or use directly if standard Next 14
    // Using direct access for now as they are usually available
    const albumId = params.albumId;

    const [accessCode, setAccessCode] = useState('');
    const [isUnlocked, setIsUnlocked] = useState(false);
    const [error, setError] = useState('');

    const activeAlbum = activeEvent?.albums.find(a => a.id === albumId);

    useEffect(() => {
        if (!activeAlbum && activeEvent) {
            // Album not found
            // router.push(`/event/${activeEvent.id}/spot`);
        } else if (activeAlbum && !activeAlbum.accessCode) {
            // No code required
            setIsUnlocked(true);
        }
    }, [activeAlbum, activeEvent, router]);

    const handleUnlock = (e: React.FormEvent) => {
        e.preventDefault();
        if (activeAlbum?.accessCode === accessCode) {
            setIsUnlocked(true);
            setError('');
        } else {
            setError('Invalid Access Code');
        }
    };

    if (!activeEvent || !activeAlbum) {
        return (
            <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--background)] text-[var(--foreground)] font-black uppercase">
                Album not found
            </div>
        );
    }

    if (!isUnlocked) {
        return (
            <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center p-4 font-serif relative overflow-hidden">
                <div className="max-w-md w-full bg-[var(--color-muted)] border-4 border-[var(--color-border)] p-8 shadow-[10px_10px_0px_0px_var(--color-border)] text-center">
                    <h1 className="text-2xl font-black uppercase text-[var(--foreground)] mb-2">
                        🔒 Restricted Album
                    </h1>
                    <p className="text-[var(--color-secondary)] font-bold mb-6">{activeAlbum.name}</p>

                    <form onSubmit={handleUnlock} className="space-y-4">
                        <input
                            type="password"
                            value={accessCode}
                            onChange={(e) => setAccessCode(e.target.value)}
                            placeholder="Enter Access Code"
                            className="w-full border-2 border-[var(--color-border)] p-3 font-bold text-center focus:outline-none"
                        />
                        {error && <p className="text-red-500 font-bold text-xs">{error}</p>}
                        <button className="w-full bg-[var(--color-primary)] text-[var(--foreground)] py-3 font-black uppercase border-2 border-[var(--color-border)] hover:bg-[var(--color-accent)] hover:text-white transition-colors">
                            Unlock
                        </button>
                    </form>
                </div>
            </div>
        );
    }

    // Mock Content for Album
    const mockPhotos = Array.from({ length: 8 }).map((_, i) => `https://picsum.photos/seed/${albumId}${i}/400/400`);

    return (
        <div className="min-h-screen bg-[var(--background)] p-4 font-serif">
            <div className="max-w-7xl mx-auto">
                <div className="flex justify-between items-center mb-8 border-b-4 border-[var(--color-border)] pb-4">
                    <div>
                        <h1 className="text-4xl font-black uppercase text-[var(--foreground)]">{activeAlbum.name}</h1>
                        <p className="text-[var(--color-secondary)] font-bold uppercase tracking-widest text-xs">Private Collection</p>
                    </div>
                    <button
                        onClick={() => router.push(`/event/${activeEvent.id}/spot`)}
                        className="bg-[var(--color-muted)] border-2 border-[var(--color-border)] px-4 py-2 font-bold uppercase text-xs hover:bg-[var(--color-primary)]"
                    >
                        Back to Event
                    </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {mockPhotos.map((photo, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, scale: 0.9 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: i * 0.1 }}
                            className="aspect-square bg-gray-200 border-4 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] overflow-hidden"
                        >
                            <img src={photo} alt="Album Photo" className="w-full h-full object-cover hover:scale-110 transition-transform duration-500" />
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
}

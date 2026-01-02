'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useEvent } from '@/context/EventContext';
import { useTheme } from '@/context/ThemeContext';
import { motion } from 'framer-motion';

export default function EventLoginPage({ params }: { params: { eventId: string } }) {
    const { activeEvent } = useEvent();
    const router = useRouter();
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [accessCode, setAccessCode] = useState('');
    const [error, setError] = useState('');

    // Check if already logged in
    useEffect(() => {
        if (activeEvent) {
            const session = localStorage.getItem(`spotme_guest_${activeEvent.id}`);
            if (session) {
                router.push(`/event/${activeEvent.id}/spot`);
            }
        }
    }, [activeEvent, router]);

    const handleLogin = (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!activeEvent) return;

        // Basic validation
        if (!name.trim()) {
            setError('Please enter your name');
            return;
        }

        // For now, allow any "login" but we could enforce more rules
        // Save session
        const sessionData = {
            name,
            email,
            timestamp: new Date().toISOString()
        };
        localStorage.setItem(`spotme_guest_${activeEvent.id}`, JSON.stringify(sessionData));

        // Redirect to spot page
        router.push(`/event/${activeEvent.id}/spot`);
    };

    if (!activeEvent) return null;

    return (
        <div className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center p-4 font-serif relative overflow-hidden transition-colors duration-300">
            {/* Dynamic Background Pattern */}
            <div className="absolute inset-0 pointer-events-none opacity-20" style={{
                backgroundImage: 'repeating-linear-gradient(45deg, var(--color-secondary) 0, var(--color-secondary) 2px, transparent 0, transparent 50%)',
                backgroundSize: '40px 40px'
            }}></div>

            <main className="flex flex-col items-center gap-6 text-center max-w-md w-full relative z-10 border-4 border-[var(--color-border)] p-8 bg-[var(--color-muted)] shadow-[10px_10px_0px_0px_var(--color-border)]">

                {/* Event Logo or Title */}
                {activeEvent.logoUrl ? (
                    <img src={activeEvent.logoUrl} alt="Event Logo" className="h-20 mb-4 object-contain" />
                ) : (
                    <h1 className="text-4xl font-black tracking-tighter text-[var(--color-secondary)] drop-shadow-[2px_2px_0px_var(--color-border)] uppercase mb-4">
                        {activeEvent.name}
                    </h1>
                )}

                <div className="text-[var(--foreground)] font-bold mb-6">
                    <p className="text-xl uppercase mb-2">Welcome Guest</p>
                    <p className="text-sm opacity-75">Please enter your details to access the gallery.</p>
                </div>

                <form onSubmit={handleLogin} className="w-full space-y-4">
                    {error && (
                        <div className="bg-red-100 border-2 border-red-500 text-red-700 p-2 text-sm font-bold">
                            {error}
                        </div>
                    )}

                    <div>
                        <label className="block text-left text-xs font-black uppercase mb-1 text-[var(--foreground)]">Full Name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full border-2 border-[var(--color-border)] p-3 font-bold focus:shadow-[4px_4px_0px_0px_var(--color-border)] focus:outline-none bg-[var(--background)] text-[var(--foreground)]"
                            placeholder="e.g. Rahul Kumar"
                        />
                    </div>

                    <div>
                        <label className="block text-left text-xs font-black uppercase mb-1 text-[var(--foreground)]">Email (Optional)</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full border-2 border-[var(--color-border)] p-3 font-bold focus:shadow-[4px_4px_0px_0px_var(--color-border)] focus:outline-none bg-[var(--background)] text-[var(--foreground)]"
                            placeholder="e.g. rahul@example.com"
                        />
                    </div>

                    {/* Placeholder for future Access Code if event is private */}
                    {/* 
                    <div>
                         <label className="block text-left text-xs font-black uppercase mb-1 text-[var(--foreground)]">Event Passcode</label>
                        <input ... />
                    </div> 
                    */}

                    <button
                        type="submit"
                        className="w-full py-4 bg-[var(--color-secondary)] text-[var(--color-primary)] font-black uppercase tracking-widest border-2 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)] active:shadow-none active:translate-x-[4px] active:translate-y-[4px] transition-all mt-4"
                    >
                        Enter Event
                    </button>
                </form>

                <div className="mt-8 pt-4 border-t-2 border-[var(--color-border)] w-full">
                    <p className="text-xs font-bold text-[var(--foreground)] uppercase">Powered by Spot Me</p>
                </div>
            </main>
        </div>
    );
}

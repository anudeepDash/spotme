'use client';

import { useEvent } from '@/context/EventContext';
import { useTheme } from '@/context/ThemeContext';
import { useRouter } from 'next/navigation';
import { useEffect, use } from 'react';

export default function EventLayout({
    children,
    params,
}: {
    children: React.ReactNode;
    params: Promise<{ eventId: string }>;
}) {
    // Unwrap params using React.use()
    const resolvedParams = use(params);
    const { events, selectEvent, activeEvent } = useEvent();
    const router = useRouter();

    useEffect(() => {
        if (resolvedParams.eventId && events.length > 0) {
            // Find if event exists
            const eventExists = events.find(e => e.id === resolvedParams.eventId);
            if (eventExists) {
                selectEvent(resolvedParams.eventId);
            } else {
                // Event not found, redirect to home or 404
                // For now, redirect to first event or admin login
                router.push('/');
            }
        }
    }, [resolvedParams.eventId, events, selectEvent, router]);

    // Show loading state while syncing context
    if (!activeEvent || activeEvent.id !== resolvedParams.eventId) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-100">
                <div className="text-xl font-black uppercase animate-pulse">Loading Event...</div>
            </div>
        );
    }

    return (
        <div className="theme-wrapper">
            {children}
        </div>
    );
}

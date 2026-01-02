'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

// Updated Event Type
export type Album = {
    id: string;
    name: string;
    accessCode?: string; // If present, album is private
};

export type Event = {
    id: string;
    name: string;
    description?: string;
    date: string;
    location: string;
    days: string[];
    themeId: string;
    // New Features
    access_code?: string;
    allowImageUpload: boolean;
    sync_folder_path?: string;
    logoUrl?: string;
    albums: Album[];
    // We'll lazy load photos or store them here? 
    // Storing hundreds of photos in context might be heavy. 
    // Better to fetch in component. But user might want "photos" property on Event.
    // For now, let's just use component-level state for photos to avoid prop drilling issues or context bloat.
    // But we need the interface definition for convenience.
};

export type Photo = {
    id: number;
    url: string;
};

type EventContextType = {
    events: Event[];
    activeEvent: Event | null;
    createEvent: (name: string) => void;
    selectEvent: (id: string) => void;
    updateEvent: (id: string, data: Partial<Event>) => void;
    deleteEvent: (id: string) => void;

    // Legacy support helpers (mapping to active event)
    eventName: string;
    setEventName: (name: string) => void;
    eventDate: string;
    setEventDate: (date: string) => void;
    eventLocation: string;
    setEventLocation: (location: string) => void;
    days: string[];
    addDay: (day: string) => void;
    removeDay: (day: string) => void;
    // New Helpers
    createAlbum: (name: string, accessCode?: string) => void;
    deleteAlbum: (albumId: string) => void;
    loading: boolean;
};

const EventContext = createContext<EventContextType | undefined>(undefined);

export function EventProvider({ children }: { children: React.ReactNode }) {
    const [events, setEvents] = useState<Event[]>([]);
    const [activeEventId, setActiveEventId] = useState<string>('');
    const [loading, setLoading] = useState(true);

    // Event Actions
    const createEvent = async (name: string, isAutoCreate = false) => {
        try {
            console.log("Creating event:", name);
            const res = await fetch('/api/python/events/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            });
            console.log("Create event response:", res.status);

            if (res.ok) {
                const newEventBackend = await res.json();
                console.log("New Event Created:", newEventBackend);

                // Merge with frontend defaults
                const newEvent: Event = {
                    ...newEventBackend,
                    location: 'TBD',
                    days: ['Day 1'],
                    themeId: 'retro',
                    allowImageUpload: true,
                    albums: []
                };

                // If auto-creating (initial load), we need to update state carefully
                // If manual, we append
                setEvents(prev => [...prev, newEvent]);
                setActiveEventId(newEvent.id);
                if (!isAutoCreate) {
                    // alert("Event Created!");
                }
                return newEvent;
            } else {
                const errText = await res.text();
                console.error("Create event failed:", errText);
                if (!isAutoCreate) alert("Failed to create event: " + errText);
            }
        } catch (err) {
            console.error("Failed to create event", err);
            if (!isAutoCreate) alert("Connection Error: " + err);
        }
    };

    const fetchEvents = async () => {
        try {
            const res = await fetch('/api/python/events/');
            if (res.ok) {
                const data: Event[] = await res.json();
                const mappedEvents = data.map(e => ({
                    ...e,
                    location: 'TBD',
                    days: ['Day 1'],
                    themeId: 'retro',
                    allowImageUpload: true,
                    albums: []
                }));

                if (mappedEvents.length === 0) {
                    // Auto-create default event
                    await createEvent('My First Event', true);
                } else {
                    setEvents(mappedEvents);
                    const savedActiveId = localStorage.getItem('spotme_active_event_id');
                    if (savedActiveId && mappedEvents.find(e => e.id === savedActiveId)) {
                        setActiveEventId(savedActiveId);
                    } else {
                        setActiveEventId(mappedEvents[0].id);
                    }
                }
            }
        } catch (err) {
            console.error("Failed to fetch events", err);
        } finally {
            setLoading(false);
        }
    };

    // Load from API
    useEffect(() => {
        fetchEvents();
    }, []);

    const selectEvent = (id: string) => {
        if (events.find(e => e.id === id)) {
            setActiveEventId(id);
            localStorage.setItem('spotme_active_event_id', id);
        }
    };

    const updateEvent = async (id: string, data: Partial<Event>) => {
        // Optimistic update
        setEvents(prev => prev.map(e => e.id === id ? { ...e, ...data } : e));

        try {
            await fetch(`/api/python/events/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } catch (err) {
            console.error("Failed to update event", err);
            // specialized handling could revert optimistic update here
        }
    };

    const deleteEvent = async (id: string) => {
        try {
            const res = await fetch(`/api/python/events/${id}`, { method: 'DELETE' });
            if (res.ok) {
                const newEvents = events.filter(e => e.id !== id);
                setEvents(newEvents);
                if (activeEventId === id) {
                    setActiveEventId(newEvents.length > 0 ? newEvents[0].id : '');
                }
                alert("Event Deleted Successfully");
            } else {
                const txt = await res.text();
                alert("Delete Failed Backend: " + txt);
                console.error("Failed to delete event backend", txt);
            }
        } catch (err) {
            alert("Delete Failed Network: " + err);
            console.error("Failed to delete event", err);
        }
    };

    const activeEvent = events.find(e => e.id === activeEventId) || null;

    // Legacy / Helper implementations for easy migration
    const eventName = activeEvent?.name || '';
    const setEventName = (name: string) => activeEvent && updateEvent(activeEvent.id, { name });

    const eventDate = activeEvent?.date || '';
    const setEventDate = (date: string) => activeEvent && updateEvent(activeEvent.id, { date });

    const eventLocation = activeEvent?.location || '';
    const setEventLocation = (location: string) => activeEvent && updateEvent(activeEvent.id, { location });

    const days = activeEvent?.days || [];
    const addDay = (day: string) => {
        if (activeEvent && !activeEvent.days.includes(day)) {
            updateEvent(activeEvent.id, { days: [...activeEvent.days, day] });
        }
    };
    const removeDay = (day: string) => {
        if (activeEvent) {
            updateEvent(activeEvent.id, { days: activeEvent.days.filter(d => d !== day) });
        }
    };

    const createAlbum = (name: string, accessCode?: string) => {
        if (activeEvent) {
            const newAlbum: Album = {
                id: crypto.randomUUID(),
                name,
                accessCode
            };
            updateEvent(activeEvent.id, { albums: [...activeEvent.albums, newAlbum] });
        }
    };

    const deleteAlbum = (albumId: string) => {
        if (activeEvent) {
            updateEvent(activeEvent.id, { albums: activeEvent.albums.filter(a => a.id !== albumId) });
        }
    };

    return (
        <EventContext.Provider value={{
            events,
            activeEvent,
            createEvent,
            selectEvent,
            updateEvent,
            deleteEvent,
            // Exposed helpers
            eventName, setEventName,
            eventDate, setEventDate,
            eventLocation, setEventLocation,
            days, addDay, removeDay,
            createAlbum, deleteAlbum,
            loading
        }}>
            {children}
        </EventContext.Provider>
    );
}

export function useEvent() {
    const context = useContext(EventContext);
    if (context === undefined) {
        throw new Error('useEvent must be used within an EventProvider');
    }
    return context;
}

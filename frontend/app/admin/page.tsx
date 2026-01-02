'use client';

import React, { useState, useEffect } from 'react';
import { useEvent, Event } from '@/context/EventContext';
import { useTheme } from '@/context/ThemeContext';
import { QRCodeCanvas } from 'qrcode.react';
import { motion, AnimatePresence } from 'framer-motion';
import OneDrivePicker from '@/components/OneDrivePicker'; // Import Picker
import UploadZone from '@/components/UploadZone';
import AdminLogin from '@/components/AdminLogin';

export default function AdminDashboard() {
    const {
        events,
        activeEvent,
        createEvent,
        selectEvent,
        updateEvent,
        deleteEvent,
        loading
    } = useEvent();


    // Theme Hook
    const { isDarkMode, toggleTheme } = useTheme();

    // Auth State
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    useEffect(() => {
        if (localStorage.getItem('admin_token')) {
            setIsAuthenticated(true);
        }
    }, []);

    // UI State
    const [syncLoading, setSyncLoading] = useState(false);
    const [creating, setCreating] = useState(false);
    const [syncResult, setSyncResult] = useState<{ message: string, errors: string[] } | null>(null);
    const [folderPath, setFolderPath] = useState('');

    // OneDrive State
    const [msToken, setMsToken] = useState<string | null>(null);
    const [showPicker, setShowPicker] = useState(false);

    // Upload & Dedupe State
    const [uploading, setUploading] = useState(false);
    const [scanning, setScanning] = useState(false);
    const [duplicates, setDuplicates] = useState<{ hash: string, photos: any[] }[]>([]);

    // UI Logic
    const [activeTab, setActiveTab] = useState<'gallery' | 'visitors' | 'upload' | 'dedupe'>('gallery');
    const [visitors, setVisitors] = useState<any[]>([]);


    useEffect(() => {
        if (activeEvent && activeTab === 'visitors') {
            fetchVisitors(activeEvent.id);
        }
    }, [activeEvent, activeTab]);

    const fetchVisitors = async (eventId: string) => {
        try {
            const res = await fetch(`/api/python/events/${eventId}/visitors`);
            if (res.ok) {
                const data = await res.json();
                setVisitors(data);
            }
        } catch (err) {
            console.error("Failed to fetch visitors", err);
        }
    };

    // OneDrive Auth Handler
    const handleOneDriveLogin = async () => {
        try {
            const res = await fetch('/api/python/auth/onedrive/url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ redirect_uri: window.location.origin + '/admin' })
            });
            const data = await res.json();

            // Store PKCE verifier
            if (data.verifier) {
                try {
                    sessionStorage.setItem('onedrive_verifier', data.verifier);
                } catch (e) { console.error("Session Storage failed", e); }
            }

            // Redirect full page
            alert("Redirecting to Microsoft Login...");
            window.location.href = data.url;

        } catch (err) {
            alert("Failed to start login");
        }
    };

    // Check for Auth Code on Mount
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code && !msToken) {
            // Exchange code
            alert("Callback received! Exchanging token...");
            exchangeCode(code);
        }
    }, []);

    const exchangeCode = async (code: string) => {
        try {
            const verifier = sessionStorage.getItem('onedrive_verifier');
            const res = await fetch('/api/python/auth/onedrive/exchange', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code,
                    redirect_uri: window.location.origin + '/admin',
                    code_verifier: verifier
                })
            });
            const data = await res.json();
            alert("Token Exchange Result: " + JSON.stringify(data));
            if (data.access_token) {
                setMsToken(data.access_token);
                // Clear URL
                window.history.replaceState({}, '', '/admin');
                alert("Connected to OneDrive!");
            }
        } catch (err) {
            console.error("Auth failed", err);
            alert("Auth Failed: " + JSON.stringify(err));
        }
    };

    const handleCloudSync = async (folderId: string) => {
        if (!activeEvent || !msToken) return;
        setSyncLoading(true);
        setShowPicker(false);
        try {
            const res = await fetch('/api/python/cloud/onedrive/sync', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_token: msToken,
                    folder_id: folderId,
                    event_id: activeEvent.id
                })
            });
            const data = await res.json();
            setSyncResult({ message: `Synced ${data.synced} photos`, errors: data.errors });
            fetchPhotos();
        } catch (err) {
            setSyncResult({ message: "Sync Error", errors: ["Check console"] });
        } finally {
            setSyncLoading(false);
        }
    };

    // Handlers (existing)

    // Handlers
    const handleUpload = async (files: File[]) => {
        if (!activeEvent) return;
        setUploading(true);
        const formData = new FormData();
        files.forEach(f => formData.append('files', f));

        try {
            const res = await fetch(`/api/python/events/${activeEvent.id}/upload`, {
                method: 'POST',
                body: formData
            });
            const data = await res.json();
            if (res.ok) {
                setRecentUploads(data.paths || []);
                alert(`Successfully uploaded ${files.length} photos!`);
                fetchPhotos(); // Refresh photos
            } else {
                alert('Upload failed: ' + (data.detail || 'Unknown error'));
            }
        } catch (err) {
            console.error(err);
            alert('Upload error');
        } finally {
            setUploading(false);
        }
    };

    const handleScanDuplicates = async () => {
        if (!activeEvent) return;
        setScanning(true);
        try {
            const res = await fetch(`/api/python/events/${activeEvent.id}/scan-duplicates`, { method: 'POST' });
            const data = await res.json();
            setDuplicates(data.duplicate_groups);
            if (data.duplicate_groups.length === 0) {
                alert("No duplicates found! 🎉");
            }
        } catch (err) {
            alert("Scan failed");
        } finally {
            setScanning(false);
        }
    };

    const handleDedupeResolve = async (group: any, keepId: number) => {
        // Delete all others in group
        const toDelete = group.photos.filter((p: any) => p.id !== keepId).map((p: any) => p.id);
        if (toDelete.length === 0) return;

        try {
            await fetch('/api/python/photos/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(toDelete),
            });
            // Update local state
            setDuplicates(prev => prev.filter(g => g.hash !== group.hash));
            fetchPhotos();
        } catch (err) {
            alert("Failed to delete duplicates");
        }
    }

    const handleResolveAllDuplicates = async () => {
        if (duplicates.length === 0) return;
        if (!confirm(`Auto-resolve ${duplicates.length} groups? This will keep the 1st photo in each group and DELETE the rest.`)) return;

        let allToDelete: number[] = [];
        duplicates.forEach((group: any) => {
            // Keep ID is group.photos[0].id
            const keepId = group.photos[0].id;
            const groupToDelete = group.photos.filter((p: any) => p.id !== keepId).map((p: any) => p.id);
            allToDelete = [...allToDelete, ...groupToDelete];
        });

        if (allToDelete.length === 0) return;

        try {
            await fetch('/api/python/photos/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(allToDelete),
            });
            setDuplicates([]);
            fetchPhotos();
            alert(`Resolved! Deleted ${allToDelete.length} duplicates.`);
        } catch (err) {
            alert("Failed to resolve all duplicates");
        }
    };

    useEffect(() => {
        if (activeEvent?.sync_folder_path) {
            setFolderPath(activeEvent.sync_folder_path);
        } else {
            setFolderPath('');
        }
    }, [activeEvent]);

    const handleSync = async () => {
        if (!activeEvent || !folderPath) return;
        setSyncLoading(true);
        setSyncResult(null);

        try {
            await updateEvent(activeEvent.id, { sync_folder_path: folderPath });
            const res = await fetch(`/api/python/events/${activeEvent.id}/sync`, { method: 'POST' });
            const data = await res.json();
            if (res.ok) {
                setSyncResult({ message: data.message, errors: data.errors });
            } else {
                setSyncResult({ message: "Sync Failed", errors: [data.detail || "Unknown error"] });
            }
        } catch (err: any) {
            console.error("Sync error:", err);
            setSyncResult({ message: "Sync Error", errors: [err.message || "Network request failed"] });
        } finally {
            setSyncLoading(false);
        }
    };

    const [photos, setPhotos] = useState<any[]>([]);
    const [recentUploads, setRecentUploads] = useState<string[]>([]);
    const [cloudPaths, setCloudPaths] = useState<any[]>([]);
    const [selectedPhotoIds, setSelectedPhotoIds] = useState<Set<number>>(new Set());

    useEffect(() => {
        if (activeEvent?.id) { fetchPhotos(); }
        fetchCloudPaths();
    }, [activeEvent?.id]);

    const fetchPhotos = async () => {
        if (!activeEvent?.id) return;
        try {
            const res = await fetch(`/api/python/events/${activeEvent.id}/photos`);
            if (res.ok) setPhotos(await res.json());
        } catch (e) { console.error(e); }
    };

    const fetchCloudPaths = async () => {
        try {
            const res = await fetch(`/api/python/system/cloud-paths`);
            if (res.ok) setCloudPaths(await res.json());
        } catch (e) { console.error(e); }
    }

    const deletePhoto = async (photoId: number) => {
        if (!confirm("Are you sure?")) return;
        try {
            await fetch(`/api/python/photos/${photoId}`, { method: 'DELETE' });
            setPhotos(prev => prev.filter(p => p.id !== photoId));
        } catch (e) { alert("Failed to delete"); }
    };

    const togglePhotoSelect = (id: number) => {
        const newSet = new Set(selectedPhotoIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedPhotoIds(newSet);
    };

    const handleSelectAll = () => {
        if (selectedPhotoIds.size === photos.length) {
            setSelectedPhotoIds(new Set());
        } else {
            setSelectedPhotoIds(new Set(photos.map(p => p.id)));
        }
    };

    const handleDeleteSelected = async () => {
        if (selectedPhotoIds.size === 0) return;
        if (!confirm(`Delete ${selectedPhotoIds.size} selected photos?`)) return;
        try {
            await fetch('/api/python/photos/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Array.from(selectedPhotoIds)),
            });
            setPhotos(prev => prev.filter(p => !selectedPhotoIds.has(p.id)));
            setSelectedPhotoIds(new Set());
        } catch (e) { alert("Failed to delete selected photos"); }
    };

    const handleDeleteAll = async () => {
        if (!activeEvent || photos.length === 0) return;
        if (!confirm('WARNING: Delete ALL photos in this event?')) return;
        try {
            await fetch(`/api/python/events/${activeEvent.id}/photos`, { method: 'DELETE' });
            setPhotos([]);
            setSelectedPhotoIds(new Set());
        } catch (e) { alert("Failed to delete all photos"); }
    };

    if (!isAuthenticated) {
        return <AdminLogin onLogin={() => setIsAuthenticated(true)} />;
    }

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-[var(--background)]">
                <div className="text-2xl font-black uppercase animate-pulse">Loading SpotMe...</div>
            </div>
        );
    }

    if (!activeEvent) {
        return (
            <div className="flex h-screen items-center justify-center bg-[var(--background)]">
                <div className="text-center">
                    <h2 className="text-2xl font-black uppercase mb-4">No Events Found</h2>
                    <button
                        onClick={async () => {
                            setCreating(true);
                            await createEvent("My First Event");
                            setCreating(false);
                        }}
                        disabled={creating}
                        className="px-6 py-3 bg-[var(--color-primary)] font-black uppercase border-2 border-black disabled:opacity-50"
                    >
                        {creating ? "Creating..." : "Create Event"}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[var(--background)] font-[Inter,sans-serif] text-[var(--foreground)] flex flex-col relative transition-colors duration-300">

            {/* Background Texture & Gradients */}
            <div className="absolute inset-0 z-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(var(--color-border) 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>

            {/* Header */}
            <header className="bg-[var(--background)]/80 backdrop-blur-md border-b-4 border-[var(--color-border)] sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-[var(--color-primary)] border-2 border-[var(--color-border)] flex items-center justify-center text-[var(--foreground)] font-black text-xl shadow-[2px_2px_0px_0px_var(--color-border)]">S</div>
                        <h1 className="text-xl font-black tracking-tight text-[var(--foreground)] uppercase">SpotMe <span className="text-[var(--color-secondary)] font-bold text-sm border-l-2 border-[var(--color-border)] pl-2 ml-1">Admin</span></h1>
                    </div>

                    <div className="flex items-center gap-3">
                        <a
                            href="/"
                            className="flex items-center justify-center w-10 h-10 bg-[var(--color-muted)] border-2 border-[var(--color-border)] text-[var(--foreground)] font-bold shadow-[2px_2px_0px_0px_var(--color-border)] hover:bg-[var(--color-secondary)] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
                            title="Back to Landing Page"
                        >
                            🏠
                        </a>
                        {activeEvent && (
                            <button
                                onClick={() => {
                                    if (confirm('DANGER: Delete this event and ALL data? This cannot be undone!')) {
                                        deleteEvent(activeEvent.id);
                                    }
                                }}
                                className="p-2 bg-red-600 text-white font-black text-xs uppercase border-2 border-black hover:bg-red-700 shadow-[2px_2px_0px_0px_black]"
                            >
                                Delete Event
                            </button>
                        )}
                        <button
                            onClick={toggleTheme}
                            className="p-2 rounded-none border-2 border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--foreground)] hover:bg-[var(--color-secondary)] hover:text-[var(--color-primary)] transition shadow-[2px_2px_0px_0px_var(--color-border)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                            title="Toggle Theme"
                        >
                            {isDarkMode ? '☀️' : '🌙'}
                        </button>

                        <a
                            href="/spot-me"
                            target="_blank"
                            className="bg-[var(--color-primary)] border-2 border-[var(--color-border)] hover:bg-[var(--color-secondary)] text-[var(--foreground)] hover:text-[var(--color-primary)] px-4 py-2 text-sm font-bold flex items-center gap-2 transition shadow-[4px_4px_0px_0px_var(--color-border)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)]"
                        >
                            🚀 Open Spot Me
                        </a>

                        <div className="h-6 w-0.5 bg-[var(--color-border)] mx-2"></div>

                        <select
                            value={activeEvent.id}
                            onChange={(e) => selectEvent(e.target.value)}
                            className="bg-[var(--background)] border-2 border-[var(--color-border)] text-sm font-bold text-[var(--foreground)] outline-none cursor-pointer py-1 px-2 shadow-[2px_2px_0px_0px_var(--color-border)]"
                        >
                            {events.map(e => <option key={e.id} value={e.id} className="font-bold">{e.name}</option>)}
                        </select>
                        <button
                            onClick={() => { const n = prompt("New Event Name"); if (n) createEvent(n); }}
                            className="w-8 h-8 flex items-center justify-center border-2 border-[var(--color-border)] bg-[var(--foreground)] text-[var(--background)] hover:bg-[var(--color-secondary)] hover:text-[var(--color-primary)] transition shadow-[2px_2px_0px_0px_var(--color-border)] font-bold"
                        >+</button>
                    </div>
                </div>
            </header>

            {showPicker && msToken && (
                <OneDrivePicker
                    accessToken={msToken}
                    onSelect={(id, name) => { setFolderPath(id); setShowPicker(false); alert(`Selected Cloud Folder: ${name}`); }}
                    onClose={() => setShowPicker(false)}
                />
            )}

            <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-8 z-10">

                {/* Stats */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-[var(--background)] p-6 border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)]">
                        <span className="text-xs font-black uppercase text-[var(--color-secondary)] tracking-wider">Total Photos</span>
                        <div className="flex items-baseline gap-2 mt-2">
                            <span className="text-4xl font-black text-[var(--foreground)]">{photos.length}</span>
                        </div>
                    </div>
                    <div className="bg-[var(--background)] p-6 border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)]">
                        <span className="text-xs font-black uppercase text-[var(--color-secondary)] tracking-wider">Storage</span>
                        <div className="mt-2">
                            <span className="text-4xl font-black text-[var(--foreground)]">{(photos.length * 2.5).toFixed(1)} <span className="text-xl text-[var(--color-muted)] font-bold">MB</span></span>
                        </div>
                    </div>
                    <div className="bg-[var(--background)] p-6 border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] relative overflow-hidden">
                        <span className="text-xs font-black uppercase text-[var(--color-secondary)] tracking-wider">System</span>
                        <span className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2 mt-2">
                            <span className="w-3 h-3 border-2 border-black bg-green-500 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]"></span> Online
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

                    {/* Settings Column */}
                    <div className="space-y-6">
                        {/* Event Config */}
                        <div className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] overflow-hidden">
                            <div className="p-4 border-b-4 border-[var(--color-border)] bg-[var(--color-muted)]">
                                <h3 className="font-black text-sm uppercase tracking-widest text-[var(--foreground)]">Event Settings</h3>
                            </div>
                            <div className="p-5 space-y-4">
                                <div>
                                    <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Event Name</label>
                                    <input
                                        className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-2.5 text-sm font-bold text-[var(--foreground)] focus:ring-0 focus:border-[var(--color-accent)] focus:shadow-[4px_4px_0px_0px_var(--color-accent)] outline-none transition-all"
                                        value={activeEvent.name}
                                        onChange={(e) => updateEvent(activeEvent.id, { name: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Description</label>
                                    <textarea
                                        className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-2.5 text-sm font-bold text-[var(--foreground)] focus:ring-0 focus:border-[var(--color-accent)] focus:shadow-[4px_4px_0px_0px_var(--color-accent)] outline-none resize-none h-20 transition-all"
                                        placeholder="Add a description..."
                                        value={activeEvent.description || ''}
                                        onChange={(e) => updateEvent(activeEvent.id, { description: e.target.value })}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Date</label>
                                        <input
                                            className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-2.5 text-sm font-bold text-[var(--foreground)] focus:ring-0 focus:border-[var(--color-accent)] focus:shadow-[4px_4px_0px_0px_var(--color-accent)] outline-none transition-all"
                                            value={activeEvent.date || ''}
                                            onChange={(e) => updateEvent(activeEvent.id, { date: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Location</label>
                                        <input
                                            className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-2.5 text-sm font-bold text-[var(--foreground)] focus:ring-0 focus:border-[var(--color-accent)] focus:shadow-[4px_4px_0px_0px_var(--color-accent)] outline-none transition-all"
                                            value={activeEvent.location || ''}
                                            onChange={(e) => updateEvent(activeEvent.id, { location: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Access Code</label>
                                    <div className="flex gap-2">
                                        <input
                                            className="w-full bg-[var(--color-muted)] border-2 border-[var(--color-border)] p-2.5 text-sm font-black text-[var(--foreground)] tracking-widest outline-none opacity-70 cursor-not-allowed font-mono"
                                            value={activeEvent.access_code || '---'}
                                            readOnly
                                            title="Use this code to access the event photos"
                                        />
                                        <button
                                            onClick={() => navigator.clipboard.writeText(activeEvent.access_code || '')}
                                            className="px-3 bg-[var(--color-primary)] border-2 border-[var(--color-border)] font-bold text-xs hover:bg-[var(--color-secondary)] hover:text-[var(--color-primary)] shadow-[2px_2px_0px_0px_var(--color-border)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
                                        >
                                            COPY
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Sync Config */}
                        <div className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] overflow-hidden relative">
                            <div className="h-2 bg-[var(--color-accent)] border-b-4 border-[var(--color-border)]"></div>
                            <div className="p-5">
                                <h3 className="font-black text-lg text-[var(--foreground)] mb-4 uppercase">Cloud Sync</h3>

                                {/* OneDrive Integration Disabled Temporarily
                                {cloudPaths.length > 0 && (
                                    <div className="mb-4">
                                        <p className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-2">Auto-Detected</p>
                                        <div className="flex flex-wrap gap-2">
                                            {cloudPaths.map((p: any) => (
                                                <button key={p.path} onClick={() => setFolderPath(p.path)} className="flex items-center gap-2 bg-[var(--color-muted)] border-2 border-[var(--color-border)] px-3 py-2 text-xs font-bold text-[var(--foreground)] hover:bg-[var(--color-accent)] hover:text-white transition shadow-[2px_2px_0px_0px_var(--color-border)]">
                                                    <span>{p.type === 'onedrive' ? '☁️' : '📁'}</span> {p.name}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                */}

                                {/* OneDrive UI Hidden
                                <div className="mb-4">
                                    <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">OneDrive Integration</label>
                                    {!msToken ? (
                                        <button
                                            onClick={handleOneDriveLogin}
                                            className="w-full py-2 bg-[#0078D4] text-white border-2 border-black font-bold uppercase text-xs shadow-[2px_2px_0px_0px_black] hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none"
                                        >
                                            Connect Microsoft Account
                                        </button>
                                    ) : (
                                        <div className="flex gap-2">
                                            <div className="flex-1 bg-green-100 border-2 border-green-600 p-2 text-xs font-bold text-green-800 flex items-center justify-center">
                                                ✅ Connected
                                            </div>
                                            <button
                                                onClick={() => setShowPicker(true)}
                                                className="flex-1 bg-[var(--background)] border-2 border-[var(--color-border)] text-xs font-bold uppercase hover:bg-[var(--color-secondary)]"
                                            >
                                                Select Folder
                                            </button>
                                        </div>
                                    )}
                                </div>
                                */}

                                <div className="mb-4">
                                    <label className="text-[10px] uppercase font-black text-[var(--color-secondary)] mb-1 block">Local Folder Path</label>
                                    <input
                                        className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-3 text-xs font-mono text-[var(--foreground)] focus:ring-0 focus:border-[var(--color-accent)] focus:shadow-[4px_4px_0px_0px_var(--color-accent)] outline-none transition-all"
                                        placeholder="C:\Path\To\Photos OR Remote-ID"
                                        value={folderPath}
                                        onChange={(e) => setFolderPath(e.target.value)}
                                    />
                                </div>

                                <button
                                    onClick={() => msToken && !folderPath.includes(':') && !folderPath.startsWith('/') ? handleCloudSync(folderPath) : handleSync()}
                                    disabled={syncLoading}
                                    className={`w-full py-3 font-black text-sm text-[var(--foreground)] border-2 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] transition-all uppercase tracking-wider ${syncLoading ? 'bg-gray-400 cursor-not-allowed' : 'bg-[var(--color-primary)] hover:bg-[var(--color-secondary)] hover:text-[var(--color-primary)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)]'}`}
                                >
                                    {syncLoading ? 'Syncing...' : (msToken && folderPath.length > 20 && !folderPath.includes('\\') ? 'Start Remote Sync' : 'Start Local Sync')}
                                </button>

                                {syncResult && (
                                    <div className={`mt-4 p-3 border-2 text-xs font-bold ${syncResult.errors.length ? 'bg-red-100 border-red-500 text-red-700' : 'bg-green-100 border-green-500 text-green-700'} shadow-[4px_4px_0px_0px_rgba(0,0,0,0.2)]`}>
                                        <p className="uppercase">{syncResult.message}</p>
                                        {syncResult.errors.map((e, i) => <p key={i} className="mt-1 opacity-75">{e}</p>)}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Gallery / Upload / Dedupe Column */}
                    <div className="lg:col-span-2">
                        <div className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] overflow-hidden min-h-[600px] flex flex-col">

                            {/* Tabs */}
                            <div className="flex border-b-4 border-[var(--color-border)] bg-[var(--color-muted)]">
                                <button
                                    onClick={() => setActiveTab('gallery')}
                                    className={`flex-1 py-3 font-black text-xs uppercase tracking-widest ${activeTab === 'gallery' ? 'bg-[var(--background)] border-r-4 border-[var(--color-border)]' : 'text-[var(--color-secondary)] hover:bg-white/50 border-r-4 border-transparent'}`}
                                >
                                    Gallery ({photos.length})
                                </button>
                                <button
                                    onClick={() => setActiveTab('visitors')}
                                    className={`flex-1 py-3 font-black text-xs uppercase tracking-widest ${activeTab === 'visitors' ? 'bg-[var(--background)] border-x-4 border-[var(--color-border)]' : 'text-[var(--color-secondary)] hover:bg-white/50 border-x-4 border-transparent'}`}
                                >
                                    Visitors
                                </button>
                                <button
                                    onClick={() => setActiveTab('upload')}
                                    className={`flex-1 py-3 font-black text-xs uppercase tracking-widest ${activeTab === 'upload' ? 'bg-[var(--background)] border-x-4 border-[var(--color-border)]' : 'text-[var(--color-secondary)] hover:bg-white/50 border-x-4 border-transparent'}`}
                                >
                                    Upload
                                </button>
                                <button
                                    onClick={() => setActiveTab('dedupe')}
                                    className={`flex-1 py-3 font-black text-xs uppercase tracking-widest ${activeTab === 'dedupe' ? 'bg-[var(--background)] border-l-4 border-[var(--color-border)]' : 'text-[var(--color-secondary)] hover:bg-white/50 border-l-4 border-transparent'}`}
                                >
                                    Dedupe ({duplicates.length})
                                </button>
                            </div>

                            {/* Gallery Header */}
                            {activeTab === 'gallery' && (
                                <div className="p-4 border-b-4 border-[var(--color-border)] flex justify-between items-center bg-[var(--color-muted)] sticky top-0 z-10">
                                    <div>
                                        <h3 className="font-black text-lg text-[var(--foreground)] uppercase">Manage Photos</h3>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={fetchPhotos} className="text-xs font-black px-3 py-1.5 bg-[var(--background)] border-2 border-[var(--color-border)] text-[var(--foreground)] hover:bg-[var(--color-accent)] hover:text-white transition shadow-[2px_2px_0px_0px_var(--color-border)] uppercase">Refresh</button>
                                    </div>
                                </div>
                            )}

                            {/* Upload Zone */}
                            {activeTab === 'upload' && (
                                <div className="p-4 bg-[var(--color-muted)] border-b-4 border-[var(--color-border)]">
                                    <h3 className="font-black text-lg text-[var(--foreground)] uppercase mb-4">Upload Photos</h3>
                                    <UploadZone onUpload={handleUpload} isUploading={uploading} />

                                    {recentUploads.length > 0 && (
                                        <div className="mt-8 pt-8 border-t-4 border-[var(--color-border)]">
                                            <h4 className="font-black uppercase mb-4 text-[var(--color-secondary)]">Recently Uploaded ({recentUploads.length})</h4>
                                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                                                {recentUploads.map((path, idx) => (
                                                    <div key={idx} className="aspect-square bg-white border-2 border-black overflow-hidden shadow-[2px_2px_0px_0px_black]">
                                                        {/* Ensure path is correct relative URL. Backend returns relative path 'uploads/...' */}
                                                        {/* We might need to prefix '/' if not present */}
                                                        <img src={`/${path}`} className="w-full h-full object-cover" />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Duplicates View */}
                            {activeTab === 'dedupe' && (
                                <div className="p-4">
                                    <div className="flex justify-between items-center mb-4">
                                        <h4 className="font-black uppercase">Found {duplicates.length} sets of duplicates</h4>
                                        <div className="flex gap-2">
                                            {duplicates.length > 0 && (
                                                <button onClick={handleResolveAllDuplicates} className="text-xs font-black px-3 py-1.5 bg-red-600 text-white border-2 border-black shadow-[2px_2px_0px_0px_black] uppercase hover:bg-red-700">
                                                    Resolve All (Keep 1st)
                                                </button>
                                            )}
                                            <button onClick={handleScanDuplicates} disabled={scanning} className="text-xs font-black px-3 py-1.5 bg-yellow-400 text-black border-2 border-black shadow-[2px_2px_0px_0px_black] uppercase animate-pulse">
                                                {scanning ? 'Scanning...' : 'Re-Scan'}
                                            </button>
                                        </div>
                                    </div>

                                    {duplicates.length > 0 ? (
                                        <div className="flex flex-col gap-4">
                                            {duplicates.map((group, i) => (
                                                <div key={i} className="border-2 border-yellow-600 p-2 bg-white">
                                                    <div className="flex gap-1 mb-2 overflow-x-auto">
                                                        {group.photos.map((p: any) => (
                                                            <img key={p.id} src={p.url} className="w-16 h-16 object-cover border border-black" />
                                                        ))}
                                                    </div>
                                                    <button
                                                        onClick={() => deletePhoto(group.photos[0].id)}
                                                        className="w-full bg-red-500 text-white text-xs font-bold py-1"
                                                    >
                                                        Keep 1 & Delete Rest
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-10 opacity-50 font-bold uppercase">No duplicates found.</div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'visitors' && (
                                <div className="p-6 bg-[var(--background)]/50 min-h-[400px]">
                                    <div className="bg-white border-4 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)]">
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left">
                                                <thead className="bg-[var(--color-muted)] border-b-4 border-[var(--color-border)]">
                                                    <tr>
                                                        <th className="p-4 font-black uppercase text-xs">Profile</th>
                                                        <th className="p-4 font-black uppercase text-xs">Name</th>
                                                        <th className="p-4 font-black uppercase text-xs">Contact</th>
                                                        <th className="p-4 font-black uppercase text-xs">Last Seen</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {visitors.length === 0 && (
                                                        <tr>
                                                            <td colSpan={4} className="p-8 text-center text-gray-500 font-bold uppercase text-xs">No visitors yet</td>
                                                        </tr>
                                                    )}
                                                    {visitors.map((v: any) => (
                                                        <tr key={v.id} className="border-b-2 border-gray-100 hover:bg-yellow-50">
                                                            <td className="p-3">
                                                                <div className="w-10 h-10 rounded-full border-2 border-black overflow-hidden bg-gray-200">
                                                                    {v.profile_pic ? (
                                                                        <img src={v.profile_pic} className="w-full h-full object-cover" />
                                                                    ) : (
                                                                        <div className="w-full h-full flex items-center justify-center text-xs font-bold text-gray-400">?</div>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="p-3 font-bold text-sm">{v.name}</td>
                                                            <td className="p-3 font-mono text-xs text-gray-600">
                                                                {v.phone || v.email || '-'}
                                                            </td>
                                                            <td className="p-3 font-mono text-xs text-gray-500">
                                                                {new Date(v.last_visit).toLocaleString()}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'gallery' && (
                                // ... existing gallery code ...
                                <div className="p-4 bg-[var(--background)]/50 flex-1 relative">
                                    {photos.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center h-full text-[var(--color-secondary)] py-20">
                                            <span className="text-4xl mb-2">📸</span>
                                            <p className="font-bold uppercase tracking-widest">No photos yet</p>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="mb-4 flex justify-end">
                                                <button
                                                    onClick={handleDeleteAll}
                                                    className="bg-red-600 text-white text-xs font-black uppercase px-4 py-2 border-2 border-black shadow-[2px_2px_0px_0px_black] hover:bg-red-700"
                                                >
                                                    Delete All Photos
                                                </button>
                                            </div>
                                            <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
                                                {photos.map(p => (
                                                    <div
                                                        key={p.id}
                                                        className={`break-inside-avoid relative group border-4 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] bg-[var(--background)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)] transition-all cursor-pointer ${selectedPhotoIds.has(p.id) ? 'ring-4 ring-[var(--color-secondary)]' : ''}`}
                                                        onClick={() => togglePhotoSelect(p.id)}
                                                    >
                                                        <img src={p.url} className={`w-full h-auto ${selectedPhotoIds.has(p.id) ? 'opacity-60' : ''}`} loading="lazy" />

                                                        {/* Selection Checkbox */}
                                                        <div className={`absolute top-2 left-2 w-6 h-6 border-4 border-black flex items-center justify-center transition-all ${selectedPhotoIds.has(p.id) ? 'bg-[var(--color-secondary)]' : 'bg-white'}`}>
                                                            {selectedPhotoIds.has(p.id) && <div className="w-2 h-2 bg-black" />}
                                                        </div>

                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); deletePhoto(p.id); }}
                                                            className="absolute top-2 right-2 bg-red-500 text-white border-2 border-black w-6 h-6 flex items-center justify-center opacity-0 group-hover:opacity-100 transition font-bold text-xs shadow-[2px_2px_0px_0px_#000000] hover:scale-110"
                                                        >✕</button>
                                                    </div>
                                                ))}
                                            </div>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                </div>
            </main>
        </div>
    );
}

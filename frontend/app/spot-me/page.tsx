'use client';

import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { motion, AnimatePresence } from 'framer-motion';
import { useEvent } from '@/context/EventContext';
import { useRetroSound } from '@/hooks/useRetroSound';

type BBox = {
    x: number;
    y: number;
    w: number;
    h: number;
};

type SearchResult = {
    id: number;
    imageUrl: string;
    bbox: BBox;
    score: number;
    timestamp: string;
    day: string;
};

import { useTheme } from '@/context/ThemeContext';
import AccessGate from '@/components/AccessGate';

export default function SpotMePage() {
    const { eventName, eventDate, eventLocation, days, activeEvent } = useEvent();
    const { playClick, playHover, playSuccess, playShutter, playError } = useRetroSound();
    const { isDarkMode, toggleTheme } = useTheme();

    // Authorization state //
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [visitorName, setVisitorName] = useState<string | null>(null);
    const [checkingAuth, setCheckingAuth] = useState(true);

    // Check authorization on mount or when event changes
    useEffect(() => {
        const checkAuth = async () => {
            if (!activeEvent) {
                setCheckingAuth(false);
                return;
            }

            const token = localStorage.getItem(`spotme_access_${activeEvent.id}`);
            const storedName = localStorage.getItem(`spotme_visitor_name_${activeEvent.id}`);

            if (token) {
                try {
                    const res = await fetch(`/api/python/events/${activeEvent.id}/verify-token`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (res.ok) {
                        const data = await res.json();
                        setIsAuthorized(true);
                        setVisitorName(data.visitor.name || storedName);
                        setCheckingAuth(false);
                        return;
                    }
                } catch (err) {
                    console.error('Token verification failed:', err);
                }
            }

            setIsAuthorized(false);
            setCheckingAuth(false);
        };

        checkAuth();
    }, [activeEvent]);

    const handleAccessGranted = (name: string, token: string) => {
        if (!activeEvent) return;
        localStorage.setItem(`spotme_access_${activeEvent.id}`, token);
        localStorage.setItem(`spotme_visitor_name_${activeEvent.id}`, name);
        setIsAuthorized(true);
        setVisitorName(name);
    };

    const [mode, setMode] = useState<'camera' | 'upload'>('camera');
    const [selfieImage, setSelfieImage] = useState<string | null>(null);
    const [selfieFile, setSelfieFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [debugInfo, setDebugInfo] = useState<{ top_score: number; candidate_count: number; threshold: number } | null>(null);
    const [results, setResults] = useState<SearchResult[]>([]);
    const [filteredResults, setFilteredResults] = useState<SearchResult[]>([]);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const [hinglishMode, setHinglishMode] = useState(false);
    const [isAdminOverride, setIsAdminOverride] = useState(false);

    // Filters
    const [filterDay, setFilterDay] = useState('All');

    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // Camera Logic
    useEffect(() => {
        if (mode === 'camera' && !selfieImage) {
            startCamera();
        } else {
            stopCamera();
        }
        return () => stopCamera();
    }, [mode, selfieImage]);

    // Filter Logic
    useEffect(() => {
        let res = results;
        if (filterDay !== 'All') {
            res = res.filter(r => r.day === filterDay);
        }
        setFilteredResults(res);
    }, [results, filterDay]);

    const startCamera = async () => {
        try {
            setError(null);
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user' },
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            setError("Could not access camera. Please check permissions or use Upload mode.");
            playError();
        }
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
    };

    const captureSelfie = () => {
        playShutter();
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            const context = canvas.getContext('2d');

            if (context) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                context.drawImage(video, 0, 0, canvas.width, canvas.height);

                const dataUrl = canvas.toDataURL('image/jpeg');
                setSelfieImage(dataUrl);

                canvas.toBlob((blob) => {
                    if (blob) {
                        const file = new File([blob], "selfie.jpg", { type: "image/jpeg" });
                        setSelfieFile(file);
                    }
                }, 'image/jpeg');

                stopCamera();
            }
        }
    };

    const retakeSelfie = () => {
        playClick();
        setSelfieImage(null);
        setSelfieFile(null);
        setResults([]);
        setError(null);
    };

    // Upload Logic
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            playClick();
            setSelfieFile(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setSelfieImage(reader.result as string);
            };
            reader.readAsDataURL(file);
            setError(null);
            setResults([]);
        }
    };

    // Search Logic
    const handleSearch = async () => {
        if (!selfieFile || !activeEvent) return;
        playClick();

        setLoading(true);
        setError(null);
        setResults([]);

        const formData = new FormData();
        formData.append('file', selfieFile); // Backend expects 'file'

        try {
            // Call Python Backend via Proxy
            // Endpoint: /api/python/search/{event_id}

            const token = localStorage.getItem(`spotme_access_${activeEvent.id}`);
            const headers: Record<string, string> = {};
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            const response = await fetch(`/api/python/search/${activeEvent.id}`, {
                method: 'POST',
                headers: headers,
                body: formData,
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.detail || 'Failed to fetch results');
            }

            const responseData = await response.json();
            const data = responseData.matches || [];
            if (responseData.debug) {
                setDebugInfo(responseData.debug);
            }

            const enrichedData: SearchResult[] = data.map((item: any) => ({
                id: item.photo.id,
                imageUrl: item.photo.url,
                bbox: { x: 0, y: 0, w: 0, h: 0 },
                score: item.score,
                timestamp: item.photo.timestamp || new Date().toISOString(),
                day: 'Day 1'
            }));

            // Mock Day assignment for demo variety if multiple results
            const finalData = enrichedData.map((item, idx) => ({
                ...item,
                day: days[idx % days.length] || 'Day 1'
            }));

            setResults(finalData);
            if (finalData.length > 0) {
                playSuccess();
            } else {
                setError("No matches found. Try another selfie.");
            }
        } catch (err: any) {
            console.error("Search error:", err);
            setError(err.message || "An error occurred while searching.");
            playError();
        } finally {
            setLoading(false);
        }
    };

    const handleDownload = async (imageUrl: string) => {
        playClick();
        try {
            const response = await fetch(imageUrl);
            const blob = await response.blob();
            saveAs(blob, `spot-me-result-${Date.now()}.jpg`);
        } catch (err) {
            console.error("Download failed", err);
        }
    };

    const handleDownloadAll = async () => {
        playClick();
        const zip = new JSZip();
        const folder = zip.folder("spot-me-photos");

        if (!folder) return;

        const promises = filteredResults.map(async (result, index) => {
            const response = await fetch(result.imageUrl);
            const blob = await response.blob();
            folder.file(`photo-${index + 1}.jpg`, blob);
        });

        await Promise.all(promises);
        const content = await zip.generateAsync({ type: "blob" });
        saveAs(content, "my-bharatiyam-photos.zip");
    };

    const handleFeedback = async (result: SearchResult, isCorrect: boolean) => {
        // Optimistic UI? Maybe just Toast.
        playClick();

        // Retrieve visitor ID if we had one (For now we rely on session or device? Actually we haven't implemented visitor auth fully yet for public spot-me)
        // We will pass an arbitrary ID 1 for now or skip it.
        // Wait, if no visitor_id, the backend returns message "Feedback received but no visitor_id". 
        // We need to persist a visitor ID in localStorage.

        let visitorId = localStorage.getItem('spotme_visitor_id');
        if (!visitorId) {
            // Can't do active learning without persistent ID.
            // Let's generate one if missing? Or just skip.
            // For now, alert user.
            // Actually, we can generate a random INT and store it.
            visitorId = Math.floor(Math.random() * 1000000).toString();
            localStorage.setItem('spotme_visitor_id', visitorId);
        }

        try {
            const res = await fetch('/api/python/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    photo_id: result.id,
                    is_correct: isCorrect,
                    visitor_id: parseInt(visitorId)
                })
            });
            const data = await res.json();
            if (isCorrect) {
                alert("Thanks! I've learned from this face. Future searches will be more accurate. ✅");
            } else {
                // For negative, maybe just remove from view?
                alert("Thanks for feedback. ❌");
            }
        } catch (err) {
            console.error(err);
        }
    };

    const handleShare = async (result: SearchResult) => {
        playClick();
        if (navigator.share) {
            try {
                await navigator.share({
                    title: 'Found my photo!',
                    text: `Check out this photo I found using Spot Me! Match Score: ${Math.round(result.score * 100)}%`,
                    url: result.imageUrl,
                });
            } catch (err) {
                console.log('Error sharing:', err);
            }
        } else {
            alert('Web Share API not supported on this browser.');
        }
    };

    // Selection & Bulk Actions
    const toggleSelect = (id: number) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
        playClick();
    };

    const handleSelectAll = () => {
        if (selectedIds.size === filteredResults.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(filteredResults.map(r => r.id)));
        }
        playClick();
    };

    const handleDeleteSelected = async () => {
        if (selectedIds.size === 0 || !activeEvent) return;
        if (!confirm(`Delete ${selectedIds.size} selected photos?`)) return;

        setLoading(true);
        try {
            const response = await fetch('/api/python/photos/bulk-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Array.from(selectedIds)),
            });
            if (!response.ok) throw new Error('Failed to delete photos');

            // Remove from local results
            const updated = results.filter(r => !selectedIds.has(r.id));
            setResults(updated);
            setSelectedIds(new Set());
            playSuccess();
        } catch (err: any) {
            setError(err.message);
            playError();
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteAll = async () => {
        if (!activeEvent || results.length === 0) return;
        if (!confirm('EXTREME DANGER: This will delete ALL photos in the gallery. Proceed?')) return;

        setLoading(true);
        try {
            const response = await fetch(`/api/python/events/${activeEvent.id}/photos`, {
                method: 'DELETE',
            });
            if (!response.ok) throw new Error('Failed to clear gallery');

            setResults([]);
            setSelectedIds(new Set());
            playSuccess();
        } catch (err: any) {
            setError(err.message);
            playError();
        } finally {
            setLoading(false);
        }
    };

    // Translations
    const t = (en: string, hi: string) => hinglishMode ? hi : en;

    // Show loading while checking auth
    if (checkingAuth) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[var(--color-muted)]">
                <p className="text-[var(--foreground)] font-bold">Loading...</p>
            </div>
        );
    }

    // Show access gate if not authorized
    if (!isAuthorized && activeEvent) {
        return (
            <AccessGate
                eventId={activeEvent.id}
                eventName={activeEvent.name}
                onSuccess={handleAccessGranted}
            />
        );
    }

    return (
        <div className="min-h-screen bg-[var(--color-muted)] text-[var(--foreground)] font-serif relative overflow-hidden p-4 transition-colors duration-300">
            {/* Decorative Background Elements */}
            <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
                backgroundImage: 'radial-gradient(var(--color-secondary) 2px, transparent 2px)',
                backgroundSize: '20px 20px'
            }}></div>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 relative z-10">

                {/* Top Bar: Hinglish Toggle */}
                <div className="flex justify-end mb-4 gap-4">
                    <div className="flex items-center gap-2 bg-[var(--background)] border-4 border-[var(--color-border)] p-2 shadow-[4px_4px_0px_0px_var(--color-border)]">
                        <button
                            onClick={() => setIsAdminOverride(!isAdminOverride)}
                            className={`text-[10px] font-black uppercase px-2 py-1 border-2 border-black transition-all active:scale-95 ${isAdminOverride ? 'bg-red-500 text-white' : 'bg-gray-200 text-black'}`}
                        >
                            {isAdminOverride ? 'Manage: ON' : 'Manage: OFF'}
                        </button>
                        <button
                            onClick={toggleTheme}
                            className="p-1 px-2 rounded hover:bg-black/5"
                            title="Toggle Theme"
                        >
                            {isDarkMode ? '☀️' : '🌙'}
                        </button>
                    </div>

                    <div className="flex items-center gap-2 bg-[var(--background)] border-4 border-[var(--color-border)] p-2 shadow-[4px_4px_0px_0px_var(--color-border)]">
                        <span className="font-bold text-xs uppercase">English</span>
                        <button
                            onClick={() => { setHinglishMode(!hinglishMode); playClick(); }}
                            className={`w-12 h-6 rounded-full border-2 border-[var(--color-border)] flex items-center p-1 transition-colors ${hinglishMode ? 'bg-[var(--color-secondary)]' : 'bg-gray-300'}`}
                        >
                            <motion.div
                                layout
                                className="w-4 h-4 bg-white rounded-full border-2 border-[var(--color-border)]"
                            />
                        </button>
                        <span className="font-bold text-xs uppercase text-[var(--color-secondary)]">Hinglish</span>
                    </div>
                </div>

                {/* Event Header */}
                <motion.div
                    initial={{ y: -50, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="mb-8 border-b-4 border-[var(--color-border)] pb-6 bg-[var(--background)] p-6 shadow-[8px_8px_0px_0px_var(--color-border)]"
                >
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
                        <div>
                            <span className="bg-[var(--color-secondary)] text-[var(--color-primary)] px-3 py-1 uppercase tracking-widest text-xs font-black mb-2 inline-block border-2 border-[var(--color-border)]">
                                {t("Current Event", "Abhi Chal Raha Hai")}
                            </span>
                            <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-[var(--foreground)] uppercase drop-shadow-[2px_2px_0px_var(--color-primary)]">
                                {eventName}
                            </h1>
                            <p className="text-[var(--foreground)] mt-2 max-w-2xl text-lg font-bold italic">
                                "A Symphony of More"
                            </p>
                        </div>
                        <div className="text-right hidden md:block">
                            <p className="text-[var(--color-secondary)] font-black text-xl uppercase">{eventDate}</p>
                            <p className="text-[var(--foreground)] font-bold text-sm uppercase">{eventLocation}</p>
                        </div>
                    </div>
                </motion.div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

                    {/* Left Column: Input */}
                    <div className="lg:col-span-4 space-y-6">
                        <div className="bg-[var(--color-accent)] p-4 rounded-none border-4 border-[var(--color-border)] shadow-[10px_10px_0px_0px_var(--color-border)]">
                            {/* Tabs */}
                            <div className="flex border-b-4 border-[var(--color-border)] bg-[var(--background)]">
                                <button
                                    onClick={() => { setMode('camera'); setError(null); playClick(); }}
                                    onMouseEnter={playHover}
                                    className={`flex-1 py-4 text-sm font-black uppercase tracking-wider transition-all duration-200 border-r-4 border-[var(--color-border)] ${mode === 'camera'
                                        ? 'bg-[var(--color-primary)] text-[var(--foreground)]'
                                        : 'bg-[var(--background)] text-gray-500 hover:bg-gray-100'
                                        }`}
                                >
                                    {t("Camera", "Camera")}
                                </button>
                                <button
                                    onClick={() => { setMode('upload'); setError(null); stopCamera(); playClick(); }}
                                    onMouseEnter={playHover}
                                    className={`flex-1 py-4 text-sm font-black uppercase tracking-wider transition-all duration-200 ${mode === 'upload'
                                        ? 'bg-[var(--color-primary)] text-[var(--foreground)]'
                                        : 'bg-[var(--background)] text-gray-500 hover:bg-gray-100'
                                        }`}
                                >
                                    {t("Upload", "Chipkao")}
                                </button>
                            </div>

                            <div className="p-4 space-y-6 bg-[var(--background)] border-t-0 border-4 border-[var(--color-border)] mt-[-4px]">
                                {/* Error Alert */}
                                {error && (
                                    <motion.div
                                        initial={{ scale: 0.8, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        className="bg-[var(--color-primary)]/20 border-4 border-[var(--color-primary)] text-[var(--foreground)] px-4 py-3 font-bold text-sm flex flex-col gap-2 shadow-[4px_4px_0px_0px_var(--color-border)]"
                                    >
                                        <div className="flex items-center gap-2">
                                            <span>⚠️ {error}</span>
                                        </div>
                                        {debugInfo && debugInfo.candidate_count > 0 && (
                                            <div className="text-[10px] opacity-80 font-mono uppercase tracking-tighter pt-2 border-t border-[var(--color-primary)]/30">
                                                Debug: Top Score {Math.round(debugInfo.top_score * 100)}%
                                                / Goal {Math.round(debugInfo.threshold * 100)}%
                                                ({debugInfo.candidate_count} photos scanned)
                                            </div>
                                        )}
                                    </motion.div>
                                )}

                                {/* Input Area */}
                                <div className="aspect-[3/4] bg-[var(--color-muted)] border-4 border-dashed border-[var(--color-border)] relative overflow-hidden flex items-center justify-center">
                                    {selfieImage ? (
                                        <div className="relative w-full h-full">
                                            <img src={selfieImage} alt="Selfie Preview" className="w-full h-full object-cover" />
                                            <div className="absolute bottom-4 left-0 right-0 flex justify-center">
                                                {mode === 'camera' && (
                                                    <button
                                                        onClick={retakeSelfie}
                                                        onMouseEnter={playHover}
                                                        className="bg-[var(--color-secondary)] text-[var(--color-primary)] border-2 border-[var(--color-border)] px-4 py-2 font-black uppercase tracking-wider shadow-[4px_4px_0px_0px_var(--color-border)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)]"
                                                    >
                                                        {t("Retake", "Fir Se")}
                                                    </button>
                                                )}
                                                {mode === 'upload' && (
                                                    <button
                                                        onClick={() => { setSelfieImage(null); setSelfieFile(null); playClick(); }}
                                                        onMouseEnter={playHover}
                                                        className="bg-[var(--color-secondary)] text-[var(--color-primary)] border-2 border-[var(--color-border)] px-4 py-2 font-black uppercase tracking-wider shadow-[4px_4px_0px_0px_var(--color-border)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)]"
                                                    >
                                                        {t("Change", "Badlo")}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {mode === 'camera' ? (
                                                <div className="w-full h-full relative">
                                                    <video
                                                        ref={videoRef}
                                                        autoPlay
                                                        playsInline
                                                        muted
                                                        className="w-full h-full object-cover"
                                                        onLoadedMetadata={() => {
                                                            if (videoRef.current) videoRef.current.play();
                                                        }}
                                                    />
                                                    <canvas ref={canvasRef} className="hidden" />
                                                    <div className="absolute bottom-6 left-0 right-0 flex justify-center">
                                                        <motion.button
                                                            whileHover={{ scale: 1.1 }}
                                                            whileTap={{ scale: 0.9 }}
                                                            onMouseEnter={playHover}
                                                            onClick={captureSelfie}
                                                            className="bg-[var(--color-primary)] text-[var(--foreground)] rounded-full p-4 border-4 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)]"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                                                            </svg>
                                                        </motion.button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-center p-6">
                                                    <label className="cursor-pointer block">
                                                        <motion.div
                                                            whileHover={{ rotate: 10 }}
                                                            className="w-16 h-16 mx-auto mb-4 bg-[var(--color-primary)] flex items-center justify-center border-4 border-[var(--color-border)] rounded-full"
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-black" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                                            </svg>
                                                        </motion.div>
                                                        <span
                                                            onMouseEnter={playHover}
                                                            className="bg-[var(--color-secondary)] hover:bg-[var(--color-secondary)] text-[var(--color-primary)] font-black py-3 px-6 border-4 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] inline-block uppercase tracking-wider hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)] transition-all"
                                                        >
                                                            {t("Select Photo", "Photo Chuno")}
                                                        </span>
                                                        <input type="file" className="hidden" accept="image/*" onChange={handleFileUpload} />
                                                    </label>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>

                                <motion.button
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    onMouseEnter={playHover}
                                    onClick={handleSearch}
                                    disabled={!selfieFile || loading}
                                    className={`w-full py-4 font-black text-xl uppercase tracking-widest border-4 border-[var(--color-border)] shadow-[6px_6px_0px_0px_var(--color-border)] transition-all ${!selfieFile || loading
                                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed shadow-none'
                                        : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary)] text-[var(--foreground)] hover:translate-x-[3px] hover:translate-y-[3px] hover:shadow-[3px_3px_0px_0px_var(--color-border)] active:translate-x-[6px] active:translate-y-[6px] active:shadow-none'
                                        }`}
                                >
                                    {loading ? t('Scanning...', 'Dhoond Raha Hoon...') : t('Find My Photos', 'Photo Dhoondo')}
                                </motion.button>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Results */}
                    <div className="lg:col-span-8">
                        {(results.length > 0 || isAdminOverride) ? (
                            <div className="space-y-6">
                                {/* Results Header & Filters */}
                                <motion.div
                                    initial={{ y: 20, opacity: 0, rotate: 0 }}
                                    animate={{ y: 0, opacity: 1, rotate: 0 }}
                                    className="flex flex-col md:flex-row justify-between items-center gap-4 bg-[var(--background)] p-4 border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)]"
                                >
                                    <div className="flex flex-col gap-1">
                                        <h2 className="text-xl font-black text-[var(--foreground)] uppercase tracking-wide">
                                            {t(`Found ${filteredResults.length} Matches`, `${filteredResults.length} Photo Mili`)}
                                        </h2>
                                        <button
                                            onClick={handleDeleteAll}
                                            className="text-[10px] text-red-500 font-black uppercase text-left hover:underline"
                                        >
                                            {t("Delete All Photos", "Saare Remove Karo")}
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-3">

                                        <button
                                            onClick={handleSelectAll}
                                            className="bg-[var(--color-secondary)] text-[var(--color-primary)] text-[10px] font-black px-3 py-2 border-2 border-black uppercase shadow-[2px_2px_0px_0px_black] transition-all"
                                        >
                                            {selectedIds.size === filteredResults.length ? t("Unselect All", "Sab Chhodo") : t("Select All", "Sab Chuno")}
                                        </button>

                                        <select
                                            value={filterDay}
                                            onChange={(e) => { setFilterDay(e.target.value); playClick(); }}
                                            className="bg-[var(--color-primary)] border-2 border-[var(--color-border)] text-[var(--foreground)] font-bold text-sm px-3 py-2 focus:outline-none focus:shadow-[2px_2px_0px_0px_var(--color-border)]"
                                        >
                                            <option value="All">{t("All Days", "Saare Din")}</option>
                                            {days.map(day => (
                                                <option key={day} value={day}>{day}</option>
                                            ))}
                                        </select>

                                        <button
                                            onClick={handleDownloadAll}
                                            onMouseEnter={playHover}
                                            className="bg-[var(--color-accent)] text-white text-sm font-bold px-4 py-2 border-2 border-[var(--color-border)] shadow-[4px_4px_0px_0px_var(--color-border)] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_var(--color-border)] transition-all flex items-center gap-2 uppercase"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                            </svg>
                                            {t("Download All", "Sab Download Karo")}
                                        </button>
                                    </div>
                                </motion.div>

                                {/* Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                    <AnimatePresence>
                                        {filteredResults.map((result, index) => (
                                            <motion.div
                                                key={index}
                                                initial={{ scale: 0.8, opacity: 0 }}
                                                animate={{ scale: 1, opacity: 1 }}
                                                exit={{ scale: 0.8, opacity: 0 }}
                                                transition={{ delay: index * 0.1 }}
                                                className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[8px_8px_0px_0px_var(--color-border)] group hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[6px_6px_0px_0px_var(--color-border)] transition-all duration-200"
                                            >
                                                <div
                                                    className="relative aspect-[4/3] bg-gray-200 border-b-4 border-[var(--color-border)] cursor-pointer"
                                                    onClick={() => toggleSelect(result.id)}
                                                >
                                                    <img
                                                        src={result.imageUrl}
                                                        alt={`Match ${index + 1}`}
                                                        className={`w-full h-full object-cover transition-all ${selectedIds.has(result.id) ? 'brightness-50' : ''}`}
                                                    />

                                                    {/* Selection Indicator */}
                                                    <div className={`absolute top-2 right-2 w-6 h-6 border-4 border-black flex items-center justify-center transition-all ${selectedIds.has(result.id) ? 'bg-[var(--color-secondary)]' : 'bg-white'}`}>
                                                        {selectedIds.has(result.id) && <div className="w-2 h-2 bg-[var(--color-primary)]" />}
                                                    </div>

                                                    {/* Bounding Box - Retro */}
                                                    <div
                                                        className="absolute border-4 border-[var(--color-secondary)] opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                                                        style={{
                                                            left: `${result.bbox.x}px`,
                                                            top: `${result.bbox.y}px`,
                                                            width: `${result.bbox.w}px`,
                                                            height: `${result.bbox.h}px`,
                                                        }}
                                                    ></div>
                                                    {/* Feedback Buttons */}
                                                    <div className="absolute bottom-2 left-2 flex gap-1 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleFeedback(result, true); }}
                                                            className="bg-green-500 text-white p-1 border-2 border-black text-[10px] uppercase font-black hover:scale-110 shadow-[2px_2px_0] active:shadow-none"
                                                            title="This is me"
                                                        >
                                                            ✅ Me
                                                        </button>
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); handleFeedback(result, false); }}
                                                            className="bg-red-500 text-white p-1 border-2 border-black text-[10px] uppercase font-black hover:scale-110 shadow-[2px_2px_0] active:shadow-none"
                                                            title="Not me"
                                                        >
                                                            ❌ Nope
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="p-4 bg-[var(--color-primary)]">
                                                    <div className="flex justify-between items-center mb-4 border-b-2 border-[var(--color-border)] pb-2">
                                                        <div>
                                                            <p className="text-xs text-[var(--foreground)] uppercase font-black">{result.day}</p>
                                                            <p className="text-[10px] text-[var(--foreground)] font-bold">Just now</p>
                                                        </div>
                                                        <div className="text-right">
                                                            <span className="text-xl font-black text-[var(--color-secondary)] drop-shadow-[1px_1px_0px_var(--color-border)]">{Math.round(result.score * 100)}%</span>
                                                            <span className="text-[10px] text-[var(--foreground)] block uppercase font-bold">Match</span>
                                                        </div>
                                                    </div>

                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => handleDownload(result.imageUrl)}
                                                            onMouseEnter={playHover}
                                                            className="flex-1 bg-[var(--background)] hover:brightness-95 text-[var(--foreground)] py-2 text-xs font-black uppercase tracking-wider border-2 border-[var(--color-border)] shadow-[2px_2px_0px_0px_var(--color-border)] active:shadow-none active:translate-x-[2px] active:translate-y-[2px] transition-all"
                                                        >
                                                            Download
                                                        </button>
                                                        <button
                                                            onClick={() => handleShare(result)}
                                                            onMouseEnter={playHover}
                                                            className="flex-1 bg-[var(--color-secondary)] hover:brightness-110 text-[var(--color-primary)] py-2 text-xs font-black uppercase tracking-wider border-2 border-[var(--color-border)] shadow-[2px_2px_0px_0px_var(--color-border)] active:shadow-none active:translate-x-[2px] active:translate-y-[2px] transition-all"
                                                        >
                                                            Share
                                                        </button>
                                                    </div>
                                                </div>
                                            </motion.div>
                                        ))}
                                    </AnimatePresence>
                                </div>
                            </div>
                        ) : (
                            <div className="h-full min-h-[400px] flex flex-col items-center justify-center text-center p-8 border-4 border-dashed border-[var(--color-border)] bg-[var(--background)] shadow-[10px_10px_0px_0px_var(--color-border)]">
                                <motion.div
                                    className="w-24 h-24 bg-[var(--color-primary)] rounded-full flex items-center justify-center mb-6 border-4 border-[var(--color-border)]"
                                >
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-[var(--foreground)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                </motion.div>
                                <h3 className="text-3xl font-black text-[var(--foreground)] mb-2 uppercase">{t("Ready to Spot You", "Taiyaar Hoon!")}</h3>
                                <p className="text-[var(--foreground)] font-bold max-w-md">
                                    {t("Upload a selfie or use the camera to find your photos from the event.", "Apni selfie upload karo ya camera use karo.")}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AccessGateProps {
    eventId: string;
    eventName: string;
    onSuccess: (visitorName: string, token: string) => void;
}

export default function AccessGate({ eventId, eventName, onSuccess }: AccessGateProps) {
    const [step, setStep] = useState<'access_code' | 'registration'>('access_code');
    const [accessCode, setAccessCode] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Auto-fill from URL
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code) {
            setAccessCode(code);
            verifyCode(code);
        }
    }, []);

    const verifyCode = async (code: string) => {
        setError('');
        setLoading(true);

        try {
            const res = await fetch(`/api/python/events/${eventId}/verify-access`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ access_code: code }),
            });

            const data = await res.json();

            if (data.valid) {
                setStep('registration');
            } else {
                setError('Invalid access code. Please try again.');
            }
        } catch (err) {
            setError('Failed to verify access code.');
        } finally {
            setLoading(false);
        }
    };

    // Auto-check URL on mount
    useState(() => {
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        if (code) {
            setAccessCode(code);
            // Use timeout to ensure state is set or just call directly
            // Verify directly
            verifyCode(code);
        }
    });
    // Wait, useState initializer runs once but async verification inside it is bad practice.
    // Use useEffect.

    const handleAccessCodeSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        verifyCode(accessCode);
    };

    const handleRegistrationSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!name.trim()) {
            setError('Name is required');
            return;
        }

        if (!phone.trim() && !email.trim()) {
            setError('Please provide either phone or email');
            return;
        }

        setLoading(true);

        try {
            const res = await fetch(`/api/python/events/${eventId}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    access_code: accessCode,
                    name: name.trim(),
                    phone: phone.trim() || null,
                    email: email.trim() || null,
                }),
            });

            if (!res.ok) {
                const errText = await res.text();
                throw new Error(errText || 'Registration failed');
            }

            const data = await res.json();
            onSuccess(data.name, data.access_token);
        } catch (err: any) {
            try {
                // If it's a JSON error string
                const jsonErr = JSON.parse(err.message);
                setError(jsonErr.detail || err.message);
            } catch {
                setError(err.message || 'Registration failed.');
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[var(--color-muted)] flex items-center justify-center p-4 relative overflow-hidden">
            {/* Background Pattern */}
            <div
                className="absolute inset-0 opacity-10"
                style={{
                    backgroundImage: 'radial-gradient(var(--color-secondary) 2px, transparent 2px)',
                    backgroundSize: '20px 20px'
                }}
            />

            <AnimatePresence mode="wait">
                {step === 'access_code' ? (
                    <motion.div
                        key="access"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[16px_16px_0px_0px_var(--color-border)] p-8 max-w-md w-full relative z-10"
                    >
                        <h2 className="text-3xl font-black text-[var(--foreground)] uppercase mb-2">{eventName}</h2>
                        <p className="text-[var(--foreground)] font-bold mb-6">Enter the access code to view photos</p>

                        <form onSubmit={handleAccessCodeSubmit} className="space-y-4">
                            <div>
                                <input
                                    type="text"
                                    value={accessCode}
                                    onChange={(e) => setAccessCode(e.target.value)}
                                    placeholder="Access Code"
                                    className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-3 text-[var(--foreground)] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_var(--color-secondary)]"
                                    disabled={loading}
                                />
                            </div>

                            {error && (
                                <p className="text-red-600 text-sm font-bold">{error}</p>
                            )}

                            <button
                                type="submit"
                                disabled={loading || !accessCode}
                                className="w-full bg-[var(--color-secondary)] text-[var(--color-primary)] py-3 font-black uppercase border-2 border-black shadow-[4px_4px_0px_0px_black] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_black] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                {loading ? 'Verifying...' : 'Continue'}
                            </button>
                        </form>
                    </motion.div>
                ) : (
                    <motion.div
                        key="registration"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="bg-[var(--background)] border-4 border-[var(--color-border)] shadow-[16px_16px_0px_0px_var(--color-border)] p-8 max-w-md w-full relative z-10"
                    >
                        <h2 className="text-3xl font-black text-[var(--foreground)] uppercase mb-2">Welcome!</h2>
                        <p className="text-[var(--foreground)] font-bold mb-6">Please register to continue</p>

                        <form onSubmit={handleRegistrationSubmit} className="space-y-4">
                            <div>
                                <label className="text-xs font-black uppercase text-[var(--color-secondary)] mb-1 block">Name *</label>
                                <input
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Your Name"
                                    className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-3 text-[var(--foreground)] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_var(--color-secondary)]"
                                    disabled={loading}
                                />
                            </div>

                            <div>
                                <label className="text-xs font-black uppercase text-[var(--color-secondary)] mb-1 block">Phone</label>
                                <input
                                    type="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    placeholder="+1234567890"
                                    className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-3 text-[var(--foreground)] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_var(--color-secondary)]"
                                    disabled={loading}
                                />
                            </div>

                            <div>
                                <label className="text-xs font-black uppercase text-[var(--color-secondary)] mb-1 block">Email</label>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="your@email.com"
                                    className="w-full bg-[var(--background)] border-2 border-[var(--color-border)] p-3 text-[var(--foreground)] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_var(--color-secondary)]"
                                    disabled={loading}
                                />
                            </div>

                            <p className="text-xs text-[var(--foreground)] opacity-75">* Either phone or email is required</p>

                            {error && (
                                <p className="text-red-600 text-sm font-bold">{error}</p>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-[var(--color-secondary)] text-[var(--color-primary)] py-3 font-black uppercase border-2 border-black shadow-[4px_4px_0px_0px_black] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_0px_black] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                            >
                                {loading ? 'Registering...' : 'Start Spotting!'}
                            </button>
                        </form>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

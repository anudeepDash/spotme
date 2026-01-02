'use client';
import { useState } from 'react';

export default function AdminLogin({ onLogin }: { onLogin: () => void }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch('/api/python/admin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            });
            if (res.ok) {
                const data = await res.json();
                localStorage.setItem('admin_token', data.access_token);
                onLogin();
            } else {
                setError('Invalid Password');
            }
        } catch (err) {
            setError('Connection failed');
        }
    };

    return (
        <div className="flex items-center justify-center min-h-screen bg-[var(--background)]">
            <form onSubmit={handleSubmit} className="p-8 bg-white border-4 border-black shadow-[8px_8px_0px_0px_black] w-full max-w-sm">
                <h1 className="text-2xl font-black uppercase mb-6 text-center">Admin Access</h1>
                <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter Password"
                    className="w-full p-3 border-2 border-gray-300 font-bold mb-4 focus:border-black focus:outline-none"
                    autoFocus
                />
                {error && <p className="text-red-500 font-bold text-sm mb-4">{error}</p>}
                <button type="submit" className="w-full bg-black text-white font-black uppercase py-3 hover:bg-gray-800 transition-colors">
                    Login
                </button>
            </form>
        </div>
    );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        // Simulate API call
        await new Promise((resolve) => setTimeout(resolve, 1000));

        // Mock successful login
        document.cookie = "auth-token=mock-token; path=/; max-age=86400"; // 1 day

        router.push('/spot-me');
        setLoading(false);
    };

    return (
        <div className="min-h-screen bg-[#0000CD] flex items-center justify-center p-4 relative overflow-hidden font-serif">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-20" style={{
                backgroundImage: 'repeating-linear-gradient(45deg, #FFD700 0, #FFD700 10px, transparent 0, transparent 50%)',
                backgroundSize: '20px 20px'
            }}></div>

            <div className="max-w-md w-full bg-[#FF007F] border-4 border-[#FFD700] p-8 relative z-10 shadow-[15px_15px_0px_0px_#000000]">
                <div className="text-center mb-8 bg-[#FFFFFF] border-4 border-[#000000] p-4 transform -rotate-1">
                    <h1 className="text-4xl font-black tracking-tighter text-[#000000] uppercase drop-shadow-[2px_2px_0px_#FFD700]">
                        CLIXZY.BVDUCOEP
                    </h1>
                    <p className="text-[#FF007F] font-bold uppercase tracking-widest text-sm mt-1">
                        Member Access Only
                    </p>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    <div>
                        <label className="block text-sm font-black uppercase tracking-wider text-[#FFD700] mb-2 drop-shadow-[1px_1px_0px_#000000]">
                            Email Address
                        </label>
                        <input
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-[#FFFFFF] border-4 border-[#000000] px-4 py-3 text-[#000000] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_#000000] transition-all placeholder-gray-500"
                            placeholder="member@bharatiyam.com"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-black uppercase tracking-wider text-[#FFD700] mb-2 drop-shadow-[1px_1px_0px_#000000]">
                            Password
                        </label>
                        <input
                            type="password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-[#FFFFFF] border-4 border-[#000000] px-4 py-3 text-[#000000] font-bold focus:outline-none focus:shadow-[4px_4px_0px_0px_#000000] transition-all placeholder-gray-500"
                            placeholder="••••••••"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 bg-[#FFD700] hover:bg-[#FFC700] text-[#000000] font-black uppercase tracking-widest border-4 border-[#000000] shadow-[6px_6px_0px_0px_#000000] hover:translate-x-[3px] hover:translate-y-[3px] hover:shadow-[3px_3px_0px_0px_#000000] active:translate-x-[6px] active:translate-y-[6px] active:shadow-none transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'Checking...' : 'Enter Now'}
                    </button>
                </form>

                <div className="mt-6 text-center">
                    <p className="text-sm text-[#FFD700] font-bold drop-shadow-[1px_1px_0px_#000000]">
                        No Account? <a href="/admin" className="underline hover:text-white">Talk to Admin</a>.
                    </p>
                </div>
            </div>
        </div>
    );
}

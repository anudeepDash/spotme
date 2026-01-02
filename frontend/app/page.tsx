'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';

export default function LandingPage() {
  const router = useRouter();
  const [accessCode, setAccessCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    // Find event by access code logic? 
    // For now, assume access code IS the event ID or mapped?
    // Backend currently has `access_code`.
    // We need to Find the EVENT ID for this access code.
    // Or we can just redirect to `/spot-me?code=ACCESS_CODE` and let that page handle resolution.
    // Actually, existing `spot-me` page expects `?event=ID`. 
    // We need an API to resolve code -> id.
    // Let's create a quick resolver or query `get_events`?
    // Better: client-side fetch filtered? No, inefficient.
    // Let's assume for now valid code = redirect to spot-me with code param, 
    // and update `spot-me` page to handle finding event by code.
    // OR: Just query the backend now.

    try {
      // We don't have a direct "get event by code" endpoint public yet?
      // `get_event` endpoint at `/api/events/{access_code}` exists! (line 36 in routes.py calls it access_code but logic filters by access_code)
      const res = await fetch(`/api/python/events/${accessCode}`);
      if (res.ok) {
        const event = await res.json();
        router.push(`/spot-me?event=${event.id}&code=${accessCode}`);
      } else {
        alert("Invalid Access Code");
      }
    } catch (err) {
      alert("Connection Error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--background)] flex flex-col font-sans text-[var(--foreground)] selection:bg-[var(--color-primary)] selection:text-black">
      {/* Header */}
      <header className="p-6 flex justify-between items-center border-b-4 border-[var(--color-border)] bg-white sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-[var(--color-primary)] border-2 border-black rounded-full" />
          <h1 className="text-2xl font-black italic tracking-tighter uppercase">Spot<span className="text-[var(--color-secondary)]">Me</span></h1>
        </div>
        <button
          onClick={() => router.push('/admin')}
          className="px-4 py-2 font-black text-xs uppercase border-2 border-[var(--color-border)] hover:bg-[var(--color-accent)] hover:text-white transition shadow-[2px_2px_0px_0px_var(--color-border)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
        >
          Organizer Login
        </button>
      </header>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_center,_var(--color-muted)_0%,_transparent_70%)]">
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="max-w-2xl w-full text-center space-y-8"
        >
          <div className="relative inline-block">
            <span className="absolute -top-6 -right-6 text-4xl animate-bounce">📸</span>
            <h2 className="text-6xl md:text-8xl font-black uppercase leading-[0.8] tracking-tighter">
              Find Your<br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-secondary)] stroke-black" style={{ WebkitTextStroke: '2px black' }}>Photos</span>
            </h2>
          </div>

          <p className="text-xl md:text-2xl font-bold max-w-lg mx-auto leading-relaxed">
            Instant face recognition for events. <br />
            Just enter the code, snap a selfie, and get your memories.
          </p>

          <div className="bg-white p-2 border-4 border-black shadow-[8px_8px_0px_0px_var(--color-secondary)] max-w-md mx-auto transform -rotate-1 hover:rotate-0 transition duration-300">
            <form onSubmit={handleJoin} className="flex gap-2">
              <input
                type="text"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                placeholder="ENTER EVENT CODE"
                className="flex-1 bg-gray-100 border-2 border-black p-4 font-black text-xl uppercase placeholder:text-gray-400 focus:outline-none focus:bg-yellow-100"
                maxLength={8}
              />
              <button
                type="submit"
                disabled={loading}
                className="bg-black text-white px-6 font-black text-xl hover:bg-[var(--color-primary)] hover:text-black transition border-2 border-transparent hover:border-black"
              >
                {loading ? '...' : 'GO'}
              </button>
            </form>
          </div>

          <div className="pt-12 grid grid-cols-1 md:grid-cols-3 gap-6 text-left opacity-80">
            <div className="bg-[var(--color-muted)] p-4 border-2 border-black shadow-[4px_4px_0_0_black]">
              <h3 className="font-black uppercase mb-1">1. Enter Code</h3>
              <p className="text-xs font-bold leading-tight">Join the event album using your unique access code.</p>
            </div>
            <div className="bg-[var(--color-muted)] p-4 border-2 border-black shadow-[4px_4px_0_0_black]">
              <h3 className="font-black uppercase mb-1">2. Take Selfie</h3>
              <p className="text-xs font-bold leading-tight">Securely snap a photo to let our AI find you.</p>
            </div>
            <div className="bg-[var(--color-muted)] p-4 border-2 border-black shadow-[4px_4px_0_0_black]">
              <h3 className="font-black uppercase mb-1">3. Get Photos</h3>
              <p className="text-xs font-bold leading-tight">Instantly see and download every photo you're in.</p>
            </div>
          </div>
        </motion.div>
      </main>

      <footer className="p-6 text-center border-t-4 border-[var(--color-border)] bg-black text-white">
        <p className="text-[10px] uppercase font-bold tracking-widest">
          Powered by SpotMe AI • © 2025
        </p>
      </footer>
    </div>
  );
}

'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useEvent } from '@/context/EventContext';

export default function LiveProjectionPage() {
    const { eventName } = useEvent();
    const [currentPhoto, setCurrentPhoto] = useState(0);

    // Mock Live Feed
    const livePhotos = [
        "https://picsum.photos/seed/live1/800/600",
        "https://picsum.photos/seed/live2/800/600",
        "https://picsum.photos/seed/live3/800/600",
    ];

    useEffect(() => {
        const interval = setInterval(() => {
            setCurrentPhoto((prev) => (prev + 1) % livePhotos.length);
        }, 5000);
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="min-h-screen bg-black text-[#FFD700] font-serif overflow-hidden flex flex-col">
            {/* Header */}
            <div className="bg-[#FF007F] p-6 border-b-8 border-[#FFD700] flex justify-between items-center">
                <h1 className="text-6xl font-black uppercase tracking-tighter text-white drop-shadow-[4px_4px_0px_#000000]">
                    {eventName}
                </h1>
                <div className="text-4xl font-bold bg-black text-[#FFD700] px-6 py-2 border-4 border-white transform -rotate-2">
                    LIVE FEED
                </div>
            </div>

            <div className="flex-1 grid grid-cols-12 gap-8 p-8">
                {/* Main Feature Photo */}
                <div className="col-span-8 relative bg-[#222] border-8 border-[#FFD700] shadow-[0_0_50px_rgba(255,215,0,0.3)] flex items-center justify-center overflow-hidden">
                    <AnimatePresence mode='wait'>
                        <motion.img
                            key={currentPhoto}
                            src={livePhotos[currentPhoto]}
                            initial={{ opacity: 0, scale: 1.1 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 1 }}
                            className="absolute inset-0 w-full h-full object-cover"
                        />
                    </AnimatePresence>

                    <div className="absolute bottom-8 left-8 bg-[#FF007F] text-white px-6 py-3 border-4 border-black text-2xl font-black uppercase shadow-[8px_8px_0px_0px_#000000]">
                        Just Found!
                    </div>
                </div>

                {/* Stats Sidebar */}
                <div className="col-span-4 space-y-8 flex flex-col justify-center">
                    <div className="bg-[#0000CD] p-8 border-4 border-white shadow-[10px_10px_0px_0px_#FF007F]">
                        <h3 className="text-2xl text-white font-bold uppercase mb-2">Total Finds</h3>
                        <p className="text-8xl font-black text-[#FFD700]">12,405</p>
                    </div>

                    <div className="bg-[#FF9933] p-8 border-4 border-white shadow-[10px_10px_0px_0px_#000000]">
                        <h3 className="text-2xl text-black font-bold uppercase mb-2">Active Users</h3>
                        <p className="text-8xl font-black text-white">3,890</p>
                    </div>

                    <div className="bg-white p-8 border-4 border-black shadow-[10px_10px_0px_0px_#FFD700]">
                        <h3 className="text-2xl text-black font-bold uppercase mb-2">Top Location</h3>
                        <p className="text-5xl font-black text-[#FF007F] uppercase">Main Stage</p>
                    </div>
                </div>
            </div>

            {/* Ticker */}
            <div className="bg-[#FFD700] py-4 overflow-hidden border-t-8 border-black">
                <motion.div
                    animate={{ x: ["100%", "-100%"] }}
                    transition={{ repeat: Infinity, duration: 20, ease: "linear" }}
                    className="whitespace-nowrap text-4xl font-black text-black uppercase"
                >
                    Welcome to {eventName} • Find your photos instantly • Visit spot-me.com • Tag us @{eventName.replace(/\s+/g, '')} •
                </motion.div>
            </div>
        </div>
    );
}
